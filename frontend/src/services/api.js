// Dynamic API Base URL: Uses VITE_API_BASE_URL if configured, otherwise falls back to current hostname on port 8000
const getApiBase = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  if (typeof window !== "undefined" && window.location && window.location.hostname) {
    if (window.location.hostname.includes("vercel.app")) {
      return "https://cineverse-api-2m54.onrender.com/api";
    }
    if (window.location.hostname.includes("localhost") || window.location.hostname === "127.0.0.1") {
      return `http://${window.location.hostname}:8000/api`;
    }
    return "https://cineverse-api-2m54.onrender.com/api";
  }
  return "https://cineverse-api-2m54.onrender.com/api";
};

const API_BASE = getApiBase();

// Persistent per-browser user identifier so watchlists & histories never mix across visitors
export function getUserId() {
  if (typeof window === "undefined") return "default_user";
  try {
    let uid = localStorage.getItem("cineverse_user_id");
    if (!uid) {
      uid = (window.crypto?.randomUUID ? `cv_${window.crypto.randomUUID()}` : `cv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
      localStorage.setItem("cineverse_user_id", uid);
    }
    return uid;
  } catch (_) {
    return "default_user";
  }
}

function getUserHeaders(extra = {}) {
  return { "X-User-Id": getUserId(), ...extra };
}

async function fetchWithRetry(url, retries = 2, delayMs = 900, timeoutMs = 25000, headers = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, headers });
      clearTimeout(timer);
      if (!res.ok) {
        if (res.status >= 500 && attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
          continue;
        }
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

export async function fetchHealth() {
  try {
    return await fetchWithRetry(`${API_BASE}/health`, 2, 1500);
  } catch (err) {
    console.error("fetchHealth error:", err);
    return { status: "offline", total_catalog: 0 };
  }
}

export function getCachedFeed() {
  try {
    const raw = localStorage.getItem("cineverse_cache_feed_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.results) && Date.now() - (parsed.ts || 0) < 1000 * 60 * 30) {
      return parsed;
    }
  } catch (_) {}
  return null;
}

export function getCachedShelves() {
  try {
    const raw = localStorage.getItem("cineverse_cache_shelves_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.data) && Date.now() - (parsed.ts || 0) < 1000 * 60 * 30) {
      return parsed.data;
    }
  } catch (_) {}
  return null;
}

export async function fetchMovies(page = 1, limit = 24, country = "All", category = "All", language = "All") {
  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      country,
      category,
      language
    });
    const data = await fetchWithRetry(`${API_BASE}/movies?${params}`, 2, 900, 25000);
    if (page === 1 && country === "All" && category === "All" && language === "All" && Array.isArray(data?.results) && data.results.length > 0) {
      try {
        localStorage.setItem("cineverse_cache_feed_v1", JSON.stringify({ ...data, ts: Date.now() }));
      } catch (_) {}
    }
    return data;
  } catch (err) {
    console.error("fetchMovies error:", err);
    return { results: [], total: 0, page, has_more: false };
  }
}

export async function fetchShelves() {
  try {
    const data = await fetchWithRetry(`${API_BASE}/shelves`, 2, 900, 25000, getUserHeaders());
    if (Array.isArray(data) && data.length > 0) {
      try {
        localStorage.setItem("cineverse_cache_shelves_v1", JSON.stringify({ data, ts: Date.now() }));
      } catch (_) {}
    }
    return data;
  } catch (err) {
    console.error("fetchShelves error:", err);
    return [];
  }
}

export async function searchMovies(q, lang = "All") {
  try {
    const langParam = lang && lang !== "All" ? `&lang=${encodeURIComponent(lang)}` : "";
    return await fetchWithRetry(`${API_BASE}/search?q=${encodeURIComponent(q)}${langParam}`, 3, 1500);
  } catch (err) {
    console.error("searchMovies error:", err);
    return { results: [], count: 0 };
  }
}

export async function fetchMovieBackdrop(id, type = "") {
  try {
    const typeQuery = (type && type !== "null" && type !== "undefined") ? `&type=${type}` : "";
    return await fetchWithRetry(`${API_BASE}/movie/${id}?lite=true${typeQuery}`, 1, 700, 12000);
  } catch (_) {
    return null;
  }
}

export async function fetchMovieDetail(id, type = "", s = 1, e = 1, lang = "", sub = "") {
  const cacheKey = `cineverse_detail_${id}_${type || ""}_${s}_${lang || ""}_${sub || ""}`;
  try {
    const cachedRaw = sessionStorage.getItem(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed && parsed.data && Date.now() - (parsed.ts || 0) < 1000 * 60 * 10) {
        return parsed.data;
      }
    }
  } catch (_) {}

  try {
    const typeQuery = (type && type !== "null" && type !== "undefined") ? `&type=${type}` : "";
    const langQuery = lang ? `&lang=${encodeURIComponent(lang)}` : "";
    const subQuery = sub ? `&sub=${encodeURIComponent(sub)}` : "";
    const data = await fetchWithRetry(`${API_BASE}/movie/${id}?s=${s}&e=${e}${typeQuery}${langQuery}${subQuery}`, 2, 900, 25000, getUserHeaders());
    if (data && data.item) {
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ data, ts: Date.now() }));
      } catch (_) {}
    }
    return data;
  } catch (err) {
    console.error("fetchMovieDetail error:", err);
    return null;
  }
}

export async function fetchRecommendations(id, title) {
  try {
    const params = new URLSearchParams();
    if (title) params.append("title", title);
    const data = await fetchWithRetry(`${API_BASE}/recommend/${id}?${params}`, 1, 1500);
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.results) ? data.results : [];
  } catch (err) {
    console.error("fetchRecommendations error:", err);
    return [];
  }
}

export function saveRecentSearch(query, items = []) {
  try {
    const cleanQ = String(query || "").trim();
    if (!cleanQ) return;
    const compactItems = (Array.isArray(items) ? items : [])
      .filter((m) => m && m.id && m.poster)
      .slice(0, 5)
      .map((m) => ({
        id: m.id,
        title: m.title || m.clean_title,
        poster: m.poster,
        backdrop: m.backdrop || null,
        overview: m.overview || "",
        rating: m.rating || 7.5,
        year: m.year || "2024",
        country: m.country || "International",
        media_type: m.media_type || "movie",
        category: m.category || ""
      }));
    localStorage.setItem(
      "cineverse_recent_search",
      JSON.stringify({ query: cleanQ, items: compactItems, updatedAt: Date.now() })
    );
  } catch (_) {}
}

export function saveRecentInteraction(item, reason = "played") {
  try {
    if (!item || !item.id) return;
    const snapshot = {
      id: item.id,
      tmdb_id: item.tmdb_id || item.id,
      title: item.title || item.clean_title || "Featured Title",
      poster: item.poster || "",
      backdrop: item.backdrop || null,
      overview: item.overview || "",
      rating: item.rating || 7.5,
      year: item.year || "2024",
      country: item.country || "International",
      media_type: item.media_type || "movie",
      category: item.category || "",
      reason,
      updatedAt: Date.now()
    };
    localStorage.setItem("cineverse_recent_interaction", JSON.stringify(snapshot));
  } catch (_) {}
}

export function getPersonalHeroSignals() {
  let recentInteraction = null;
  let recentSearch = null;
  try {
    const rawInt = localStorage.getItem("cineverse_recent_interaction");
    if (rawInt) recentInteraction = JSON.parse(rawInt);
  } catch (_) {}
  try {
    const rawSearch = localStorage.getItem("cineverse_recent_search");
    if (rawSearch) recentSearch = JSON.parse(rawSearch);
  } catch (_) {}
  return { recentInteraction, recentSearch };
}

export async function fetchWatchlist() {
  try {
    const res = await fetch(`${API_BASE}/watchlist`, { headers: getUserHeaders() });
    if (!res.ok) throw new Error("Failed to fetch watchlist");
    return await res.json();
  } catch (err) {
    console.error("fetchWatchlist error:", err);
    return [];
  }
}

export async function addToWatchlist(item) {
  try {
    const res = await fetch(`${API_BASE}/watchlist`, {
      method: "POST",
      headers: getUserHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(item)
    });
    return await res.json();
  } catch (err) {
    console.error("addToWatchlist error:", err);
    return null;
  }
}

export async function removeFromWatchlist(id) {
  try {
    const res = await fetch(`${API_BASE}/watchlist/${id}`, {
      method: "DELETE",
      headers: getUserHeaders()
    });
    return await res.json();
  } catch (err) {
    console.error("removeFromWatchlist error:", err);
    return null;
  }
}

export async function fetchHistory() {
  try {
    const res = await fetch(`${API_BASE}/history`, { headers: getUserHeaders() });
    if (!res.ok) throw new Error("Failed to fetch history");
    return await res.json();
  } catch (err) {
    console.error("fetchHistory error:", err);
    return [];
  }
}

export async function addToHistory(item) {
  try {
    const res = await fetch(`${API_BASE}/history`, {
      method: "POST",
      headers: getUserHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(item)
    });
    return await res.json();
  } catch (err) {
    console.error("addToHistory error:", err);
    return null;
  }
}

export async function updatePlaybackProgress(tmdbId, progressSeconds, durationSeconds, season = 1, episode = 1) {
  try {
    const res = await fetch(`${API_BASE}/history/${tmdbId}/progress`, {
      method: "POST",
      headers: getUserHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        progress_seconds: progressSeconds,
        duration_seconds: durationSeconds,
        season,
        episode
      })
    });
    return res.json();
  } catch (e) {
    return null;
  }
}

export async function clearHistory() {
  try {
    localStorage.removeItem("cineverse_recent_interaction");
    localStorage.removeItem("cineverse_recent_search");
  } catch (_) {}
  try {
    const res = await fetch(`${API_BASE}/history`, {
      method: "DELETE",
      headers: getUserHeaders()
    });
    return await res.json();
  } catch (err) {
    console.error("clearHistory error:", err);
    return null;
  }
}
