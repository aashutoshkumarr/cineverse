"""
Automated Backend & Core Service Test Suite for Cineverse
=========================================================
Tests:
1. Health and Root endpoints
2. Curated Catalog search & filtering
3. Streaming Service live mirror generation (Server 1-4)
4. ML Recommendation Engine & fallback
5. Database Watchlist and History persistence (User & Episode isolation)
"""

import unittest
from backend import main as app_module
from backend import database as db
from backend import recommender as rec
from backend import streaming_service as stream
from backend import language_utils as lang_util

class TestCineverseBackend(unittest.TestCase):

    def test_catalog_loaded(self):
        self.assertGreater(len(app_module.CATALOG), 1000, "Catalog should have over 1,000 curated titles")

    def test_streaming_servers_generation(self):
        # Test movie servers
        m_servers = stream.get_streaming_servers(tmdb_id=550, media_type="movie")
        self.assertGreaterEqual(len(m_servers), 4, "Should have at least 4 active streaming mirrors")
        self.assertEqual(m_servers[0]["name"], "Server 1")
        self.assertIn("vidlink.pro", m_servers[0]["url"])

        # Test TV servers with season and episode params
        tv_servers = stream.get_streaming_servers(tmdb_id=114472, media_type="tv", season=2, episode=3)
        self.assertIn("114472/2/3", tv_servers[0]["url"])

        # Test multi-language and subtitle query parameters on servers
        hi_servers = stream.get_streaming_servers(tmdb_id=299536, media_type="movie", lang="Hindi", sub="Indonesian")
        self.assertTrue(any("ds_lang=id" in s["url"] for s in hi_servers))
        self.assertTrue(any("sub=id" in s["url"] for s in hi_servers))
        self.assertTrue(any("lang=hi" in s["url"] for s in hi_servers))

    def test_multilanguage_enrichment(self):
        sample = {"id": 299536, "title": "Avengers: Infinity War", "country": "USA", "category": "Hollywood", "languages": ["English", "English"]}
        enriched = lang_util.enrich_item_languages(sample)
        self.assertIn("English", enriched["languages"])
        self.assertIn("Hindi", enriched["languages"])
        self.assertIn("Indonesian", enriched["languages"])
        self.assertEqual(len(enriched["languages"]), len(set(enriched["languages"])))
        self.assertGreaterEqual(len(enriched["subtitles"]), 5)

    def test_recommender_system(self):
        status = rec.get_recommender_status()
        self.assertIn("ml_model_loaded", status)
        self.assertIn("curated_catalog_count", status)

        # Test recommendation query with metadata
        recs, engine = rec.get_recommendations_with_meta(None, "Inception", limit=6)
        self.assertGreater(len(recs), 0, "Should return recommended movies")
        self.assertIn(engine, ["ml_cosine", "catalog_tfidf_cosine", "heuristic_fallback"])

        # Verify built-in TF-IDF cosine engine works even without pickle files
        self.assertTrue(status.get("catalog_tfidf_ready"))

    def test_recommender_avoids_movie_tv_id_collision(self):
        # TMDB movie ID 8456 ("Never Back Down") collides with TV ID 8456 ("Shaka Laka Boom Boom").
        # When querying a movie via TMDB-5000 similarity, TV series must not leak in via ID collision.
        recs, engine = rec.get_recommendations_with_meta(550, "Fight Club", limit=6)
        self.assertGreater(len(recs), 0)
        if engine == "ml_cosine":
            titles = [str(r.get("title", "")).lower() for r in recs]
            self.assertNotIn("shaka laka boom boom", titles)
            self.assertTrue(
                all(str(r.get("media_type") or "movie").lower() not in ("tv", "series") for r in recs),
                "ML movie recommendations should not include TV ID collisions"
            )

    def test_database_persistence(self):
        test_user = "test_ci_user"
        test_id = 999999

        # 1. Watchlist
        db.add_to_watchlist({"id": test_id, "title": "Test Title", "year": "2024"}, user_id=test_user)
        wl = db.get_watchlist(user_id=test_user)
        self.assertTrue(any(item["tmdb_id"] == test_id for item in wl))
        db.remove_from_watchlist(test_id, user_id=test_user)

        # 2. History with episode tracking
        db.add_to_history({
            "id": test_id,
            "title": "Test TV",
            "season": 1,
            "episode": 2,
            "progress_seconds": 150,
            "duration_seconds": 3600
        }, user_id=test_user)
        
        db.update_playback_progress(test_id, 300, 3600, user_id=test_user, season=1, episode=2)
        history = db.get_history(limit=5, user_id=test_user)
        self.assertTrue(any(h["tmdb_id"] == test_id and h["progress_seconds"] == 300 for h in history))
        
        # Cleanup
        db.clear_history(user_id=test_user)

if __name__ == "__main__":
    unittest.main()
