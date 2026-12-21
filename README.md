# 🌌 Cineverse — Your Universe of Entertainment

<div align="center">
  <img src="frontend/public/cineverse-card.png" alt="Cineverse Banner" width="280" style="border-radius: 24px; box-shadow: 0 14px 40px rgba(236, 72, 153, 0.35);" />
  
  <br/><br/>

  <h1>C I N E V E R S E</h1>
  <p><b>Next-Generation Cinema & TV Series Streaming Platform with Hybrid ML Recommendations</b></p>

  <p>
    🌐 <b>Live Production Web App (Vercel):</b> 
    <a href="https://cineverse-teal-omega.vercel.app"><b><code>https://cineverse-teal-omega.vercel.app</code></b></a>
    <br/>
    ⚡ <b>Live Cloud Backend API (Render):</b> 
    <a href="https://cineverse-api-2m54.onrender.com/api/health"><b><code>https://cineverse-api-2m54.onrender.com</code></b></a>
    <br/>
    💻 <b>Local Dev Access URL:</b> 
    <a href="http://localhost:3001"><b><code>http://localhost:3001</code></b></a>
  </p>

  [![CI](https://github.com/aashutoshkumarr/cineverse/actions/workflows/ci.yml/badge.svg)](https://github.com/aashutoshkumarr/cineverse/actions/workflows/ci.yml)
  [![GitHub Stars](https://img.shields.io/github/stars/aashutoshkumarr/cineverse?style=social)](https://github.com/aashutoshkumarr/cineverse/stargazers)
  [![GitHub Issues](https://img.shields.io/github/issues/aashutoshkumarr/cineverse)](https://github.com/aashutoshkumarr/cineverse/issues)
  [![Python](https://img.shields.io/badge/Python-3.10%2B-blue?logo=python&logoColor=white)](https://www.python.org/)
  [![FastAPI](https://img.shields.io/badge/FastAPI-0.109%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
  [![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
  [![Vite](https://img.shields.io/badge/Vite-8.3-646C9A?logo=vite&logoColor=white)](https://vitejs.dev/)
  [![ML Powered](https://img.shields.io/badge/ML-Cosine%20Similarity-f97316)](#machine-learning-recommendation-engine)
  [![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
</div>

---

## 📸 Platform Showcase & Previews

<div align="center">
  <h3>🎬 Immersive Multi-Server Cinema Player & Episode Selector</h3>
  <img src="docs/images/player-preview.png" alt="Cineverse Player Interface" width="95%" style="border-radius: 12px; border: 1px solid rgba(255,255,255,0.15); box-shadow: 0 10px 30px rgba(0,0,0,0.6);" />
  <br/><br/>
  
  <table width="100%">
    <tr>
      <td width="50%" align="center">
        <b>📺 Multi-Season & Multi-Episode Hub</b><br/><br/>
        <img src="docs/images/episodes-preview.png" alt="Season & Episode Selector" width="100%" style="border-radius: 10px; border: 1px solid rgba(255,255,255,0.1);" />
      </td>
      <td width="50%" align="center">
        <b>🔍 Dedicated Grid Search & Card Previews</b><br/><br/>
        <img src="docs/images/search-cards-preview.png" alt="Search Grid & Badges" width="100%" style="border-radius: 10px; border: 1px solid rgba(255,255,255,0.1);" />
      </td>
    </tr>
  </table>
</div>

---

## 🏛️ System Architecture Diagram

```mermaid
graph TD
    Client["🌐 User Web Client (React 19 + Vite 8)"]
    
    subgraph Frontend["Frontend Layer (Port 3001)"]
        UI["🎨 Cosmic Glassmorphic UI"]
        Search["🔍 Pill Capsule Search & Grid View"]
        Infinite["♾️ IntersectionObserver Infinite Scroll"]
        Player["▶️ Ultra-Fast Cinema Player Engine"]
        Storage["💾 LocalStorage (Preferred Server Memory)"]
    end
    
    subgraph Backend["Backend Layer (FastAPI - Port 8000)"]
        Router["⚡ FastAPI Core REST Router"]
        StreamRouter["📡 Multi-Server CDN Router"]
        MLRec["🤖 Hybrid ML Recommender Engine"]
        DB["💾 SQLite3 Database (app.db)"]
    end

    subgraph DataML["Data & ML Layer"]
        Pickle["🧠 5k TMDB Cosine Similarity Vectors"]
        Catalog["🗂️ 2,530+ Curated Titles (netmirror_catalog.json)"]
    end

    subgraph CDNStreams["Global High-Speed CDN Mirrors"]
        Server1["🚀 Server 1 (vidlink.pro)"]
        Server2["⚡ Server 2 (vidprime.top)"]
        Server3["🎬 Server 3 (vidrock.net)"]
        Server4["🛡️ Server 4 (vidsrc.su)"]
        Server5["🌐 Multi-Lang (autoembed.me / 2embed.cc)"]
    end

    Client --> UI
    UI --> Search
    UI --> Infinite
    UI --> Player
    UI --> Storage

    Search --> Router
    Infinite --> Router
    Player --> StreamRouter

    Router --> DB
    Router --> MLRec
    MLRec --> Pickle
    MLRec --> Catalog

    StreamRouter --> Server1
    StreamRouter --> Server2
    StreamRouter --> Server3
    StreamRouter --> Server4
    StreamRouter --> Server5
```

---

## 🔄 User Playback & Recommendation Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as 👤 Viewer
    participant Web as 💻 React Frontend
    participant API as ⚡ FastAPI Backend
    participant ML as 🤖 ML Cosine Engine
    participant CDN as 🌐 High-Speed CDN Stream

    User->>Web: Opens Cineverse & Selects Movie / TV Series
    Web->>API: GET /api/watch/{id}?type=tv&season=1&episode=1
    par Fetch Streaming Mirrors
        API->>CDN: Resolve active 200 OK CDN stream links
        CDN-->>API: Active ultra-fast mirrors (Server 1 - 4)
    and Compute Similar Titles
        API->>ML: Query Cosine Similarity on content tags
        ML-->>API: Top catalog-matching recommendations
    end
    API-->>Web: Return player stream + episode list + recommendations
    Web->>CDN: Instant Embed Playback (Zero buffer, auto-persisted server)
    CDN-->>User: Seamless Full HD Cinema Streaming
```

---

## 📂 Project Directory Structure

```text
cineverse/
├── 📁 backend/                        # High-Performance FastAPI Backend
│   ├── main.py                       # RESTful API endpoints, shelves & proxy
│   ├── streaming_service.py          # Multi-server CDN router & failover logic
│   ├── recommender.py                # Hybrid Cosine Similarity ML recommendation engine
│   └── database.py                   # SQLite Watchlist, History & Resume playback
│
├── 📁 frontend/                       # Modern React 19 + Vite 8 Single Page Application
│   ├── 📁 public/                    # High-res brand logos, SVGs & favicons
│   │   ├── cineverse-card.png        # Official 1024x1024 cosmic squircle card
│   │   ├── cineverse-logo.png        # Isolated transparent C-O Saturn logo
│   │   ├── cineverse-card.svg        # Scalable vector card format
│   │   ├── cineverse-logo.svg        # Scalable vector logo format
│   │   └── favicon.png               # Browser tab icon
│   ├── 📁 src/
│   │   ├── 📁 components/            # Reusable UI modules
│   │   │   ├── Navbar.jsx            # Pill capsule search bar & instant recommendations
│   │   │   ├── MovieCard.jsx         # Card badges, circular ratings & release year
│   │   │   ├── VideoPlayer.jsx       # Adaptive HLS/Direct video player (144p-4K)
│   │   │   ├── TrailerPlayer.jsx     # Click-to-play privacy-enhanced trailer hub
│   │   │   ├── HeroBanner.jsx        # Personalized spotlight hero with movable poster card
│   │   │   ├── CosmicGlobe.jsx       # Interactive 3D wireframe globe hero canvas
│   │   │   └── MovieShelf.jsx        # Horizontal scrolling shelves
│   │   ├── 📁 pages/                 # Route views
│   │   │   ├── HomePage.jsx          # Infinite Scroll feed & country filters
│   │   │   ├── WatchPage.jsx         # Full player, seasons/episodes selector & cast
│   │   │   ├── SearchPage.jsx        # Dedicated full-page grid search
│   │   │   ├── WatchlistPage.jsx     # Saved titles
│   │   │   └── HistoryPage.jsx       # Resume playback progress
│   │   └── 📁 services/
│   │       └── api.js                # Frontend API client
│   ├── index.html                    # Root HTML5 template
│   └── vite.config.js                # Vite build configuration
│
├── 📁 .github/                        # CI/CD workflows, Dependabot & templates
│   ├── workflows/
│   │   ├── ci.yml                    # Backend tests, ML eval, frontend lint & build
│   │   └── keep-alive.yml            # Scheduled Render health ping
│   ├── ISSUE_TEMPLATE/               # Structured bug & feature request forms
│   ├── PULL_REQUEST_TEMPLATE.md      # Contributor PR checklist
│   └── dependabot.yml                # Automated dependency updates
│
├── 📁 docs/
│   ├── diagrams/
│   │   └── cineverse-architecture.svg
│   └── 📁 images/                    # UI screenshots & showcase previews
│       ├── player-preview.png
│       ├── episodes-preview.png
│       ├── search-cards-preview.png
│       └── workflow-diagram.png
│
├── 📁 tests/
│   └── test_backend.py               # Automated backend, ML & DB unit tests
│
├── 📄 netmirror_catalog.json          # Curated 2,534+ authentic movies, anime & TV series
├── 📄 evaluate_recommender.py         # Recommendation engine evaluation & latency suite
├── 📄 Movie-Recommendation-System.ipynb # ML Training & exploratory analysis notebook
├── 📄 START_CINEVERSE.bat             # 1-Click launcher for Windows
├── 📄 requirements.txt                # Python backend dependencies
├── 📄 Procfile                        # Production process configuration
├── 📄 setup.sh                        # Deployment shell script
├── 📄 LICENSE                         # MIT License
├── 📄 CONTRIBUTING.md                 # Contribution guide & dev workflow
├── 📄 CODE_OF_CONDUCT.md              # Contributor Covenant v2.1
├── 📄 SECURITY.md                     # Vulnerability reporting policy
└── 📄 README.md                       # Documentation & Project Guide
```

---

## ⚡ Key Highlights & Capabilities

| Capability | Implementation | Benefit |
| :--- | :--- | :--- |
| **Instant Streaming** | `t = 0ms` parallel iframe mounting (`vidlink.pro`, `vidprime.top`, `vidrock.net`, `vidsrc.su`, `autoembed.me`, `2embed.cc`) | Clean multi-server switcher with sandboxed fallback & fast startup |
| **Anime & Global Shelves** | Dedicated Anime Action, Romance/Ghibli, K-Drama, C-Drama & Bollywood shelves | Curated 2,534+ catalog with alt-title search (`Pawn` / `Dambo`, Anime, Dramas) |
| **TV Series Tracking** | Dynamic Season & Episode mapping with authentic episode stills | Real-time multi-season navigation for global & regional series |
| **Hybrid ML Recommender** | Content-based Cosine Similarity vectors mapped to curated catalog | Guaranteed authentic posters & ratings with zero generic fallbacks |
| **Infinite Continuous Feed** | `IntersectionObserver` with advance 400px rootMargin pre-loading | Eliminates manual "Load More" buttons for frictionless browsing |
| **Persistent Memory** | `localStorage` server persistence + SQLite playback history | Never lose your chosen server or watched minutes |

---

## 🚀 Quick Start & Installation Guide

Get **Cineverse** up and running on your local machine in under 2 minutes!

### 📋 Prerequisites

Before getting started, make sure you have the following installed on your machine:
- **Python 3.10+** — [Download Python](https://www.python.org/downloads/) (Make sure to check *"Add Python to PATH"* during installation)
- **Node.js (v18 or higher)** & **npm** — [Download Node.js](https://nodejs.org/)
- **Git** — [Download Git](https://git-scm.com/)

---

### ⚡ Option 1: 1-Click Auto Launcher (Windows — Recommended)

No manual terminal commands needed! We provide a pre-configured automation script that boots both full-stack services and opens your browser:

1. Clone or download the repository to your PC.
2. In the root directory, simply double-click on:
   ```cmd
   START_CINEVERSE.bat
   ```
3. What happens automatically:
   - 📡 Boots the **FastAPI Backend server** on `http://127.0.0.1:8000`
   - ⚡ Boots the **Vite + React Frontend** on `http://localhost:3001`
   - 🌐 Automatically launches Cineverse in your default browser!
   - 💡 *Keep the launcher window open or minimized while streaming.*

---

### 💻 Option 2: Step-by-Step Manual Setup (Cross-Platform)

Follow these clear, step-by-step instructions for Windows, macOS, or Linux.

#### Step 1: Clone the Repository
Open your terminal (PowerShell, Bash, or Command Prompt) and run:
```bash
git clone https://github.com/aashutoshkumarr/cineverse.git
cd cineverse
```

---

#### Step 2: Configure & Start the Python Backend

Open a terminal in the project root:

1. **Create an isolated Virtual Environment**:
   ```bash
   python -m venv venv
   ```

2. **Activate the Virtual Environment**:
   - **Windows (PowerShell / Command Prompt)**:
     ```powershell
     .\venv\Scripts\activate
     ```
   - **macOS / Linux**:
     ```bash
     source venv/bin/activate
     ```

3. **Install Backend Dependencies**:
   ```bash
   pip install --upgrade pip
   pip install -r requirements.txt
   ```

4. **Run the FastAPI Server**:
   ```bash
   uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
   ```
   > 🟢 **Backend status:** Running at `http://127.0.0.1:8000`  
   > 📑 **Interactive API Docs (Swagger):** `http://127.0.0.1:8000/docs`

---

#### Step 3: Configure & Start the React Frontend

Open a **new separate terminal window** and navigate into the `frontend` folder:

1. **Navigate to Frontend directory**:
   ```bash
   cd frontend
   ```

2. **Install Node Packages**:
   ```bash
   npm install
   ```

3. **Launch the Vite Development Server**:
   ```bash
   npm run dev -- --port 3001 --host 0.0.0.0
   ```
   > 🟢 **Frontend status:** Ready in ~200ms!

---

#### Step 4: Open & Enjoy Cineverse!

Open any web browser (Chrome, Edge, Brave, Safari, Firefox) and paste:
👉 **[http://localhost:3001](http://localhost:3001)**

> 📱 **Streaming from phone on same Wi-Fi?**  
> Vite prints your local network IP (e.g., `http://192.168.x.x:3001`). Simply open that URL on your phone or tablet connected to the same Wi-Fi!

---

## 🔧 Environment & Port Reference

| Service | Host | Port | Endpoint URL | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Vite Frontend** | `localhost` | `3001` | `http://localhost:3001` | Single-Page Application & Cinema UI |
| **FastAPI Backend** | `127.0.0.1` | `8000` | `http://127.0.0.1:8000` | REST API, Streaming Router & Proxy |
| **API Docs (Swagger)** | `127.0.0.1` | `8000` | `http://127.0.0.1:8000/docs` | Interactive API documentation |
| **Local Database** | Local SQLite | — | `backend/app.db` | Watchlist, Watch History & Timestamps |

---

## 🧪 Testing & Evaluation

Run the automated checks locally before opening a pull request:

```bash
# Backend unit tests (catalog, streaming mirrors, ML engine, SQLite persistence)
python -m unittest discover -s tests -p "test_*.py"

# Recommendation engine benchmark & latency report
python evaluate_recommender.py

# Frontend linting (oxlint) & production build
cd frontend
npm run lint
npm run build
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!  
Check out [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and guidelines, review our [Code of Conduct](CODE_OF_CONDUCT.md), and browse the [issues page](https://github.com/aashutoshkumarr/cineverse/issues) to get started.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

### Open Areas for Contributors
- Expand FastAPI endpoint integration tests in `tests/test_backend.py`
- Resolve `oxlint` warnings in `frontend/src/` (hook dependencies & unused catch bindings)
- Improve keyboard navigation, focus states, and ARIA accessibility
- Add offline-first PWA support or enhanced recommendation evaluation metrics

Please report security issues privately following [SECURITY.md](SECURITY.md).

---

## ⚖️ Legal Disclaimer, Content Architecture & Media Attribution

Cineverse is built as an educational and portfolio demonstration of modern full-stack media engineering, high-performance streaming architecture, and Machine Learning content recommendation systems.

- **Metadata & Posters**: Movie, television series, and talent metadata are populated via [The Movie Database (TMDB) API](https://developer.themoviedb.org/) and [AniList API](https://graphql.anilist.co/). This product uses the TMDB API but is not endorsed or certified by TMDB.
- **ML Recommendations**: Runs a dual-layer Cosine Similarity engine — full TMDB-5000 pickle vectors locally (`python train_model.py`) plus a zero-dependency built-in TF-IDF Cosine Similarity index over `netmirror_catalog.json` in lightweight/cloud deployments.
- **Multi-User Isolation & CORS**: Watchlist, watch history, and continue-watching states are isolated per client via `X-User-Id` (`localStorage` UUID), and CORS is restricted to the deployed Vercel production domain and local dev origins.
- **Language & Subtitle Preferences**: Audio/dubbed pills and CC subtitle selectors pass ISO language hints (`lang`, `sub`, `ds_lang`) to compatible players; actual track availability depends on the selected external mirror.
- **Trailers & Promos**: Official preview trailers are embedded directly from authorized promotional YouTube and CDN video channels.
- **Streaming Mirror Architecture**: Built-in **Ad-Shield** iframe sandboxing blocks forced popups and redirects across external mirrors. Monitor live mirror availability via `GET /api/streams/health`. For commercial production environments, operators should stream self-hosted or licensed catalog content (e.g. via Cloudflare Stream, AWS CloudFront, or Bitmovin) with DRM authorization.
- **Viewing Providers**: Where full-length native streams are unavailable, Cineverse integrates TMDB Watch Providers to direct users to authorized official platforms (Netflix, Prime Video, Apple TV, Disney+).

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  <sub>Built with ❤️ by <a href="https://github.com/aashutoshkumarr">Ashutosh Kumar</a>. Powered by FastAPI, React & Machine Learning.</sub>
</div>
