const DEFAULT_SUBTITLES = [
  "English",
  "Hindi",
  "Indonesian",
  "Spanish",
  "Korean",
  "Japanese",
  "Chinese",
  "Arabic",
  "French"
];

const LANG_ISO = {
  english: "en",
  hindi: "hi",
  indonesian: "id",
  tamil: "ta",
  telugu: "te",
  malayalam: "ml",
  korean: "ko",
  japanese: "ja",
  chinese: "zh",
  spanish: "es",
  bengali: "bn",
  french: "fr",
  arabic: "ar"
};

const KNOWN_SEASONS = {
  93405: [{ season: 1, episodes: 9, name: "Season 1" }, { season: 2, episodes: 7, name: "Season 2" }, { season: 3, episodes: 6, name: "Season 3" }],
  99966: [{ season: 1, episodes: 12, name: "Season 1" }],
  117376: [{ season: 1, episodes: 16, name: "Season 1" }, { season: 2, episodes: 12, name: "Season 2" }],
  200709: [{ season: 1, episodes: 8, name: "Season 1" }, { season: 2, episodes: 8, name: "Season 2" }],
  127529: [{ season: 1, episodes: 16, name: "Season 1" }],
  215072: [{ season: 1, episodes: 10, name: "Season 1" }, { season: 2, episodes: 10, name: "Season 2" }],
  279388: [{ season: 1, episodes: 40, name: "Season 1" }],
  85937: [{ season: 1, episodes: 26, name: "Season 1" }, { season: 2, episodes: 18, name: "Season 2" }, { season: 3, episodes: 11, name: "Season 3" }, { season: 4, episodes: 8, name: "Season 4" }],
  1429: [{ season: 1, episodes: 25, name: "Season 1" }, { season: 2, episodes: 12, name: "Season 2" }, { season: 3, episodes: 22, name: "Season 3" }, { season: 4, episodes: 30, name: "The Final Season" }],
  95479: [{ season: 1, episodes: 24, name: "Season 1" }, { season: 2, episodes: 23, name: "Season 2" }],
  127532: [{ season: 1, episodes: 12, name: "Season 1" }, { season: 2, episodes: 13, name: "Season 2" }],
  209867: [{ season: 1, episodes: 28, name: "Season 1" }],
  132117: [{ season: 1, episodes: 8, name: "Season 1" }],
  86847: [{ season: 1, episodes: 9, name: "Season 1" }, { season: 2, episodes: 10, name: "Season 2" }, { season: 3, episodes: 10, name: "Season 3" }],
  66732: [{ season: 1, episodes: 8, name: "Season 1" }, { season: 2, episodes: 9, name: "Season 2" }, { season: 3, episodes: 8, name: "Season 3" }, { season: 4, episodes: 9, name: "Season 4" }],
  76479: [{ season: 1, episodes: 8, name: "Season 1" }, { season: 2, episodes: 8, name: "Season 2" }, { season: 3, episodes: 8, name: "Season 3" }, { season: 4, episodes: 8, name: "Season 4" }]
};

let catalogPromise = null;
let cachedCatalog = null;

export function toIsoLang(name) {
  if (!name) return "";
  const clean = String(name).trim().toLowerCase();
  if (["all", "off", "none", "original"].includes(clean)) return "";
  return LANG_ISO[clean] || (clean.length === 2 ? clean : "");
}

export async function loadStaticCatalog() {
  if (Array.isArray(cachedCatalog) && cachedCatalog.length > 0) {
    return cachedCatalog;
  }
  if (!catalogPromise) {
    catalogPromise = fetch("/catalog.json")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          cachedCatalog = data;
          return data;
        }
        return [];
      })
      .catch(() => [])
      .finally(() => {
        if (!cachedCatalog) catalogPromise = null;
      });
  }
  return catalogPromise;
}

function enrichItem(raw) {
  if (!raw) return raw;
  const item = { ...raw };
  const baseLangs = Array.isArray(item.languages) ? item.languages.slice() : [];
  if (item.language && !baseLangs.includes(item.language)) baseLangs.unshift(item.language);
  if (!baseLangs.includes("English")) baseLangs.push("English");
  if (!baseLangs.includes("Hindi")) baseLangs.push("Hindi");
  if (!baseLangs.includes("Indonesian")) baseLangs.push("Indonesian");
  item.languages = Array.from(new Set(baseLangs));
  item.subtitles = Array.isArray(item.subtitles) && item.subtitles.length > 0 ? item.subtitles : DEFAULT_SUBTITLES;
  item.subtitle_count = item.subtitles.length;
  return item;
}

export function buildLocalWatchlistKey(userId) {
  return `cineverse_local_watchlist_${userId || "default_user"}`;
}

export function buildLocalHistoryKey(userId) {
  return `cineverse_local_history_${userId || "default_user"}`;
}

export function readLocalList(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function writeLocalList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (_) {}
}

export async function getFallbackShelves(userId) {
  const catalog = await loadStaticCatalog();
  if (!catalog.length) return [];

  const take = (arr, n = 10) => arr.slice(0, n).map(enrichItem);
  const shelves = [];

  const history = readLocalList(buildLocalHistoryKey(userId));
  const continueWatching = history
    .filter((h) => Number(h.progress_seconds || 0) > 0)
    .slice(0, 10)
    .map((h) => ({
      ...h,
      id: h.tmdb_id || h.id,
      progress_percent: Math.round(((h.progress_seconds || 0) / Math.max(h.duration_seconds || 1, 1)) * 1000) / 10
    }));

  if (continueWatching.length > 0) {
    shelves.push({
      id: "continue_watching",
      title: "▶ Continue Watching",
      tag: "Resume Playback",
      is_continue_watching: true,
      items: continueWatching
    });
  }

  const priorityIds = [385687, 200709, 132117, 19995, 157336, 27205, 99966, 550, 507941, 320873];
  const priorityItems = priorityIds
    .map((pid) => catalog.find((m) => m.id === pid))
    .filter(Boolean);
  const otherTrending = catalog.filter((m) => !priorityIds.includes(m.id) && Number(m.rating || 0) >= 7.8);
  shelves.push({
    id: "trending",
    title: "🔥 Trending Now on Cineverse",
    tag: "Popular Blockbusters",
    items: [...priorityItems, ...otherTrending].slice(0, 12).map(enrichItem)
  });

  const cartoons = catalog.filter((m) => m.category === "Animation");
  const animePriority = [
    1429, 85937, 95479, 13916, 127532, 209867, 37854, 31910,
    31911, 114410, 88803, 240411, 46298, 65930, 42509, 30984, 120089, 63926
  ];
  const animeRomancePriority = [
    372058, 110070, 271607, 75214, 378064, 916224, 85991, 129,
    4935, 504253, 220542, 83121, 230059, 61663, 207250, 68854,
    196944, 65648, 8392, 652837, 119100, 123876, 1043, 139130
  ];
  const animeFavs = animePriority.map((aid) => catalog.find((m) => m.id === aid)).filter(Boolean);
  const animeOthers = catalog.filter((m) => m.category === "Anime" && !animePriority.includes(m.id) && !animeRomancePriority.includes(m.id));
  const animeRomance = animeRomancePriority.map((aid) => catalog.find((m) => m.id === aid)).filter(Boolean);

  const kdramaPriority = [93405, 200709, 99966, 117376, 127529, 215072, 96648, 113268, 233347];
  const kdramaFavs = kdramaPriority.map((kid) => catalog.find((m) => m.id === kid)).filter(Boolean);
  const kdramaOthers = catalog.filter((m) => m.country === "Korea" && !kdramaPriority.includes(m.id) && m.title !== "Infinite Challenge");

  const hindi = catalog.filter((m) => m.country === "India" && m.category === "Hindi");
  const south = catalog.filter((m) => m.country === "India" && ["Telugu", "Tamil", "Malayalam"].includes(m.category));
  const hollywood = catalog.filter((m) => m.country === "USA" && m.category === "Hollywood");
  const hallOfFame = catalog.filter((m) => Number(m.rating || 0) >= 8.2);
  const china = catalog.filter((m) => m.country === "China");
  const uk = catalog.filter((m) => m.country === "UK");
  const bangla = catalog.filter((m) => m.country === "Bangladesh");

  shelves.push(
    { id: "cartoons", title: "🧸 Cartoons & Nostalgia (Doraemon, Shin-chan, Bheem, Tom & Jerry)", tag: "Cartoons", items: take(cartoons, 10) },
    { id: "anime", title: "⚔️ Top Anime & Japanese Action Legends", tag: "Anime Top Picks", items: take([...animeFavs, ...animeOthers], 16) },
    { id: "anime_romance", title: "💖 Romance, Slice of Life & Studio Ghibli Anime", tag: "Anime Favorites", items: take(animeRomance, 16) },
    { id: "kdrama", title: "🇰🇷 Top K-Dramas & Korean Cinema", tag: "K-Drama", items: take([...kdramaFavs, ...kdramaOthers], 10) },
    { id: "hindi", title: "🇮🇳 Bollywood & Hindi Cinema Blockbusters", tag: "Bollywood", items: take(hindi, 10) },
    { id: "south", title: "🏹 South Indian Pan-India Action (Tollywood, Kollywood, Mollywood)", tag: "South Action", items: take(south, 10) },
    { id: "hollywood", title: "🇺🇸 Hollywood & Western Blockbusters", tag: "Hollywood", items: take(hollywood, 10) },
    { id: "hall_of_fame", title: "⭐ Hall of Fame: All-Time Masterpieces (Rating 8.2+)", tag: "IMDb / TMDB Gold", items: take(hallOfFame, 10) },
    { id: "china", title: "🇨🇳 Chinese Cinema & C-Dramas", tag: "C-Drama", items: take(china, 10) },
    { id: "uk", title: "🇬🇧 British Classics & Crime Series", tag: "BBC & UK", items: take(uk, 10) },
    { id: "bangla", title: "🇧🇩 Bangladeshi Cinema & Hits", tag: "Bengali Cinema", items: take(bangla, 10) }
  );

  return shelves;
}

export async function getFallbackMovies(page = 1, limit = 48, country = "All", category = "All", language = "All") {
  const catalog = await loadStaticCatalog();
  let filtered = catalog;
  if (country && country !== "All") {
    filtered = filtered.filter((m) => String(m.country || "").toLowerCase() === country.toLowerCase());
  }
  if (category && category !== "All") {
    filtered = filtered.filter((m) => String(m.category || "").toLowerCase() === category.toLowerCase());
  }
  if (language && language !== "All") {
    const tLang = language.toLowerCase();
    filtered = filtered.filter((m) => {
      const langs = enrichItem(m).languages || [];
      return langs.some((l) => l.toLowerCase() === tLang);
    });
  }
  const totalItems = filtered.length;
  const start = (Math.max(1, page) - 1) * limit;
  const pageItems = filtered.slice(start, start + limit).map((m) => {
    const enriched = enrichItem(m);
    if (language && language !== "All") enriched.display_language = language;
    return enriched;
  });
  return {
    page,
    limit,
    total_items: totalItems,
    total_pages: Math.max(1, Math.ceil(totalItems / limit)),
    results: pageItems
  };
}

export async function getFallbackSearch(q, lang = "All") {
  const catalog = await loadStaticCatalog();
  const cleanQ = String(q || "").trim().toLowerCase();
  if (!cleanQ) return { query: q, lang, count: 0, results: [] };

  let matches = catalog.filter((m) => {
    if (String(m.clean_title || "").toLowerCase().includes(cleanQ)) return true;
    if (String(m.title || "").toLowerCase().includes(cleanQ)) return true;
    if (Array.isArray(m.alt_titles) && m.alt_titles.some((a) => String(a).toLowerCase().includes(cleanQ))) return true;
    return false;
  }).map(enrichItem);

  if (lang && lang !== "All") {
    const target = lang.toLowerCase();
    matches = matches
      .filter((m) => (m.languages || []).some((l) => l.toLowerCase() === target))
      .map((m) => ({ ...m, display_language: lang }));
  }

  return { query: q, lang, count: matches.length, results: matches.slice(0, 30) };
}

export async function getFallbackRecommendations(movieId, title = "", limit = 12) {
  const catalog = await loadStaticCatalog();
  if (!catalog.length) return [];
  const numId = Number(movieId);
  const seed = catalog.find((m) => m.id === numId)
    || catalog.find((m) => title && String(m.clean_title || m.title || "").toLowerCase() === String(title).toLowerCase());

  const seedGenres = new Set((seed?.genres || []).map((g) => String(g).toLowerCase()));
  const seedTitle = String(seed?.clean_title || title || "").toLowerCase();

  const scored = [];
  for (const m of catalog) {
    if (m.id === numId || !m.poster) continue;
    if (seedTitle && String(m.clean_title || m.title || "").toLowerCase() === seedTitle) continue;
    let score = Number(m.rating || 7.0) * 0.2;
    if (seed) {
      if (m.category === seed.category) score += 4;
      if (m.country === seed.country) score += 2.5;
      if (m.media_type === seed.media_type) score += 1.5;
      for (const g of m.genres || []) {
        if (seedGenres.has(String(g).toLowerCase())) score += 2;
      }
    }
    scored.push({ score, item: enrichItem(m) });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

export async function getFallbackMovieDetail(id, type = "", s = 1, lang = "", sub = "", userId = "default_user") {
  const catalog = await loadStaticCatalog();
  const numId = Number(id);
  let rawItem = catalog.find((m) => m.id === numId) || null;

  // Also check recent local search / interaction snapshot if opened from a TMDB-only search card
  if (!rawItem) {
    try {
      const ri = JSON.parse(localStorage.getItem("cineverse_recent_interaction") || "null");
      if (ri && String(ri.id) === String(id)) rawItem = ri;
    } catch (_) {}
  }

  if (!rawItem) {
    rawItem = {
      id: numId || id,
      title: "Featured Title",
      clean_title: "Featured Title",
      media_type: type === "tv" || type === "series" ? "tv" : "movie",
      rating: 8.0,
      year: "2024",
      country: "International",
      genres: ["Feature"],
      overview: "Stream on CineVerse with multi-server HD playback."
    };
  }

  const item = enrichItem(rawItem);
  const mediaType = (item.media_type === "tv" || item.media_type === "series" || type === "tv" || type === "series") ? "tv" : "movie";
  const mPrefix = mediaType === "movie" ? "movie" : "tv";
  const tvSuffix = mediaType === "tv" ? `/${s}/1` : "";
  const subIso = toIsoLang(sub || lang);
  const audioIso = toIsoLang(lang);
  const dsParam = subIso ? `?ds_lang=${subIso}` : "";
  const vidlinkParam = subIso ? `?sub=${subIso}` : "";
  const autoembedParam = audioIso ? `?lang=${audioIso}` : "";

  const streamingServers = [
    { id: "vidlink", name: "Server 1", url: (mediaType === "movie" ? `https://vidlink.pro/movie/${item.id}` : `https://vidlink.pro/tv/${item.id}/${s}/1`) + vidlinkParam, quality: "1080p", is_direct: false, sandbox_safe: true },
    { id: "vidsrc_su", name: "Server 2", url: `https://vidsrc.su/embed/${mPrefix}/${item.id}${tvSuffix}${dsParam}`, quality: "1080p", is_direct: false, sandbox_safe: true },
    { id: "autoembed", name: "Server 3", url: (mediaType === "movie" ? `https://autoembed.me/movie/tmdb/${item.id}` : `https://autoembed.me/tv/tmdb/${item.id}-${s}-1`) + autoembedParam, quality: "1080p", is_direct: false, sandbox_safe: true },
    { id: "vidsrc_pm", name: "Server 4", url: (mediaType === "movie" ? `https://vidprime.top/movie/${item.id}` : `https://vidprime.top/tv/${item.id}/${s}/1`) + dsParam, quality: "1080p", is_direct: false, sandbox_safe: true },
    { id: "vidfast", name: "Server 5", url: mediaType === "movie" ? `https://vidfast.vc/movie/${item.id}` : `https://vidfast.vc/tv/${item.id}/${s}/1`, quality: "1080p", is_direct: false, sandbox_safe: true },
    { id: "two_embed", name: "Server 6", url: mediaType === "movie" ? `https://www.2embed.cc/embed/${item.id}` : `https://www.2embed.cc/embedtv/${item.id}?s=${s}&e=1`, quality: "1080p", is_direct: false, sandbox_safe: false }
  ];

  const seasons = mediaType === "tv"
    ? (KNOWN_SEASONS[numId] || [{ season: 1, episodes: 12, name: "Season 1" }])
    : [];
  const activeSeason = seasons.find((sec) => sec.season === Number(s)) || seasons[0];
  const epCount = activeSeason?.episodes || 12;
  const episodesInfo = mediaType === "tv"
    ? Array.from({ length: epCount }, (_, i) => ({
        episode_number: i + 1,
        name: `Episode ${i + 1}`,
        still: item.backdrop || item.poster || "",
        overview: `Episode ${i + 1} of Season ${s}`
      }))
    : [];

  const recs = await getFallbackRecommendations(item.id, item.clean_title || item.title, 12);
  const localHistory = readLocalList(buildLocalHistoryKey(userId));
  const matchHist = localHistory.find((h) => String(h.tmdb_id || h.id) === String(item.id));

  return {
    item,
    media_type: mediaType,
    season: Number(s) || 1,
    episode: 1,
    seasons,
    active_season_info: null,
    episodes_info: episodesInfo,
    current_thumbnail: item.backdrop || item.poster || "",
    genres: item.genres || ["Feature"],
    available_languages: item.languages || ["English", "Hindi"],
    available_subtitles: item.subtitles || DEFAULT_SUBTITLES,
    selected_language: lang || item.language || "English",
    selected_subtitle: sub || "English",
    cast: [],
    direct_stream: null,
    resume_seconds: matchHist?.progress_seconds || 0,
    duration_seconds: matchHist?.duration_seconds || 0,
    streaming_servers: streamingServers,
    trailer: null,
    watch_providers: ["Netflix", "Prime Video"],
    recommendations: recs
  };
}
