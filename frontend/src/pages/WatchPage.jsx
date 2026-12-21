import React, { useState, useEffect, useRef } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { fetchMovieDetail, addToWatchlist, addToHistory, updatePlaybackProgress, saveRecentInteraction } from "../services/api";
import MovieCard from "../components/MovieCard";
import TrailerPlayer from "../components/TrailerPlayer";
import VideoPlayer from "../components/VideoPlayer";
import { Play, Bookmark, Star, Tv, ArrowLeft, ChevronLeft, ChevronRight, Check, Zap, Globe, Subtitles, Download, Shield, SlidersHorizontal, ChevronDown, ExternalLink, Moon, Sun, Sparkles, Share2 } from "lucide-react";

const ALLOWED_EMBED_HOSTS = new Set([
  "player.vidzee.wtf",
  "vidlink.pro",
  "autoembed.co",
  "autoembed.me",
  "vidsrc.su",
  "vidsrc.pm",
  "vidprime.top",
  "vidrock.net",
  "vidfast.pro",
  "vidfast.vc",
  "www.2embed.cc",
  "2embed.cc",
  "vidjoy.pro",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com"
]);

const QUALITY_OPTIONS = [
  { value: "Auto", label: "Auto (Best)" },
  { value: "144p", label: "144p (Low)" },
  { value: "240p", label: "240p" },
  { value: "360p", label: "360p (Data Saver)" },
  { value: "480p", label: "480p (SD)" },
  { value: "720p", label: "720p (HD)" },
  { value: "1080p", label: "1080p (Full HD)" },
  { value: "4K", label: "4K (Ultra HD)" }
];

function isTrustedEmbedUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && ALLOWED_EMBED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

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

function toIso(name) {
  if (!name) return "";
  const clean = String(name).trim().toLowerCase();
  if (["all", "off", "none", "original"].includes(clean)) return "";
  return LANG_ISO[clean] || (clean.length === 2 ? clean : "");
}

function buildProviderEmbedUrl(serverId, tmdbId, mediaType = "movie", season = 1, episode = 1, lang = "", sub = "", fallbackUrl = "") {
  const isTv = mediaType === "tv" || mediaType === "series";
  const prefix = isTv ? "tv" : "movie";
  const tvSuffix = isTv ? `/${season}/${episode}` : "";
  const isSubOff = String(sub || "").trim().toLowerCase() === "off";
  const subIso = isSubOff ? "" : toIso(sub || lang);
  const audioIso = toIso(lang);

  if (serverId === "vidlink") {
    const params = new URLSearchParams({
      primaryColor: "38bdf8",
      secondaryColor: "1e293b",
      autoplay: "true"
    });
    if (subIso) params.set("sub", subIso);
    return `https://vidlink.pro/${prefix}/${tmdbId}${tvSuffix}?${params.toString()}`;
  }
  if (serverId === "vidsrc_pm") {
    const params = new URLSearchParams({
      autoplay: "1",
      theme: "38bdf8"
    });
    if (subIso) params.set("ds_lang", subIso);
    return `https://vidprime.top/${prefix}/${tmdbId}${tvSuffix}?${params.toString()}`;
  }
  if (serverId === "vidrock") {
    return `https://vidrock.net/${prefix}/${tmdbId}${tvSuffix}`;
  }
  if (serverId === "vidsrc_su") {
    const dsParam = subIso ? `?ds_lang=${subIso}` : "";
    return `https://vidsrc.su/embed/${prefix}/${tmdbId}${tvSuffix}${dsParam}`;
  }
  if (serverId === "autoembed") {
    const langQuery = audioIso ? `?lang=${audioIso}` : "";
    return isTv
      ? `https://autoembed.me/tv/tmdb/${tmdbId}-${season}-${episode}${langQuery}`
      : `https://autoembed.me/movie/tmdb/${tmdbId}${langQuery}`;
  }
  if (serverId === "vidfast") {
    return `https://vidfast.vc/${prefix}/${tmdbId}${tvSuffix}`;
  }
  if (serverId === "vidjoy") {
    return `https://vidjoy.pro/embed/${prefix}/${tmdbId}${tvSuffix}`;
  }
  if (serverId === "two_embed") {
    return isTv
      ? `https://www.2embed.cc/embedtv/${tmdbId}?s=${season}&e=${episode}`
      : `https://www.2embed.cc/embed/${tmdbId}`;
  }
  if (serverId === "vidzee") {
    return `https://player.vidzee.wtf/embed/${prefix}/${tmdbId}${tvSuffix}`;
  }
  return fallbackUrl;
}

function buildInstantServers(tmdbId, mediaType = "movie", season = 1, episode = 1, lang = "", sub = "") {
  return [
    { id: "vidlink", name: "Server 1", url: buildProviderEmbedUrl("vidlink", tmdbId, mediaType, season, episode, lang, sub), sandbox_safe: true },
    { id: "vidsrc_pm", name: "Server 2", url: buildProviderEmbedUrl("vidsrc_pm", tmdbId, mediaType, season, episode, lang, sub), sandbox_safe: true },
    { id: "vidrock", name: "Server 3", url: buildProviderEmbedUrl("vidrock", tmdbId, mediaType, season, episode, lang, sub), sandbox_safe: true },
    { id: "vidsrc_su", name: "Server 4", url: buildProviderEmbedUrl("vidsrc_su", tmdbId, mediaType, season, episode, lang, sub), sandbox_safe: true },
    { id: "two_embed", name: "Server 5", url: buildProviderEmbedUrl("two_embed", tmdbId, mediaType, season, episode, lang, sub), sandbox_safe: false }
  ];
}

function buildEpisodeEmbedUrl(server, tmdbId, mediaType, season, episode, lang = "", sub = "") {
  if (!server || !server.url) return "";
  if (server.is_direct) return server.url;
  return buildProviderEmbedUrl(server.id, tmdbId, mediaType, season, episode, lang, sub, server.url);
}

export default function WatchPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const mediaTypeParam = searchParams.get("type");
  const langParam = searchParams.get("lang") || "";
  const subParam = searchParams.get("sub") || "";

  const initialSeason = Math.max(1, parseInt(searchParams.get("s") || "1", 10) || 1);
  const initialEpisode = Math.max(1, parseInt(searchParams.get("e") || "1", 10) || 1);
  const [season, setSeason] = useState(initialSeason);
  const [episode, setEpisode] = useState(initialEpisode);
  const [selectedLang, setSelectedLang] = useState(langParam);
  const [selectedSub, setSelectedSub] = useState(subParam || langParam || "English");
  const [selectedQuality, setSelectedQuality] = useState(() => {
    try {
      return localStorage.getItem("cineverse_preferred_quality") || "Auto";
    } catch (_) {
      return "Auto";
    }
  });

  const handleQualityPrefChange = (nextQ) => {
    setSelectedQuality(nextQ);
    try {
      localStorage.setItem("cineverse_preferred_quality", nextQ);
    } catch (_) {}
  };
  
  const getInitialServer = () => {
    try {
      const saved = localStorage.getItem("cineverse_preferred_server_v3");
      if (saved !== null) {
        const idx = parseInt(saved, 10);
        if (!isNaN(idx) && idx >= 0 && idx < 9) return idx;
      }
    } catch (_) {}
    return 0;
  };

  const [activeServer, setActiveServer] = useState(getInitialServer);
  const [strictSandbox, setStrictSandbox] = useState(false);
  const [lightsOff, setLightsOff] = useState(false);
  const [showMoreServers, setShowMoreServers] = useState(false);
  const [showPlayerOptions, setShowPlayerOptions] = useState(false);
  const [iframeLoading, setIframeLoading] = useState(true);
  const [showSlowWarning, setShowSlowWarning] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const lastActiveSubRef = useRef(subParam || langParam || "English");
  const toastTimerRef = useRef(null);
  const [playerMode, setPlayerMode] = useState("servers"); // Default to 10 Servers
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [slowWakeNotice, setSlowWakeNotice] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [added, setAdded] = useState(false);
  const shouldAutoWatch = searchParams.get("watch") === "1" || searchParams.get("play") === "true";
  const [isWatchMode, setIsWatchMode] = useState(shouldAutoWatch);
  const [isPlaying, setIsPlaying] = useState(shouldAutoWatch);

  const playerRef = useRef(null);
  const similarRef = useRef(null);

  const loadedIdRef = useRef(null);
  const slowTimerRef = useRef(null);
  const shortcutHandlerRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (shortcutHandlerRef.current) shortcutHandlerRef.current(e);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(""), 2400);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setIframeLoading(true);
    setShowSlowWarning(false);
    // Reveal the iframe promptly within 850ms so players with slow ad/analytics subresources still render
    const revealTimer = setTimeout(() => {
      setIframeLoading(false);
    }, 850);
    slowTimerRef.current = setTimeout(() => {
      setShowSlowWarning(true);
    }, 3200);
    return () => {
      clearTimeout(revealTimer);
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    };
  }, [activeServer, season, episode, id, strictSandbox]);

  const handleServerSelect = (idx) => {
    setActiveServer(idx);
    setIsPlaying(true);
    setIframeLoading(true);
    showToast(`Switched to Server ${idx + 1}`);
    try {
      localStorage.setItem("cineverse_preferred_server_v3", idx.toString());
    } catch (_) {}
  };

  useEffect(() => {
    const watchFlag = searchParams.get("watch") === "1" || searchParams.get("play") === "true";
    setIsWatchMode(watchFlag);
    if (watchFlag) setIsPlaying(true);
    const l = searchParams.get("lang") || "";
    const s = searchParams.get("sub") || "";
    if (l) setSelectedLang(l);
    if (s) setSelectedSub(s);
  }, [searchParams]);

  // Record in watch history only when playback actually starts or is active (not on passive detail browsing)
  useEffect(() => {
    if (isPlaying && detail?.item) {
      saveRecentInteraction(detail.item, "played");
      addToHistory({
        id: detail.item.id,
        title: detail.item.title,
        poster: detail.item.poster,
        year: detail.item.year,
        rating: detail.item.rating,
        media_type: detail.media_type || detail.item.media_type || "movie",
        season: isTvSeries ? season : 1,
        episode: isTvSeries ? episode : 1,
        progress_seconds: detail.resume_seconds || 0,
        duration_seconds: detail.duration_seconds || 0
      }).catch(() => {});
    }
  }, [isPlaying, detail?.item?.id, season, episode]);

  useEffect(() => {
    const isNewTitle = String(loadedIdRef.current) !== String(id);
    if (isNewTitle) {
      setLoading(true);
      setSeason(Math.max(1, parseInt(searchParams.get("s") || "1", 10) || 1));
      setEpisode(Math.max(1, parseInt(searchParams.get("e") || "1", 10) || 1));
    }
    setSlowWakeNotice(false);
    const wakeTimer = setTimeout(() => setSlowWakeNotice(true), 4000);
    let cancelled = false;
    fetchMovieDetail(id, mediaTypeParam, season, 1, selectedLang, selectedSub)
      .then((data) => {
        if (cancelled) return;
        loadedIdRef.current = id;
        setDetail(data);
        if (data?.item) {
          saveRecentInteraction(data.item, isPlaying ? "played" : "viewed");
        }
        if (isNewTitle) {
          setPlayerMode("servers");
          if (!langParam && data?.selected_language) {
            setSelectedLang(data.selected_language);
          }
        }
        const srvList = data?.streaming_servers || [];
        const maxServers = srvList.length;
        if (maxServers > 0) {
          setActiveServer((prev) => {
            const safeIdx = prev >= maxServers ? 0 : prev;
            // Avoid auto-starting on vidzee if it sends X-Frame-Options: SAMEORIGIN
            if (srvList[safeIdx]?.id === "vidzee") {
              const altIdx = srvList.findIndex((s) => s.id !== "vidzee");
              return altIdx >= 0 ? altIdx : 0;
            }
            return safeIdx;
          });
        }
      })
      .finally(() => {
        clearTimeout(wakeTimer);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(wakeTimer);
    };
  }, [id, mediaTypeParam, season, selectedLang, selectedSub, reloadNonce]);

  const handleWatchFreeClick = () => {
    setIsWatchMode(true);
    setIsPlaying(true);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("watch", "1");
      return p;
    });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleBackToDetails = () => {
    setIsWatchMode(false);
    setIsPlaying(false);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.delete("watch");
      return p;
    });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleWatchlist = async () => {
    if (!detail || !detail.item) return;
    try {
      await addToWatchlist({
        id: detail.item.id,
        title: detail.item.title,
        poster: detail.item.poster,
        year: detail.item.year,
        rating: detail.item.rating,
        media_type: effectiveMediaType
      });
      setAdded(true);
      setTimeout(() => setAdded(false), 2500);
    } catch (err) {
      console.error(err);
    }
  };

  const scrollSimilar = (direction) => {
    if (similarRef.current) {
      const scrollAmount = 500;
      similarRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth"
      });
    }
  };

  if (loading && !isWatchMode) {
    return (
      <div className="container" style={{ textAlign: "center", padding: "110px 20px" }}>
        <div className="infinite-scroll-spinner" style={{ margin: "0 auto 16px" }} />
        <h2 style={{ color: "#e2e8f0", marginBottom: "8px" }}>Loading stream & details...</h2>
        <p style={{ color: "#94a3b8", fontSize: "14px" }}>
          {slowWakeNotice
            ? "Waking up cloud server (free-tier cold start takes ~20s once). Hang tight..."
            : "Preparing HD servers and episode list..."}
        </p>
      </div>
    );
  }

  if (!loading && (!detail || !detail.item) && !isWatchMode) {
    return (
      <div className="container" style={{ textAlign: "center", padding: "100px 20px" }}>
        <h2 style={{ color: "#f8fafc", marginBottom: "10px" }}>Server took too long to respond</h2>
        <p style={{ color: "#94a3b8", marginBottom: "20px", fontSize: "14px" }}>
          The cloud backend was waking up or TMDB timed out. Tap Retry to load immediately.
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="btn-primary">
            🔄 Retry Now
          </button>
          <Link to="/" className="btn-secondary">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const instantMediaType = mediaTypeParam === "tv" || mediaTypeParam === "series" ? "tv" : "movie";
  const fallbackItem = {
    id,
    title: "Now Streaming",
    media_type: instantMediaType,
    rating: 8.0,
    year: "2024",
    poster: "",
    overview: ""
  };

  const {
    item = fallbackItem,
    streaming_servers = buildInstantServers(id, instantMediaType, season, episode, selectedLang, selectedSub),
    direct_stream = null,
    trailer = null,
    cast = [],
    genres = [],
    available_languages = ["English", "Hindi", "Indonesian"],
    available_subtitles = ["English", "Hindi", "Indonesian", "Spanish", "Korean", "Japanese", "Arabic", "French"],
    recommendations = [],
    seasons = [],
    media_type,
    episodes_info = [],
    current_thumbnail = null,
    resume_seconds = 0
  } = detail || {};

  const activeLanguage = selectedLang || item?.language || available_languages[0] || "English";

  const handleLanguageChange = (langName) => {
    setSelectedLang(langName);
    setIframeLoading(true);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("lang", langName);
      return p;
    });
  };

  const handleSubtitleChange = (subName) => {
    if (subName && subName !== "Off") {
      lastActiveSubRef.current = subName;
    }
    setSelectedSub(subName);
    setIframeLoading(true);
    showToast(subName === "Off" ? "Captions turned OFF" : `Captions set to ${subName}`);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("sub", subName);
      return p;
    });
  };

  const handleToggleCaptions = () => {
    if (selectedSub === "Off") {
      handleSubtitleChange(lastActiveSubRef.current || "English");
    } else {
      handleSubtitleChange("Off");
    }
  };

  const handleShareDirectLink = async () => {
    try {
      const origin = window.location.origin;
      const params = new URLSearchParams();
      params.set("type", effectiveMediaType);
      params.set("watch", "1");
      if (isTvSeries) {
        params.set("s", String(season));
        params.set("e", String(episode));
      }
      if (activeLanguage && activeLanguage !== "English") params.set("lang", activeLanguage);
      if (selectedSub) params.set("sub", selectedSub);
      const shareUrl = `${origin}/watch/${id}?${params.toString()}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      showToast("Direct watch link copied!");
    } catch (_) {
      showToast("Copy URL from browser address bar");
    }
  };
  // Grounded media type and TV series status
  const effectiveMediaType = media_type || item?.media_type || mediaTypeParam || "movie";
  const isTvSeries = effectiveMediaType === "tv" || (seasons && seasons.length > 0);
  const effectiveSeasons = (seasons && seasons.length > 0) ? seasons : (isTvSeries ? [{ season: 1, episodes: 8, name: "Season 1" }] : []);

  const ratingVal = parseFloat(item?.rating || 7.5);
  const activeSrvObj = streaming_servers[activeServer] || streaming_servers[0];
  const realTmdbId = item?.tmdb_id || item?.id || id;
  const currentEmbedUrl = buildEpisodeEmbedUrl(activeSrvObj, realTmdbId, effectiveMediaType, season, episode, activeLanguage, selectedSub);
  const safeEmbedUrl = isTrustedEmbedUrl(currentEmbedUrl) ? currentEmbedUrl : "";
  const directStreamUrl = direct_stream?.playback_url || null;
  const hdServerIdx = streaming_servers.findIndex((s) => s.id === "vidrock");

  // Grounded Season & Episode mapping with authentic season posters and episode stills
  const activeSeasonObj = (effectiveSeasons && effectiveSeasons.length > 0) ? (effectiveSeasons.find((s) => s.season === season) || effectiveSeasons[0]) : null;
  const currentPoster = activeSeasonObj?.poster || item?.season_poster || item?.poster;
  const currentEpInfo = episodes_info.find((ep) => ep.episode_number === episode);
  const activeThumbnail = currentEpInfo?.still || current_thumbnail || currentPoster;
  const totalEpisodesInSeason = activeSeasonObj?.episodes || 8;

  const handleNextServer = () => {
    if (playerMode === "videojs") {
      setPlayerMode("servers");
      handleServerSelect(0);
    } else {
      const total = streaming_servers.length || 10;
      const nextIdx = (activeServer + 1) % total;
      handleServerSelect(nextIdx);
    }
  };

  // Cinema Keyboard Shortcuts when Watch Mode is open (S=Switch Server, C=Captions, L=Lights Off, N=Next Ep)
  shortcutHandlerRef.current = (e) => {
    if (!isWatchMode) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = String(e.key || "").toLowerCase();
    if (key === "l") {
      setLightsOff((prev) => {
        const next = !prev;
        showToast(next ? "Cinema Lights Off" : "Cinema Lights On");
        return next;
      });
    } else if (key === "c") {
      handleToggleCaptions();
    } else if (key === "s") {
      handleNextServer();
    } else if (key === "n" && isTvSeries && episode < totalEpisodesInSeason) {
      setEpisode((ep) => ep + 1);
      setIsPlaying(true);
      showToast(`Playing Episode ${episode + 1}`);
    }
  };

  const primaryServerTabs = [
    { label: "Server 1", idx: 0 },
    { label: "Server 2", idx: 1 < streaming_servers.length ? 1 : 0 },
    { label: "HD Quality Server", idx: 2 < streaming_servers.length ? 2 : 0 },
    { label: "Server 3", idx: 3 < streaming_servers.length ? 3 : 0 }
  ].filter((t, i, arr) => t.idx < streaming_servers.length && arr.findIndex((x) => x.idx === t.idx) === i);

  const primaryIdxSet = new Set(primaryServerTabs.map((t) => t.idx));
  const backupServers = streaming_servers
    .map((srv, idx) => ({ srv, idx }))
    .filter(({ srv, idx }) => !primaryIdxSet.has(idx) && srv.id !== "vidzee");

  return (
    <div className="container" style={{ paddingTop: "24px", paddingBottom: "80px" }}>
      {isWatchMode ? (
        /* =========================================================================
           DEDICATED CINEMA PLAYER SCREEN (Clean NetMirror Layout)
           ========================================================================= */
        <div style={{ position: "relative" }}>
          {lightsOff && (
            <div
              onClick={() => setLightsOff(false)}
              title="Click anywhere to turn lights back on"
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(2, 6, 16, 0.92)",
                zIndex: 35,
                cursor: "pointer"
              }}
            />
          )}
          {/* 1. Breadcrumbs & Back to Details Action */}
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: "14px",
            color: "#64748b",
            marginBottom: "16px",
            flexWrap: "wrap",
            gap: "10px"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Link to="/" style={{ color: "#38bdf8", textDecoration: "none" }}>Home</Link>
              <span>&gt;</span>
              <span style={{ color: "#94a3b8" }}>{item.title}</span>
              {isTvSeries && (
                <>
                  <span>&gt;</span>
                  <span style={{ color: "#38bdf8", fontWeight: "600" }}>Season {season}</span>
                </>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleShareDirectLink}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "rgba(56, 189, 248, 0.14)",
                  border: "1px solid rgba(56, 189, 248, 0.35)",
                  color: "#38bdf8",
                  fontSize: "13px",
                  fontWeight: "700",
                  padding: "6px 12px",
                  borderRadius: "6px",
                  cursor: "pointer"
                }}
                title="Copy direct watch link to share"
              >
                <Share2 size={14} /> Share Link
              </button>

              <button
                onClick={handleBackToDetails}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(255, 255, 255, 0.18)",
                  color: "#e2e8f0",
                  fontSize: "13px",
                  fontWeight: "700",
                  padding: "6px 14px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255, 255, 255, 0.15)"}
                onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)"}
              >
                <ArrowLeft size={16} /> Back to Details
              </button>
            </div>
          </div>

          {/* 2. Clean NetMirror Server Bar + Compact Preferences Toggle */}
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            flexWrap: "wrap",
            marginBottom: showPlayerOptions || showMoreServers ? "8px" : "14px"
          }}>
            {/* Primary 4 Clean NetMirror-Style Server Pills */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {primaryServerTabs.map((tab) => {
                const isAct = activeServer === tab.idx;
                return (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => {
                      handleServerSelect(tab.idx);
                      setShowMoreServers(false);
                    }}
                    style={{
                      padding: "7px 14px",
                      fontSize: "13px",
                      fontWeight: "700",
                      borderRadius: "7px",
                      cursor: "pointer",
                      background: isAct ? "#575b63" : "#40444b",
                      color: isAct ? "#f59e0b" : "#f8fafc",
                      border: isAct ? "1px solid rgba(245, 158, 11, 0.45)" : "1px solid rgba(255,255,255,0.08)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      transition: "all 0.15s ease"
                    }}
                  >
                    {isAct && (
                      <span className="nm-signal-bars" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                      </span>
                    )}
                    <span>{tab.label}</span>
                  </button>
                );
              })}

              {backupServers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMoreServers((p) => !p);
                    setShowPlayerOptions(false);
                  }}
                  style={{
                    padding: "7px 11px",
                    fontSize: "12px",
                    fontWeight: "700",
                    borderRadius: "7px",
                    cursor: "pointer",
                    background: !primaryIdxSet.has(activeServer) ? "#0284c7" : "rgba(255,255,255,0.07)",
                    color: "#e2e8f0",
                    border: "1px solid rgba(255,255,255,0.1)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                  title="Backup servers"
                >
                  <span>{!primaryIdxSet.has(activeServer) ? `Backup ${activeServer + 1}` : "More"}</span>
                  <ChevronDown size={13} />
                </button>
              )}
            </div>

            {/* Compact Single Settings Pill (Quality • Audio • CC) */}
            <button
              type="button"
              onClick={() => {
                setShowPlayerOptions((p) => !p);
                setShowMoreServers(false);
              }}
              style={{
                padding: "7px 12px",
                fontSize: "12px",
                fontWeight: "700",
                borderRadius: "7px",
                cursor: "pointer",
                background: showPlayerOptions ? "rgba(56, 189, 248, 0.18)" : "rgba(255, 255, 255, 0.06)",
                color: showPlayerOptions ? "#38bdf8" : "#cbd5e1",
                border: showPlayerOptions ? "1px solid rgba(56, 189, 248, 0.45)" : "1px solid rgba(255,255,255,0.1)",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px"
              }}
              title="Audio language, Video quality (144p-4K), Subtitles & Options"
            >
              <SlidersHorizontal size={13} color="#38bdf8" />
              <span>
                {activeLanguage}
                {streaming_servers[activeServer]?.is_direct ? ` • ${selectedQuality}` : ""}
                {` • CC: ${selectedSub}`}
              </span>
              <ChevronDown size={13} />
            </button>
          </div>

          {/* Optional Expandable Backup Servers Strip */}
          {showMoreServers && (
            <div style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "12px",
              padding: "8px 12px",
              borderRadius: "8px",
              background: "rgba(15, 23, 42, 0.9)",
              border: "1px solid rgba(255,255,255,0.1)"
            }}>
              <span style={{ fontSize: "11.5px", fontWeight: "700", color: "#94a3b8", marginRight: "4px" }}>
                Backup Mirrors:
              </span>
              {backupServers.map(({ srv, idx }) => (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => handleServerSelect(idx)}
                  style={{
                    padding: "5px 12px",
                    fontSize: "12px",
                    fontWeight: "700",
                    borderRadius: "6px",
                    cursor: "pointer",
                    background: activeServer === idx ? "#f59e0b" : "#1e293b",
                    color: activeServer === idx ? "#0f172a" : "#e2e8f0",
                    border: "1px solid rgba(255,255,255,0.12)"
                  }}
                >
                  Backup {idx + 1}
                </button>
              ))}
              {safeEmbedUrl && (
                <a
                  href={safeEmbedUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  style={{
                    marginLeft: "auto",
                    color: "#38bdf8",
                    fontSize: "12px",
                    fontWeight: "600",
                    textDecoration: "none",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                >
                  <ExternalLink size={12} /> Open in Tab
                </a>
              )}
            </div>
          )}

          {/* Optional Expandable Audio, Quality (144p-4K) & Subtitles Drawer */}
          {showPlayerOptions && (
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              flexWrap: "wrap",
              marginBottom: "12px",
              background: "rgba(15, 23, 42, 0.92)",
              padding: "10px 14px",
              borderRadius: "8px",
              border: "1px solid rgba(56, 189, 248, 0.22)"
            }}>
              {/* Audio Preference Selector */}
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "12px", fontWeight: "700", color: "#38bdf8", marginRight: "4px" }}>
                  <Globe size={14} /> Audio:
                </span>
                {available_languages.map((langName) => (
                  <button
                    key={langName}
                    type="button"
                    onClick={() => handleLanguageChange(langName)}
                    style={{
                      padding: "4px 10px",
                      fontSize: "12px",
                      fontWeight: "700",
                      borderRadius: "14px",
                      cursor: "pointer",
                      background: activeLanguage.toLowerCase() === langName.toLowerCase() ? "#e11d48" : "rgba(255,255,255,0.06)",
                      color: "#ffffff",
                      border: activeLanguage.toLowerCase() === langName.toLowerCase() ? "1px solid #fb7185" : "1px solid rgba(255,255,255,0.12)"
                    }}
                  >
                    {langName}
                  </button>
                ))}
              </div>

              {/* Quality (Direct HLS only), External Quality Tip, Subtitles, Sandbox & SRT */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                {(streaming_servers[activeServer]?.is_direct && directStreamUrl) ? (
                  <select
                    aria-label="Preferred video quality"
                    value={selectedQuality}
                    onChange={(e) => handleQualityPrefChange(e.target.value)}
                    style={{
                      background: "#0f172a",
                      color: "#facc15",
                      border: "1px solid rgba(250, 204, 21, 0.35)",
                      borderRadius: "6px",
                      padding: "4px 8px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer"
                    }}
                  >
                    {QUALITY_OPTIONS.map((qOpt) => (
                      <option key={qOpt.value} value={qOpt.value}>
                        {qOpt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span style={{ fontSize: "11.5px", color: "#facc15", fontWeight: "600" }}>
                    Blur? Try <strong>HD Quality Server</strong> &rarr; ⚙️ Quality inside player
                  </span>
                )}

                <select
                  aria-label="Subtitle preference"
                  value={selectedSub}
                  onChange={(e) => handleSubtitleChange(e.target.value)}
                  style={{
                    background: "#0f172a",
                    color: "#f8fafc",
                    border: "1px solid rgba(255,255,255,0.2)",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    fontSize: "12px",
                    fontWeight: "600",
                    cursor: "pointer"
                  }}
                >
                  <option value="Off">CC: Off</option>
                  {available_subtitles.map((subName) => (
                    <option key={subName} value={subName}>
                      CC: {subName}
                    </option>
                  ))}
                </select>

                <a
                  href={`https://www.opensubtitles.org/en/search2/sublanguageid-all/moviename-${encodeURIComponent(item.title)}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "11.5px",
                    fontWeight: "700",
                    color: "#cbd5e1",
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    padding: "4px 9px",
                    borderRadius: "6px",
                    textDecoration: "none"
                  }}
                  title="Search external .SRT / .VTT subtitles"
                >
                  <Download size={12} /> SRT
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setStrictSandbox((prev) => !prev);
                    setIframeLoading(true);
                  }}
                  style={{
                    padding: "4px 9px",
                    fontSize: "11.5px",
                    fontWeight: "700",
                    borderRadius: "6px",
                    cursor: "pointer",
                    background: strictSandbox ? "rgba(0, 230, 118, 0.14)" : "rgba(255,255,255,0.06)",
                    color: strictSandbox ? "#00e676" : "#94a3b8",
                    border: strictSandbox ? "1px solid rgba(0, 230, 118, 0.45)" : "1px solid rgba(255,255,255,0.12)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                >
                  <Shield size={12} /> Sandbox: {strictSandbox ? "ON" : "OFF"}
                </button>
              </div>
            </div>
          )}


          {/* 3. Side-by-Side Video & Episode Layout (NetMirror Screenshot Exact Match) */}
          <div className="cinema-player-layout" style={{ position: "relative", zIndex: lightsOff ? 40 : "auto" }}>
            {/* Left Main Video Area with Authentic Season & Episode Thumbnails */}
            <div className="cinema-video-box">
              {!isPlaying ? (
                <div
                  onClick={() => setIsPlaying(true)}
                  style={{
                    width: "100%",
                    height: "100%",
                    backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.45), rgba(0, 0, 0, 0.75)), url(${activeThumbnail})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    userSelect: "none"
                  }}
                  title="Click to start video"
                >
                  {/* Cineverse Spinning Cosmic Logo on Hover (Requested by User) */}
                  <div className="cineverse-hover-hub" title="Watch on Cineverse">
                    <div className="cineverse-orbit-ring" />
                    <div className="cineverse-orbit-ring-glow" />
                    <img
                      src="/cineverse-card.png"
                      alt="Cineverse"
                      className="cineverse-center-logo"
                    />
                    <div className="cineverse-play-badge">
                      <Play size={16} fill="#ffffff" color="#ffffff" style={{ marginLeft: "2px" }} />
                    </div>
                  </div>

                  {/* Title overlay matching user screenshot */}
                  <div style={{
                    fontSize: "15px",
                    fontWeight: "700",
                    color: "#ffffff",
                    textShadow: "0 2px 10px rgba(0,0,0,0.9)",
                    background: "rgba(0, 0, 0, 0.72)",
                    padding: "6px 20px",
                    borderRadius: "20px",
                    border: "1px solid rgba(255, 255, 255, 0.18)",
                    backdropFilter: "blur(6px)"
                  }}>
                    {item.title} ({item.year || "2024"}) {isTvSeries ? `(S${season < 10 ? '0' + season : season}E${episode < 10 ? '0' + episode : episode})` : ""}
                  </div>

                  {/* Indicator with glowing Cineverse accent */}
                  <div style={{
                    fontSize: "12px",
                    color: "#38bdf8",
                    marginTop: "10px",
                    fontWeight: "700",
                    textShadow: "0 1px 6px rgba(0,0,0,0.9)",
                    letterSpacing: "0.3px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px"
                  }}>
                    <span>✨</span> Click to Stream on Cineverse • Server {activeServer + 1}
                  </div>
                </div>
              ) : (streaming_servers[activeServer]?.is_direct && directStreamUrl) ? (
                /* Adaptive HLS & CDN Cinema Player */
                <VideoPlayer
                  key={`vjs-${streaming_servers[activeServer]?.url}-${season}-${episode}`}
                  src={streaming_servers[activeServer]?.url || directStreamUrl}
                  poster={activeThumbnail}
                  title={item.title}
                  initialTime={resume_seconds}
                  preferredQuality={selectedQuality}
                  onQualityChange={handleQualityPrefChange}
                  onProgress={(curr, dur) => updatePlaybackProgress(item.id, curr, dur, season, episode)}
                  onSwitchServer={handleNextServer}
                  subtitles={direct_stream?.subtitles}
                />
              ) : (
                /* Cinema Multi-Server Embed Iframe (Instant t=0ms Parallel Load) */
                <div style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
                  {iframeLoading && (
                    <div
                      style={{
                        position: "absolute",
                        top: "12px",
                        left: "12px",
                        zIndex: 11,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "6px 12px",
                        borderRadius: "20px",
                        background: "rgba(4, 18, 38, 0.85)",
                        border: "1px solid rgba(56, 189, 248, 0.35)",
                        color: "#e2e8f0",
                        fontSize: "12px",
                        fontWeight: "700",
                        pointerEvents: "none"
                      }}
                    >
                      <div className="fast-loader-spinner" style={{ width: "14px", height: "14px", borderWidth: "2px" }} />
                      <span>Loading Server {activeServer + 1}...</span>
                    </div>
                  )}
                  {!iframeLoading && showSlowWarning && (
                    <button
                      type="button"
                      onClick={handleNextServer}
                      className="auto-failover-pill"
                      style={{
                        position: "absolute",
                        top: "12px",
                        right: "12px",
                        zIndex: 12,
                        margin: 0
                      }}
                    >
                      ⚡ Slow? Switch to Server {((activeServer + 1) % (streaming_servers.length || 9)) + 1}
                    </button>
                  )}
                  {safeEmbedUrl ? (
                    <iframe
                      key={`${safeEmbedUrl}-${activeServer}-${season}-${episode}-${strictSandbox}`}
                      src={safeEmbedUrl}
                      title={item.title}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", display: "block" }}
                      sandbox={strictSandbox ? "allow-scripts allow-same-origin allow-forms allow-presentation" : undefined}
                      referrerPolicy="strict-origin-when-cross-origin"
                      loading="eager"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                      allowFullScreen
                      onLoad={() => {
                        if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
                        setIframeLoading(false);
                        setShowSlowWarning(false);
                      }}
                    />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: "10px", padding: "24px", textAlign: "center", color: "#cbd5e1", background: "#050d1d" }}>
                      <Shield size={32} color="#38bdf8" />
                      <div style={{ fontSize: "15px", fontWeight: "700" }}>Playback source unavailable or blocked by origin validation.</div>
                      <button type="button" onClick={handleNextServer} className="btn-primary" style={{ padding: "8px 18px", fontSize: "13px" }}>
                        Switch Server
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Side Seasons & Episodes Panel (Shown for TV Series with authentic seasons) */}
            {isTvSeries && effectiveSeasons && effectiveSeasons.length > 0 && (
              <div className="cinema-episodes-panel">
                {/* Season Buttons */}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {effectiveSeasons.map((s) => (
                    <button
                      key={s.season}
                      onClick={() => { setSeason(s.season); setEpisode(1); setIsPlaying(true); }}
                      style={{
                        padding: "6px 14px",
                        fontSize: "13px",
                        fontWeight: "800",
                        borderRadius: "6px",
                        cursor: "pointer",
                        background: season === s.season ? "#eab308" : "#1e293b",
                        color: season === s.season ? "#0f172a" : "#cbd5e1",
                        border: season === s.season ? "1px solid #facc15" : "1px solid rgba(255,255,255,0.12)"
                      }}
                    >
                      SE{s.season}
                    </button>
                  ))}
                </div>

                {/* Episode Numbers Grid (5 buttons per row) */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, 1fr)",
                  gap: "6px"
                }}>
                  {Array.from({ length: totalEpisodesInSeason }, (_, i) => i + 1).map((ep) => (
                    <button
                      key={ep}
                      onClick={() => { setEpisode(ep); setIsPlaying(true); }}
                      style={{
                        padding: "8px 0",
                        textAlign: "center",
                        fontSize: "13px",
                        fontWeight: "700",
                        borderRadius: "4px",
                        cursor: "pointer",
                        background: episode === ep ? "#22c55e" : "#334155",
                        color: "#ffffff",
                        border: episode === ep ? "1px solid #4ade80" : "1px solid rgba(255,255,255,0.08)"
                      }}
                    >
                      {ep}
                    </button>
                  ))}
                </div>

                {/* Authentic Episode Still / Thumbnail Preview */}
                <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {activeThumbnail && (
                    <div style={{
                      position: "relative",
                      width: "100%",
                      height: "115px",
                      borderRadius: "6px",
                      overflow: "hidden",
                      border: "1px solid rgba(255,255,255,0.12)",
                      background: "#040d1a"
                    }}>
                      <img
                        key={activeThumbnail}
                        src={activeThumbnail}
                        alt={`S${season} E${episode}`}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={(e) => { e.target.src = currentPoster; }}
                      />
                      <div style={{
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        right: 0,
                        padding: "4px 8px",
                        background: "linear-gradient(transparent, rgba(0,0,0,0.85))",
                        fontSize: "11px",
                        fontWeight: "700",
                        color: "#ffffff",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }}>
                        {currentEpInfo?.name || `Episode ${episode}`}
                      </div>
                    </div>
                  )}

                  {/* Selected Indicator Box (Exact match with NetMirror) */}
                  <div style={{
                    padding: "8px 10px",
                    border: "1px solid #38bdf8",
                    borderRadius: "6px",
                    color: "#38bdf8",
                    fontSize: "12px",
                    fontWeight: "700",
                    textAlign: "center",
                    background: "rgba(56, 189, 248, 0.08)"
                  }}>
                    Season {season} Selected Episode: {episode}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Bottom Player Control Dock (Captions On/Off, Audio, Quality, Lights Off, Next Episode) */}
          <div
            style={{
              position: "relative",
              zIndex: lightsOff ? 40 : "auto",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              flexWrap: "wrap",
              padding: "10px 14px",
              borderRadius: "10px",
              background: "rgba(10, 20, 38, 0.94)",
              border: "1px solid rgba(56, 189, 248, 0.22)",
              marginBottom: "18px"
            }}
          >
            {/* Left Group: Captions On/Off + Subtitle & Audio Language */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleToggleCaptions}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 11px",
                  borderRadius: "7px",
                  fontSize: "12px",
                  fontWeight: "800",
                  cursor: "pointer",
                  background: selectedSub !== "Off" ? "rgba(56, 189, 248, 0.2)" : "rgba(255,255,255,0.06)",
                  color: selectedSub !== "Off" ? "#38bdf8" : "#94a3b8",
                  border: selectedSub !== "Off" ? "1px solid rgba(56, 189, 248, 0.45)" : "1px solid rgba(255,255,255,0.12)"
                }}
                title="Toggle Captions On / Off"
              >
                <Subtitles size={14} />
                <span>CC: {selectedSub !== "Off" ? "ON" : "OFF"}</span>
              </button>

              <select
                aria-label="Caption language"
                value={selectedSub}
                onChange={(e) => handleSubtitleChange(e.target.value)}
                style={{
                  background: "#0f172a",
                  color: "#f8fafc",
                  border: "1px solid rgba(255,255,255,0.18)",
                  borderRadius: "7px",
                  padding: "6px 10px",
                  fontSize: "12px",
                  fontWeight: "600",
                  cursor: "pointer"
                }}
              >
                <option value="Off">Captions: Off</option>
                {available_subtitles.map((subName) => (
                  <option key={subName} value={subName}>
                    CC: {subName}
                  </option>
                ))}
              </select>

              <select
                aria-label="Audio language"
                value={activeLanguage}
                onChange={(e) => handleLanguageChange(e.target.value)}
                style={{
                  background: "#0f172a",
                  color: "#f8fafc",
                  border: "1px solid rgba(255,255,255,0.18)",
                  borderRadius: "7px",
                  padding: "6px 10px",
                  fontSize: "12px",
                  fontWeight: "600",
                  cursor: "pointer"
                }}
              >
                {available_languages.map((langName) => (
                  <option key={langName} value={langName}>
                    Audio: {langName}
                  </option>
                ))}
              </select>
            </div>

            {/* Right Group: Quality (Direct HLS 144p-4K or HD Boost), Next Ep, Theater Mode, Ad-Shield */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {(streaming_servers[activeServer]?.is_direct && directStreamUrl) ? (
                <select
                  aria-label="Video quality"
                  value={selectedQuality}
                  onChange={(e) => handleQualityPrefChange(e.target.value)}
                  style={{
                    background: "#0f172a",
                    color: "#facc15",
                    border: "1px solid rgba(250, 204, 21, 0.4)",
                    borderRadius: "7px",
                    padding: "6px 10px",
                    fontSize: "12px",
                    fontWeight: "700",
                    cursor: "pointer"
                  }}
                >
                  {QUALITY_OPTIONS.map((qOpt) => (
                    <option key={qOpt.value} value={qOpt.value}>
                      Quality: {qOpt.label}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  {hdServerIdx >= 0 && activeServer !== hdServerIdx && (
                    <button
                      type="button"
                      onClick={() => handleServerSelect(hdServerIdx)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        padding: "6px 11px",
                        borderRadius: "7px",
                        fontSize: "12px",
                        fontWeight: "800",
                        cursor: "pointer",
                        background: "rgba(250, 204, 21, 0.16)",
                        color: "#facc15",
                        border: "1px solid rgba(250, 204, 21, 0.4)"
                      }}
                      title="Switch to VidRock 1080p HD Quality Server"
                    >
                      <Sparkles size={13} /> HD Quality Server
                    </button>
                  )}
                  <span style={{ fontSize: "11.5px", color: "#94a3b8", fontWeight: "600" }} title="Use the gear icon inside the player to pick 360p/720p/1080p">
                    Resolution: <strong style={{ color: "#cbd5e1" }}>⚙️ inside player</strong>
                  </span>
                </>
              )}

              {isTvSeries && episode < totalEpisodesInSeason && (
                <button
                  type="button"
                  onClick={() => {
                    setEpisode((ep) => ep + 1);
                    setIsPlaying(true);
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "6px 11px",
                    borderRadius: "7px",
                    fontSize: "12px",
                    fontWeight: "800",
                    cursor: "pointer",
                    background: "#0284c7",
                    color: "#ffffff",
                    border: "1px solid #38bdf8"
                  }}
                >
                  <span>Next Ep ({episode + 1})</span>
                  <ChevronRight size={14} />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setLightsOff((prev) => {
                    const next = !prev;
                    showToast(next ? "Cinema Lights Off" : "Cinema Lights On");
                    return next;
                  });
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "6px 11px",
                  borderRadius: "7px",
                  fontSize: "12px",
                  fontWeight: "700",
                  cursor: "pointer",
                  background: lightsOff ? "#f59e0b" : "rgba(255,255,255,0.06)",
                  color: lightsOff ? "#0f172a" : "#e2e8f0",
                  border: lightsOff ? "1px solid #fbbf24" : "1px solid rgba(255,255,255,0.12)"
                }}
                title="Dim page background for cinema focus (Shortcut: L)"
              >
                {lightsOff ? <Sun size={13} /> : <Moon size={13} />}
                <span>{lightsOff ? "Lights On" : "Lights Off"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStrictSandbox((prev) => {
                    const next = !prev;
                    showToast(next ? "Ad-Shield enabled" : "Ad-Shield turned off for mirror compatibility");
                    return next;
                  });
                  setIframeLoading(true);
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "6px 10px",
                  borderRadius: "7px",
                  fontSize: "12px",
                  fontWeight: "700",
                  cursor: "pointer",
                  background: strictSandbox ? "rgba(0, 230, 118, 0.14)" : "rgba(255,255,255,0.06)",
                  color: strictSandbox ? "#00e676" : "#94a3b8",
                  border: strictSandbox ? "1px solid rgba(0, 230, 118, 0.45)" : "1px solid rgba(255,255,255,0.12)"
                }}
                title="Block third-party ad pop-ups (turn OFF if a mirror asks to disable sandbox)"
              >
                <Shield size={13} />
                <span>Ad-Shield: {strictSandbox ? "ON" : "OFF"}</span>
              </button>
            </div>
          </div>

          {/* Keyboard shortcut hint strip */}
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "-10px", marginBottom: "14px", display: "flex", gap: "14px", flexWrap: "wrap" }}>
            <span>Shortcuts: <strong style={{ color: "#94a3b8" }}>L</strong> Lights</span>
            <span><strong style={{ color: "#94a3b8" }}>C</strong> Captions</span>
            <span><strong style={{ color: "#94a3b8" }}>S</strong> Switch Server</span>
            {isTvSeries && <span><strong style={{ color: "#94a3b8" }}>N</strong> Next Episode</span>}
          </div>

          {toastMessage && (
            <div
              role="status"
              style={{
                position: "fixed",
                bottom: "24px",
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 60,
                background: "rgba(6, 18, 38, 0.96)",
                color: "#f8fafc",
                border: "1px solid rgba(56, 189, 248, 0.45)",
                borderRadius: "999px",
                padding: "9px 18px",
                fontSize: "13px",
                fontWeight: "700",
                boxShadow: "0 10px 30px rgba(0,0,0,0.65)"
              }}
            >
              {toastMessage}
            </div>
          )}
        </div>
      ) : (
        /* =========================================================================
           MOVIE DETAILS SCREEN (NetMirror Exact Layout - Image 1)
           ========================================================================= */
        <div>
          {/* 1. Breadcrumbs */}
          <div style={{ fontSize: "14px", color: "#64748b", marginBottom: "24px", display: "flex", alignItems: "center", gap: "8px" }}>
            <Link to="/" style={{ color: "#38bdf8", textDecoration: "none" }}>Home</Link>
            <span>&gt;</span>
            <span style={{ color: "#94a3b8" }}>{item.title}</span>
            {isTvSeries && (
              <>
                <span>&gt;</span>
                <span style={{ color: "#38bdf8", fontWeight: "600" }}>Season {season}</span>
              </>
            )}
          </div>

          {/* 2. Hero Detail Header (NetMirror Exact Layout) */}
          <div style={{ display: "flex", gap: "32px", marginBottom: "36px", flexWrap: "wrap", alignItems: "flex-start" }}>
            {/* Left Poster (Dynamic: updates when season changes!) */}
            <div style={{ width: "200px", flexShrink: 0 }}>
              <img
                src={currentPoster}
                alt={item.title}
                style={{
                  width: "100%",
                  borderRadius: "14px",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.7)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  objectFit: "cover",
                  aspectRatio: "2 / 3"
                }}
              />
            </div>

            {/* Right Info */}
            <div style={{ flex: 1, minWidth: "min(300px, 100%)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "20px", flexWrap: "wrap", marginBottom: "14px" }}>
                <h1 style={{ fontSize: "36px", fontWeight: "900", color: "#ffffff", margin: 0, letterSpacing: "-0.5px" }}>
                  {item.title}
                </h1>

                {/* Watch Free Button (Bright NetMirror Style - Triggers Dedicated Cinema Player) */}
                <button
                  onClick={handleWatchFreeClick}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "linear-gradient(135deg, #f97316 0%, #eab308 100%)",
                    color: "#000000",
                    fontWeight: "900",
                    fontSize: "15px",
                    padding: "10px 22px",
                    borderRadius: "8px",
                    border: "none",
                    cursor: "pointer",
                    boxShadow: "0 4px 16px rgba(249, 115, 22, 0.4)",
                    transition: "transform 0.15s"
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = "scale(1.04)"}
                  onMouseLeave={(e) => e.currentTarget.style.transform = "scale(1)"}
                >
                  <span style={{ color: "#dc2626", fontSize: "14px" }}>▶</span>
                  <span>Watch Free</span>
                </button>
              </div>

              {/* Genre Badges (Red/Pink Pills) */}
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
                {genres.map((g, idx) => (
                  <span
                    key={idx}
                    style={{
                      background: "#e11d48",
                      color: "#ffffff",
                      fontSize: "12px",
                      fontWeight: "700",
                      padding: "3px 12px",
                      borderRadius: "6px"
                    }}
                  >
                    {g}
                  </span>
                ))}
              </div>

              {/* Rating with Green Circle Ring */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px", fontSize: "15px" }}>
                <span style={{ color: "#94a3b8", fontWeight: "600" }}>Rating :</span>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    border: "2.5px solid #00e676",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#ffffff",
                    fontWeight: "800",
                    fontSize: "13px",
                    background: "#041226"
                  }}
                >
                  {ratingVal.toFixed(1)}
                </div>
              </div>

              {/* Country */}
              <div style={{ fontSize: "15px", color: "#cbd5e1", marginBottom: "8px" }}>
                <span style={{ color: "#94a3b8", fontWeight: "600" }}>Country: </span>
                <span>{item.country || "Korea"}</span>
              </div>

              {/* Release Date */}
              <div style={{ fontSize: "15px", color: "#cbd5e1", marginBottom: "14px" }}>
                <span style={{ color: "#94a3b8", fontWeight: "600" }}>Release Date: </span>
                <span>{item.release_date || item.year}</span>
              </div>

              {/* Multi-Language Audio & Subtitles Availability on Details Screen */}
              <div style={{ marginBottom: "20px", padding: "12px 14px", background: "rgba(255,255,255,0.03)", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "8px" }}>
                  <span style={{ color: "#38bdf8", fontWeight: "700", fontSize: "13px", display: "inline-flex", alignItems: "center", gap: "5px" }}>
                    <Globe size={14} /> Audio Languages:
                  </span>
                  {available_languages.map((langName) => (
                    <button
                      key={langName}
                      type="button"
                      onClick={() => {
                        setSelectedLang(langName);
                        setIsWatchMode(true);
                        setIsPlaying(true);
                        setSearchParams((prev) => {
                          const p = new URLSearchParams(prev);
                          p.set("watch", "1");
                          p.set("lang", langName);
                          return p;
                        });
                        window.scrollTo({ top: 0, behavior: "instant" });
                      }}
                      style={{
                        background: activeLanguage.toLowerCase() === langName.toLowerCase() ? "#e11d48" : "rgba(255,255,255,0.07)",
                        color: "#ffffff",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: "14px",
                        padding: "3px 10px",
                        fontSize: "12px",
                        fontWeight: "700",
                        cursor: "pointer"
                      }}
                      title={`Watch in ${langName}`}
                    >
                      ▶ {langName}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: "12.5px", color: "#94a3b8", display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                  <Subtitles size={14} color="#00e676" />
                  <span style={{ color: "#00e676", fontWeight: "700" }}>Subtitles (CC):</span>
                  <span>{available_subtitles.join(" • ")}</span>
                </div>
              </div>

              {/* Watchlist Action */}
              <button
                onClick={handleWatchlist}
                className="btn-secondary"
                style={{ fontSize: "13px", padding: "8px 16px" }}
              >
                {added ? <Check size={16} color="#00e676" /> : <Bookmark size={16} />}
                <span>{added ? "Saved to Watchlist" : "Add to Watchlist"}</span>
              </button>
            </div>
          </div>

          {/* 3. About Section */}
          <div style={{ marginBottom: "36px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "20px" }}>
            <p style={{ fontSize: "15px", color: "#cbd5e1", lineHeight: "1.7" }}>
              <b style={{ color: "#ffffff" }}>About: </b>
              "{item.overview || 'A gripping and entertaining title with incredible performances and story.'}"
            </p>
          </div>

          {/* 4. Clean Cinema Trailer Section (No YouTube Branding / Watermarks) */}
          <TrailerPlayer trailer={trailer} poster={item.poster} title={item.title} />

          {/* 5. Starring Section (Circular Avatars - Screenshot 2 Exact) */}
          {cast.length > 0 && (
            <div style={{ marginBottom: "48px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "24px" }}>
              <h2 style={{ fontSize: "20px", fontWeight: "800", color: "#ffffff", marginBottom: "20px" }}>
                Starring
              </h2>
              <div style={{ display: "flex", gap: "32px", overflowX: "auto", paddingBottom: "12px" }}>
                {cast.map((actor, idx) => (
                  <div key={idx} style={{ textAlign: "center", width: "110px", flexShrink: 0 }}>
                    <img
                      src={actor.photo || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80"}
                      alt={actor.name}
                      style={{
                        width: "90px",
                        height: "90px",
                        borderRadius: "50%",
                        objectFit: "cover",
                        marginBottom: "10px",
                        border: "2px solid rgba(255,255,255,0.15)",
                        background: "#081a36"
                      }}
                      onError={(e) => {
                        e.target.src = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80";
                      }}
                    />
                    <div style={{ fontSize: "14px", fontWeight: "700", color: "#ffffff", lineHeight: "1.2", marginBottom: "4px" }}>
                      {actor.name}
                    </div>
                    <div style={{ fontSize: "12px", color: "#94a3b8" }}>
                      {actor.character}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Similar Title Carousel (Displayed on both views at the bottom, matching NetMirror) */}
      {recommendations.length > 0 && (
        <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "24px", position: "relative" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
            <h2 style={{ fontSize: "20px", fontWeight: "800", color: "#ffffff" }}>
              Similar Title
            </h2>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={() => scrollSimilar("left")}
                className="scroll-arrow"
                style={{ position: "static", transform: "none", width: "34px", height: "34px" }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => scrollSimilar("right")}
                className="scroll-arrow"
                style={{ position: "static", transform: "none", width: "34px", height: "34px" }}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="shelf-scroll-row" ref={similarRef}>
            {recommendations.map((rec) => (
              <MovieCard key={rec.id} item={rec} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
