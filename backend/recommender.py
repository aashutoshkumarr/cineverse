import os
import re
import math
import pickle
import json
from collections import Counter

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MOVIE_LIST_PATH = os.path.join(BASE_DIR, "movie_list.pkl")
SIMILARITY_PATH = os.path.join(BASE_DIR, "similarity.pkl")
CATALOG_PATH = os.path.join(BASE_DIR, "netmirror_catalog.json")

_STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "in", "on", "to", "for", "with", "is",
    "are", "was", "were", "by", "from", "at", "as", "into", "that", "this", "it",
    "his", "her", "their", "they", "he", "she", "who", "when", "where", "which"
}

# Load catalog
catalog_cache = []
try:
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog_cache = json.load(f)
except Exception as e:
    print("Error loading catalog:", e)

# Lazy ML states
_ml_loaded = False
_movies_df = None
_similarity = None

# Lightweight built-in TF-IDF Cosine Similarity index over curated catalog (requires zero .pkl files)
_tfidf_built = False
_tfidf_vectors = []  # list of (item_dict, normalized_dict_vector)
_tfidf_idf = {}


def _tokenize_item(item):
    tokens = []
    genres = item.get("genres") or []
    for g in genres:
        g_clean = re.sub(r"[^a-z0-9]+", "_", str(g).lower()).strip("_")
        if g_clean:
            tokens.extend([f"genre_{g_clean}"] * 3)
    cat = str(item.get("category", "")).strip().lower()
    if cat:
        tokens.extend([f"cat_{cat}"] * 2)
    country = str(item.get("country", "")).strip().lower()
    if country and country != "international":
        tokens.extend([f"country_{country}"] * 2)
    title_words = re.findall(r"[a-z0-9]+", str(item.get("clean_title") or item.get("title") or "").lower())
    for w in title_words:
        if len(w) > 1 and w not in _STOPWORDS:
            tokens.extend([w] * 2)
    overview_words = re.findall(r"[a-z0-9]+", str(item.get("overview") or "").lower())
    for w in overview_words:
        if len(w) > 2 and w not in _STOPWORDS:
            tokens.append(w)
    return tokens


def _build_catalog_tfidf():
    global _tfidf_built, _tfidf_vectors, _tfidf_idf
    if _tfidf_built or not catalog_cache:
        return
    n_docs = len(catalog_cache)
    df_counts = Counter()
    item_tfs = []
    for item in catalog_cache:
        toks = _tokenize_item(item)
        tf = Counter(toks)
        item_tfs.append((item, tf))
        for term in tf.keys():
            df_counts[term] += 1

    _tfidf_idf = {
        term: math.log((n_docs + 1) / (df + 1)) + 1.0
        for term, df in df_counts.items()
    }
    vectors = []
    for item, tf in item_tfs:
        vec = {}
        norm_sq = 0.0
        for term, count in tf.items():
            weight = (1.0 + math.log(count)) * _tfidf_idf.get(term, 1.0)
            vec[term] = weight
            norm_sq += weight * weight
        norm = math.sqrt(norm_sq) or 1.0
        for term in vec:
            vec[term] /= norm
        vectors.append((item, vec))
    _tfidf_vectors = vectors
    _tfidf_built = True


def load_ml_models():
    global _ml_loaded, _movies_df, _similarity
    if _ml_loaded:
        return
    try:
        if os.path.exists(MOVIE_LIST_PATH) and os.path.exists(SIMILARITY_PATH):
            import pandas as pd  # noqa: F401
            with open(MOVIE_LIST_PATH, "rb") as f:
                _movies_df = pickle.load(f)
            with open(SIMILARITY_PATH, "rb") as f:
                _similarity = pickle.load(f)
            _ml_loaded = True
            print("ML Recommender model loaded successfully!")
    except Exception as e:
        print("ML load error:", e)


def get_recommender_status():
    """Returns runtime diagnostic metrics about the ML model, TF-IDF cosine index, and fallback state."""
    load_ml_models()
    _build_catalog_tfidf()
    has_pkl = bool(_ml_loaded and _movies_df is not None and _similarity is not None)
    return {
        "ml_model_loaded": has_pkl,
        "catalog_tfidf_ready": bool(_tfidf_built and len(_tfidf_vectors) > 0),
        "ml_dataset_count": len(_movies_df) if _movies_df is not None else len(_tfidf_vectors),
        "curated_catalog_count": len(catalog_cache),
        "primary_engine": (
            "Cosine Similarity (TMDB 5000 Pickle)"
            if has_pkl
            else "TF-IDF Cosine Similarity (Curated Catalog)"
        )
    }


def get_recommendations_with_meta(tmdb_id, title=None, limit=12):
    """
    Finds top similar movies using:
      1. Full TMDB-5000 cosine similarity pickle ('ml_cosine') if present, else
      2. Pure-Python TF-IDF Cosine Similarity over curated catalog ('catalog_tfidf_cosine'), else
      3. Multi-attribute heuristic fallback ('heuristic_fallback') for unknown cold-start queries.
    """
    load_ml_models()
    _build_catalog_tfidf()

    rec_items = []
    seen_ids = set()
    engine_used = "heuristic_fallback"

    if tmdb_id:
        try:
            seen_ids.add(int(tmdb_id))
        except (ValueError, TypeError):
            pass

    def _is_movie_item(item):
        return str(item.get("media_type") or "movie").strip().lower() not in ("tv", "series")

    # Scope TMDB-5000 lookups to movies only — TMDB movie and TV IDs share the same
    # integer namespace and can collide (e.g., movie 8456 "Never Back Down" vs TV 8456).
    cat_movies_by_id = {
        int(m.get("id", 0)): m
        for m in catalog_cache
        if m.get("id") and _is_movie_item(m)
    }
    cat_movies_by_clean = {
        str(m.get("clean_title", "")).strip().lower(): m
        for m in catalog_cache
        if m.get("clean_title") and _is_movie_item(m)
    }
    cat_movies_by_title = {
        str(m.get("title", "")).strip().lower(): m
        for m in catalog_cache
        if m.get("title") and _is_movie_item(m)
    }

    # 1. Try TMDB-5000 .pkl cosine similarity if available
    if _ml_loaded and _movies_df is not None and _similarity is not None:
        try:
            match_row = None
            if tmdb_id:
                try:
                    matches = _movies_df[_movies_df["movie_id"] == int(tmdb_id)]
                    if not matches.empty:
                        match_row = matches.index[0]
                except (ValueError, TypeError):
                    pass

            if match_row is None and title:
                matches = _movies_df[_movies_df["title"].str.lower() == str(title).strip().lower()]
                if not matches.empty:
                    match_row = matches.index[0]

            if match_row is not None:
                distances = sorted(list(enumerate(_similarity[match_row])), reverse=True, key=lambda x: x[1])
                for idx, dist in distances[1:]:
                    mid = int(_movies_df.iloc[idx]["movie_id"])
                    mtitle = str(_movies_df.iloc[idx]["title"]).strip().lower()

                    found = (
                        cat_movies_by_id.get(mid)
                        or cat_movies_by_clean.get(mtitle)
                        or cat_movies_by_title.get(mtitle)
                    )
                    if found and found.get("id") not in seen_ids:
                        poster = found.get("poster", "")
                        if poster and "unsplash" not in poster:
                            rec_items.append(found)
                            seen_ids.add(found.get("id"))
                            engine_used = "ml_cosine"
                            if len(rec_items) >= limit:
                                break
        except Exception as e:
            print("ML rec execution error:", e)

    # 2. Built-in TF-IDF Cosine Similarity over curated catalog (zero .pkl dependency)
    if len(rec_items) < limit and _tfidf_built:
        target_pair = None
        if tmdb_id:
            try:
                tid_int = int(tmdb_id)
                t_low_check = str(title).strip().lower() if title else ""
                candidate_pair = next(((it, vec) for it, vec in _tfidf_vectors if it.get("id") == tid_int), None)
                if candidate_pair:
                    c_it = candidate_pair[0]
                    c_titles = {
                        str(c_it.get("clean_title") or "").strip().lower(),
                        str(c_it.get("title") or "").strip().lower(),
                    }
                    # Guard against movie/TV ID collision when caller also provides a title
                    if not t_low_check or t_low_check in c_titles or any(t_low_check in ct for ct in c_titles if ct):
                        target_pair = candidate_pair
            except (ValueError, TypeError):
                pass
        if target_pair is None and title:
            t_low = str(title).strip().lower()
            target_pair = next(
                ((it, vec) for it, vec in _tfidf_vectors if str(it.get("clean_title", "")).strip().lower() == t_low or str(it.get("title", "")).strip().lower() == t_low),
                None
            )
            if target_pair is None:
                target_pair = next(
                    ((it, vec) for it, vec in _tfidf_vectors if t_low in str(it.get("clean_title", "")).strip().lower()),
                    None
                )

        if target_pair:
            target_item, target_vec = target_pair
            seen_titles = {
                str(t).strip().lower()
                for t in (title, target_item.get("clean_title"), target_item.get("title"))
                if t and str(t).strip()
            }
            for existing in rec_items:
                for t in (existing.get("clean_title"), existing.get("title")):
                    if t and str(t).strip():
                        seen_titles.add(str(t).strip().lower())

            scored = []
            for cand_item, cand_vec in _tfidf_vectors:
                cid = cand_item.get("id")
                if cid in seen_ids:
                    continue
                cand_clean = str(cand_item.get("clean_title") or "").strip().lower()
                cand_title = str(cand_item.get("title") or "").strip().lower()
                if (cand_clean and cand_clean in seen_titles) or (cand_title and cand_title in seen_titles):
                    continue
                poster = cand_item.get("poster", "")
                if not poster or "unsplash" in poster:
                    continue
                # Sparse dot product over smaller dict
                dot = 0.0
                for term, w in target_vec.items():
                    if term in cand_vec:
                        dot += w * cand_vec[term]
                if dot > 0.0:
                    scored.append((dot, cand_item))

            if scored:
                scored.sort(key=lambda x: -x[0])
                for _, c_item in scored:
                    c_clean = str(c_item.get("clean_title") or "").strip().lower()
                    c_title = str(c_item.get("title") or "").strip().lower()
                    if (c_clean and c_clean in seen_titles) or (c_title and c_title in seen_titles):
                        continue
                    rec_items.append(c_item)
                    seen_ids.add(c_item.get("id"))
                    if c_clean:
                        seen_titles.add(c_clean)
                    if c_title:
                        seen_titles.add(c_title)
                    if engine_used == "heuristic_fallback":
                        engine_used = "catalog_tfidf_cosine"
                    if len(rec_items) >= limit:
                        break

    # 3. Cold-start / top-rated heuristic fallback if still under limit
    if len(rec_items) < limit:
        candidates = []
        for item in catalog_cache:
            iid = item.get("id")
            if iid in seen_ids:
                continue
            poster = item.get("poster", "")
            if not poster or "unsplash" in poster:
                continue
            score = min(float(item.get("rating", 7.0)), 10.0)
            candidates.append((score, item))

        candidates.sort(key=lambda x: -x[0])
        for _, c_item in candidates:
            rec_items.append(c_item)
            seen_ids.add(c_item.get("id"))
            if len(rec_items) >= limit:
                break

    return (rec_items if rec_items else catalog_cache[:limit], engine_used)


def get_ml_recommendations(tmdb_id, title=None, limit=12):
    """Legacy helper returning just the recommendations list."""
    items, _ = get_recommendations_with_meta(tmdb_id, title, limit)
    return items
