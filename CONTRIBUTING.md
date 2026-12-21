# Contributing to Cineverse

Thank you for your interest in contributing to **Cineverse**! Bug fixes, documentation improvements, tests, and feature enhancements are all welcome.

## Development Setup

### Prerequisites
- Python 3.10+
- Node.js 22+ (v18+ supported) and npm
- Git

### 1. Fork and Clone
```bash
git clone https://github.com/aashutoshkumarr/cineverse.git
cd cineverse
```

### 2. Backend Setup (FastAPI + ML Recommender)
```bash
python -m venv venv
# Windows (PowerShell):
.\venv\Scripts\activate
# macOS / Linux:
source venv/bin/activate

pip install --upgrade pip
pip install -r requirements.txt
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup (React 19 + Vite 8)
```bash
cd frontend
npm install
npm run dev -- --port 3001 --host 0.0.0.0
```

### 4. Environment Variables
Copy `.env.example` to `.env` if you want to configure custom TMDB credentials locally. Never commit `.env` files, API keys, or local SQLite databases.

## Testing & Verification

Before opening a pull request, please run the checks matching your changes:

```bash
# Backend unit tests
python -m unittest discover -s tests -p "test_*.py"

# Recommendation engine benchmark
python evaluate_recommender.py

# Frontend lint and production build
cd frontend
npm run lint
npm run build
```

## Submitting a Pull Request

1. Create a focused branch from `master` (e.g., `git checkout -b fix/search-filter` or `git checkout -b feat/keyboard-shortcuts`).
2. Keep changes scoped and consistent with the existing code style.
3. Add or update unit tests in `tests/` when changing backend logic.
4. Ensure all CI checks pass (backend tests, recommender evaluation, frontend lint, and Vite build).
5. Open a Pull Request describing *what* changed, *why*, and how you verified it.

## Good Areas to Contribute
- Cleaning up `oxlint` warnings in `frontend/src/` (unused catch bindings, hook dependencies)
- Expanding unit test coverage for FastAPI routes in `tests/test_backend.py`
- Accessibility improvements (keyboard navigation, ARIA labels, focus states)
- Recommendation ranking quality and evaluation metrics in `evaluate_recommender.py`
- Documentation and deployment guides

## Code of Conduct
Please follow our [Code of Conduct](CODE_OF_CONDUCT.md) in all project interactions.
