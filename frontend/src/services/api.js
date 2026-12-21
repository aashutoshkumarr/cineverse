import {
  buildLocalHistoryKey,
  buildLocalWatchlistKey,
  getFallbackMovieDetail,
  getFallbackMovies,
  getFallbackRecommendations,
  getFallbackSearch,
  getFallbackShelves,
  loadStaticCatalog,
  readLocalList,
  writeLocalList
} from "./catalogFallback";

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

let backendCooldownUntil = 0;
let wakePingInFlight = false;

function isBackendCoolingDown() {
  return Date.now() < backendCooldownUntil;
}

function triggerBackendCooldown(ms = 45000, wakeSilently = false) {
  backendCooldownUntil = Date.now() + ms;
  if (wakeSilently && !wakePingInFlight && typeof fetch === "function") {
    wakePingInFlight = true;
    fetch(`${API_BASE}/health`)
      .then((res) => {
        if (res.ok) backendCooldownUntil = 0;
      })
      .catch(() => {})
      .finally(() => {
        wakePingInFlight = false;
      });
  }
}

async function fetchWithRetry(url, retries = 1, delayMs = 600, timeoutMs = 2200, headers = {}) {
  if (isBackendCoolingDown()) {
    throw new Error("Backend cooldown active");
  }
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, headers });
      clearTimeout(timer);
      if (res.status === 429) {
        triggerBackendCooldown(60000);
        throw new Error("HTTP 429");
      }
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
      // Network/CORS block (common when edge 429/502 omits CORS headers): trip cooldown cleanly
      if (err && err.name === "TypeError") {
        triggerBackendCooldown(45000);
        break;
      }
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
      }
    }
  }
  if (lastError && lastError.name === "AbortError") {
    triggerBackendCooldown(30000, true);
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
  loadStaticCatalog().catch(() => {});
  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      country,
      category,
      language
    });
    const data = await fetchWithRetry(`${API_BASE}/movies?${params}`, 0, 300, 2000);
    if (page === 1 && country === "All" && category === "All" && language === "All" && Array.isArray(data?.results) && data.results.length > 0) {
      try {
        localStorage.setItem("cineverse_cache_feed_v1", JSON.stringify({ ...data, ts: Date.now() }));
      } catch (_) {}
    }
    return data;
  } catch (err) {
    console.warn("fetchMovies using CDN catalog fallback:", err?.message || err);
    return await getFallbackMovies(page, limit, country, category, language);
  }
}

export async function fetchShelves() {
  loadStaticCatalog().catch(() => {});
  try {
    const data = await fetchWithRetry(`${API_BASE}/shelves`, 0, 300, 2000, getUserHeaders());
    if (Array.isArray(data) && data.length > 0) {
      try {
        localStorage.setItem("cineverse_cache_shelves_v1", JSON.stringify({ data, ts: Date.now() }));
      } catch (_) {}
    }
    return data;
  } catch (err) {
    console.warn("fetchShelves using CDN catalog fallback:", err?.message || err);
    return await getFallbackShelves(getUserId());
  }
}

export async function searchMovies(q, lang = "All") {
  loadStaticCatalog().catch(() => {});
  try {
    const langParam = lang && lang !== "All" ? `&lang=${encodeURIComponent(lang)}` : "";
    return await fetchWithRetry(`${API_BASE}/search?q=${encodeURIComponent(q)}${langParam}`, 0, 300, 2500);
  } catch (err) {
    console.warn("searchMovies using CDN catalog fallback:", err?.message || err);
    return await getFallbackSearch(q, lang);
  }
}

export async function fetchMovieBackdrop(id, type = "") {
  try {
    const typeQuery = (type && type !== "null" && type !== "undefined") ? `&type=${type}` : "";
    return await fetchWithRetry(`${API_BASE}/movie/${id}?lite=true${typeQuery}`, 0, 300, 2000);
  } catch (_) {
    return null;
  }
}

export async function fetchMovieDetail(id, type = "", s = 1, e = 1, lang = "", sub = "") {
  loadStaticCatalog().catch(() => {});
  const cacheKey = `cineverse_detail_v3_${id}_${type || ""}_${s}_${lang || ""}_${sub || ""}`;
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
    const data = await fetchWithRetry(`${API_BASE}/movie/${id}?s=${s}&e=${e}${typeQuery}${langQuery}${subQuery}`, 0, 300, 2200, getUserHeaders());
    if (data && data.item) {
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ data, ts: Date.now() }));
      } catch (_) {}
    }
    return data;
  } catch (err) {
    console.warn("fetchMovieDetail using CDN catalog fallback:", err?.message || err);
    return await getFallbackMovieDetail(id, type, s, lang, sub, getUserId());
  }
}

export async function fetchRecommendations(id, title) {
  try {
    const params = new URLSearchParams();
    if (title) params.append("title", title);
    const data = await fetchWithRetry(`${API_BASE}/recommend/${id}?${params}`, 0, 300, 2000);
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.results) ? data.results : [];
  } catch (err) {
    console.warn("fetchRecommendations using CDN catalog fallback:", err?.message || err);
    return await getFallbackRecommendations(id, title, 12);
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
  const localKey = buildLocalWatchlistKey(getUserId());
  try {
    const data = await fetchWithRetry(`${API_BASE}/watchlist`, 0, 300, 2000, getUserHeaders());
    if (Array.isArray(data)) {
      writeLocalList(localKey, data);
      return data;
    }
    return readLocalList(localKey);
  } catch (_) {
    return readLocalList(localKey);
  }
}

export async function addToWatchlist(item) {
  const localKey = buildLocalWatchlistKey(getUserId());
  const existing = readLocalList(localKey);
  const tid = item?.tmdb_id || item?.id;
  if (tid) {
    const updated = [{ ...item, tmdb_id: tid }, ...existing.filter((x) => String(x.tmdb_id || x.id) !== String(tid))];
    writeLocalList(localKey, updated);
  }
  try {
    if (isBackendCoolingDown()) return { status: "success", offline_saved: true };
    const res = await fetch(`${API_BASE}/watchlist`, {
      method: "POST",
      headers: getUserHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(item)
    });
    return await res.json();
  } catch (_) {
    return { status: "success", offline_saved: true };
  }
}

export async function removeFromWatchlist(id) {
  const localKey = buildLocalWatchlistKey(getUserId());
  const existing = readLocalList(localKey);
  writeLocalList(localKey, existing.filter((x) => String(x.tmdb_id || x.id) !== String(id)));
  try {
    if (isBackendCoolingDown()) return { status: "success", offline_saved: true };
    const res = await fetch(`${API_BASE}/watchlist/${id}`, {
      method: "DELETE",
      headers: getUserHeaders()
    });
    return await res.json();
  } catch (_) {
    return { status: "success", offline_saved: true };
  }
}

export async function fetchHistory() {
  const localKey = buildLocalHistoryKey(getUserId());
  try {
    const data = await fetchWithRetry(`${API_BASE}/history`, 0, 300, 2000, getUserHeaders());
    if (Array.isArray(data)) {
      writeLocalList(localKey, data);
      return data;
    }
    return readLocalList(localKey);
  } catch (_) {
    return readLocalList(localKey);
  }
}

export async function addToHistory(item) {
  const localKey = buildLocalHistoryKey(getUserId());
  const existing = readLocalList(localKey);
  const tid = item?.tmdb_id || item?.id;
  if (tid) {
    const entry = { ...item, tmdb_id: tid, last_watched: new Date().toISOString() };
    const updated = [entry, ...existing.filter((x) => String(x.tmdb_id || x.id) !== String(tid))].slice(0, 40);
    writeLocalList(localKey, updated);
  }
  try {
    if (isBackendCoolingDown()) return { status: "success", offline_saved: true };
    const res = await fetch(`${API_BASE}/history`, {
      method: "POST",
      headers: getUserHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(item)
    });
    return await res.json();
  } catch (_) {
    return { status: "success", offline_saved: true };
  }
}

export async function updatePlaybackProgress(tmdbId, progressSeconds, durationSeconds, season = 1, episode = 1) {
  try {
    if (isBackendCoolingDown()) return null;
    const res = await fetch(`${API_BASE}/playback/progress`, {
      method: "POST",
      headers: getUserHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        tmdb_id: Number(tmdbId),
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

export async function fetchRegisteredStreams() {
  try {
    return await fetchWithRetry(`${API_BASE}/streams?include_unavailable=true`, 0, 300, 3500);
  } catch (err) {
    return { count: 0, streams: [], error: err?.message || "Backend offline" };
  }
}

export async function checkStreamsHealth() {
  return await fetchWithRetry(`${API_BASE}/streams/health`, 0, 300, 8000);
}

export async function registerAuthorizedStream(payload, adminKey) {
  const res = await fetch(`${API_BASE}/streams`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Key": adminKey || ""
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `HTTP ${res.status}`);
  }
  return data;
}

export async function deleteAuthorizedStream(tmdbId, adminKey) {
  const res = await fetch(`${API_BASE}/streams/${tmdbId}`, {
    method: "DELETE",
    headers: {
      "X-Admin-Key": adminKey || ""
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `HTTP ${res.status}`);
  }
  return data;
}

export async function clearHistory() {
  const localKey = buildLocalHistoryKey(getUserId());
  try {
    localStorage.removeItem("cineverse_recent_interaction");
    localStorage.removeItem("cineverse_recent_search");
    localStorage.removeItem(localKey);
  } catch (_) {}
  try {
    if (isBackendCoolingDown()) return { status: "success", offline_saved: true };
    const res = await fetch(`${API_BASE}/history`, {
      method: "DELETE",
      headers: getUserHeaders()
    });
    return await res.json();
  } catch (_) {
    return { status: "success", offline_saved: true };
  }
}
