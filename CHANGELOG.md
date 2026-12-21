# Changelog

All notable changes to **Cineverse** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Open-source community health files: `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, structured issue forms, PR template, and Dependabot configuration.
- Python syntax compilation check (`compileall`), frontend `oxlint` step, and least-privilege `permissions: contents: read` in GitHub Actions CI.
- CI status, GitHub stars, and issues badges plus Testing & Evaluation docs in `README.md`.
- Regression test `test_recommender_avoids_movie_tv_id_collision` in `tests/test_backend.py`.

### Fixed
- **ML Recommender ID Collision:** Scoped TMDB-5000 movie lookups in `backend/recommender.py` to movies only and added a title guard for TF-IDF ID lookups, preventing TV shows with colliding TMDB integer IDs (e.g., movie `8456` vs TV `8456`) from appearing in movie recommendations.
- Synced streaming mirror names (`vidlink.pro`, `vidprime.top`, `vidrock.net`, `vidsrc.su`, `autoembed.me`, `2embed.cc`) and catalog counts (`2,534+`) in `README.md` to match `backend/streaming_service.py`.

## [1.0.0] - 2026-12-19

### Added
- Full-stack **React 19 + Vite 8** frontend and **FastAPI** backend with SQLite persistence.
- Dual-layer recommendation engine: TMDB-5000 Cosine Similarity locally plus zero-dependency TF-IDF Cosine Similarity over `netmirror_catalog.json` (`2,534+` titles) in cloud deployments.
- Vercel static CDN catalog failover engine for resilient 24/7 browsing during backend cold starts.
- Multi-server streaming router with Ad-Shield iframe sandboxing and per-user Watchlist/History isolation via `X-User-Id`.
- Multi-language and subtitle query-hint support across compatible embeds.
- Automated unit tests (`tests/test_backend.py`), recommender benchmark suite (`evaluate_recommender.py`), and GitHub Actions CI pipeline.
