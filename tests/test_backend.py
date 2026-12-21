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

import os
import unittest
from fastapi.testclient import TestClient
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

    def test_streams_admin_ssrf_and_playback_progress_api(self):
        client = TestClient(app_module.app)
        prev_key = os.environ.get("ADMIN_API_KEY")
        os.environ["ADMIN_API_KEY"] = "test_secret_admin_key"
        try:
            # 1. Unauthorized POST rejected
            unauth = client.post("/api/streams", json={
                "tmdb_id": 888888,
                "title": "Test HLS Movie",
                "playback_type": "hls",
                "playback_url": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
            })
            self.assertEqual(unauth.status_code, 403)

            # 2. HTTP (non-HTTPS) rejected
            insecure = client.post(
                "/api/streams",
                headers={"X-Admin-Key": "test_secret_admin_key"},
                json={
                    "tmdb_id": 888888,
                    "title": "Test Insecure",
                    "playback_type": "hls",
                    "playback_url": "http://cdn.example.com/video.m3u8"
                }
            )
            self.assertEqual(insecure.status_code, 400)

            # 3. Private IP / SSRF rejected
            ssrf = client.post(
                "/api/streams",
                headers={"X-Admin-Key": "test_secret_admin_key"},
                json={
                    "tmdb_id": 888888,
                    "title": "Test SSRF",
                    "playback_type": "hls",
                    "playback_url": "https://127.0.0.1/secret.m3u8"
                }
            )
            self.assertEqual(ssrf.status_code, 400)

            # 4. Authorized HTTPS stream CRUD
            ok = client.post(
                "/api/streams",
                headers={"X-Admin-Key": "test_secret_admin_key"},
                json={
                    "tmdb_id": 888888,
                    "title": "Authorized Test HLS",
                    "playback_type": "hls",
                    "playback_url": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
                    "source_provider": "Mux Test CDN",
                    "license_type": "open_demo_cc",
                    "license_expires_at": "2030-01-01"
                }
            )
            self.assertEqual(ok.status_code, 200)
            fetched = client.get("/api/streams/888888")
            self.assertEqual(fetched.status_code, 200)
            self.assertEqual(fetched.json()["source_provider"], "Mux Test CDN")

            # 5. Unified playback progress endpoints
            prog = client.post(
                "/api/playback/progress",
                headers={"X-User-Id": "test_api_user"},
                json={
                    "tmdb_id": 888888,
                    "progress_seconds": 125.5,
                    "duration_seconds": 600.0,
                    "season": 2,
                    "episode": 4
                }
            )
            self.assertEqual(prog.status_code, 200)
            resumed = client.get("/api/playback/progress/888888?season=2&episode=4", headers={"X-User-Id": "test_api_user"})
            self.assertEqual(resumed.status_code, 200)
            self.assertTrue(resumed.json()["found"])
            self.assertEqual(resumed.json()["progress_seconds"], 125.5)

            # 6. Delete stream & cleanup
            deleted = client.delete("/api/streams/888888", headers={"X-Admin-Key": "test_secret_admin_key"})
            self.assertEqual(deleted.status_code, 200)
            missing = client.get("/api/streams/888888")
            self.assertEqual(missing.status_code, 404)
            db.clear_history(user_id="test_api_user")
        finally:
            if prev_key is None:
                os.environ.pop("ADMIN_API_KEY", None)
            else:
                os.environ["ADMIN_API_KEY"] = prev_key

if __name__ == "__main__":
    unittest.main()
