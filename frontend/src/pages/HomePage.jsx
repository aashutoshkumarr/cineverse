import React, { useState, useEffect, useRef, useCallback } from "react";
import HeroBanner from "../components/HeroBanner";
import FilterBar from "../components/FilterBar";
import MovieShelf from "../components/MovieShelf";
import MovieCard from "../components/MovieCard";
import { fetchShelves, fetchMovies, fetchHistory, fetchRecommendations, getPersonalHeroSignals, getCachedShelves, getCachedFeed } from "../services/api";
import { Compass, ArrowUp } from "lucide-react";

export default function HomePage() {
  const cachedShelves = getCachedShelves();
  const cachedFeed = getCachedFeed();

  const [shelves, setShelves] = useState(() => cachedShelves || []);
  const [heroSlides, setHeroSlides] = useState([]);

  // Filters
  const [country, setCountry] = useState("All");
  const [category, setCategory] = useState("All");
  const [language, setLanguage] = useState("All");

  // Filtered Infinite Stream
  const [filterMovies, setFilterMovies] = useState([]);
  const [filterPage, setFilterPage] = useState(1);
  const [filterTotalPages, setFilterTotalPages] = useState(1);
  const [filterTotalItems, setFilterTotalItems] = useState(0);
  const [loadingFilter, setLoadingFilter] = useState(false);

  // Continuous Discovery Feed Infinite Stream (Unfiltered)
  const [feedMovies, setFeedMovies] = useState(() => cachedFeed?.results || []);
  const [feedPage, setFeedPage] = useState(1);
  const [feedTotalPages, setFeedTotalPages] = useState(() => cachedFeed?.total_pages || 1);
  const [feedTotalItems, setFeedTotalItems] = useState(() => cachedFeed?.total_items || 0);
  const [loadingFeed, setLoadingFeed] = useState(() => !cachedFeed?.results?.length);
  const [loadingShelves, setLoadingShelves] = useState(() => !cachedShelves?.length);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Floating Back to Top
  const [showScrollTop, setShowScrollTop] = useState(false);

  const isFiltered = country !== "All" || category !== "All" || language !== "All";

  const feedSentinelRef = useRef(null);
  const filterSentinelRef = useRef(null);

  // Window scroll listener for floating back-to-top button
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 500);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // 1. Initial Load: Hydrate instantly from cache if available, then refresh silently from API
  useEffect(() => {
    let cancelled = false;
    if (!cachedShelves?.length) setLoadingShelves(true);

    Promise.allSettled([fetchShelves(), fetchHistory()])
      .then(([shelvesRes, historyRes]) => {
        if (cancelled) return;
        const shelfList = shelvesRes.status === "fulfilled" && Array.isArray(shelvesRes.value) ? shelvesRes.value : [];
        const historyList = historyRes.status === "fulfilled" && Array.isArray(historyRes.value) ? historyRes.value : [];
        setShelves(shelfList);

        const catalogLookup = new Map();
        shelfList.forEach((shelf) => {
          (shelf.items || []).forEach((it) => {
            if (it && it.id && !catalogLookup.has(String(it.id))) {
              catalogLookup.set(String(it.id), it);
            }
          });
        });

        const enrichCandidate = (raw, tag) => {
          if (!raw) return null;
          const rid = raw.tmdb_id || raw.id;
          const fromCat = rid ? catalogLookup.get(String(rid)) : null;
          return {
            ...(fromCat || {}),
            ...raw,
            id: rid || raw.id,
            poster: raw.poster || fromCat?.poster || "",
            backdrop: raw.backdrop || fromCat?.backdrop || null,
            overview: raw.overview || fromCat?.overview || "",
            country: raw.country || fromCat?.country || "International",
            rating: raw.rating || fromCat?.rating || 7.5,
            year: raw.year || fromCat?.year || "2024",
            heroTag: tag
          };
        };

        const seenIds = new Set();
        const pool = [];
        const pushUnique = (cand) => {
          if (!cand || !cand.id || !cand.poster) return;
          const key = String(cand.id);
          if (seenIds.has(key)) return;
          seenIds.add(key);
          pool.push(cand);
        };

        const { recentInteraction, recentSearch } = getPersonalHeroSignals();
        const searchTime = recentSearch?.updatedAt || 0;
        const interactionTime = recentInteraction?.updatedAt || 0;

        let primarySeed = null;

        // Prioritize whichever signal happened most recently (Last Search vs Last Played/Viewed)
        if (searchTime > interactionTime && recentSearch?.items?.length > 0) {
          recentSearch.items.slice(0, 2).forEach((sItem, i) => {
            const c = enrichCandidate(sItem, i === 0 ? `🔎 Last Search: ${recentSearch.query}` : `🔎 More for "${recentSearch.query}"`);
            pushUnique(c);
            if (!primarySeed && c) primarySeed = c;
          });
        }

        if (recentInteraction?.id) {
          const label = recentInteraction.reason === "played" ? "▶ Continue Watching" : "✨ Recently Explored";
          const c = enrichCandidate(recentInteraction, label);
          pushUnique(c);
          if (!primarySeed && c) primarySeed = c;
        }

        if (recentSearch?.items?.length > 0 && searchTime <= interactionTime) {
          const c = enrichCandidate(recentSearch.items[0], `🔎 From Search: ${recentSearch.query}`);
          pushUnique(c);
          if (!primarySeed && c) primarySeed = c;
        }

        if (historyList.length > 0) {
          historyList.slice(0, 2).forEach((hItem) => {
            const c = enrichCandidate(hItem, "▶ From Your Watch History");
            pushUnique(c);
            if (!primarySeed && c) primarySeed = c;
          });
        }

        // Fill diverse rotating picks across shelves (avoid repeating Fast X on every fresh open)
        const diverseTags = {
          anime: "⚔️ Top Anime Spotlight",
          kdrama: "🇰🇷 Trending K-Drama",
          hindi: "🇮🇳 Bollywood Spotlight",
          south: "🏹 Pan-India Action Hit",
          hollywood: "🎬 Global Blockbuster",
          china: "🇨🇳 Asian Drama Spotlight",
          hall_of_fame: "⭐ Hall of Fame Classic",
          cartoons: "🧸 Fan Favorite Animation"
        };

        const rotatedShelves = [...shelfList];
        if (rotatedShelves.length > 1) {
          const shift = Math.floor(Math.random() * rotatedShelves.length);
          const head = rotatedShelves.splice(0, shift);
          rotatedShelves.push(...head);
        }

        for (const shelf of rotatedShelves) {
          const items = (shelf.items || []).filter((it) => it && it.poster && !seenIds.has(String(it.id)));
          if (items.length === 0) continue;
          const pickIdx = Math.floor(Math.random() * Math.min(items.length, 4));
          const chosen = items[pickIdx];
          pushUnique(enrichCandidate(chosen, diverseTags[shelf.id] || `🔥 ${shelf.tag || "Featured Spotlight"}`));
          if (pool.length >= 8) break;
        }

        setHeroSlides(pool);

        // Fetch live ML/TF-IDF recommendations seeded from the user's latest played/searched title
        if (primarySeed?.id) {
          fetchRecommendations(primarySeed.id, primarySeed.title).then((recs) => {
            if (cancelled || !Array.isArray(recs) || recs.length === 0) return;
            setHeroSlides((prev) => {
              const existing = new Set(prev.map((x) => String(x.id)));
              const added = [];
              for (const r of recs) {
                if (added.length >= 3) break;
                const cand = enrichCandidate(r, `🎯 Inspired by ${primarySeed.title}`);
                if (cand && cand.id && cand.poster && !existing.has(String(cand.id))) {
                  existing.add(String(cand.id));
                  added.push(cand);
                }
              }
              if (added.length === 0) return prev;
              // Insert personalized picks right after the primary seed slide
              return [prev[0], ...added, ...prev.slice(1)].slice(0, 8);
            });
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingShelves(false);
      });

    setLoadingFeed(true);
    fetchMovies(1, 48, "All", "All", "All")
      .then((data) => {
        if (cancelled) return;
        setFeedMovies(data.results || []);
        setFeedPage(1);
        setFeedTotalPages(data.total_pages || 1);
        setFeedTotalItems(data.total_items || 0);
      })
      .finally(() => {
        if (!cancelled) setLoadingFeed(false);
      });

    return () => { cancelled = true; };
  }, [reloadNonce]);

  // 2. When Filters Change: Reset to Page 1 and Fetch
  useEffect(() => {
    if (!isFiltered) return;
    setLoadingFilter(true);
    setFilterMovies([]);
    setFilterPage(1);
    fetchMovies(1, 48, country, category, language)
      .then((data) => {
        setFilterMovies(data.results || []);
        setFilterPage(1);
        setFilterTotalPages(data.total_pages || 1);
        setFilterTotalItems(data.total_items || 0);
      })
      .finally(() => setLoadingFilter(false));
  }, [country, category, language, isFiltered]);

  // 3. Infinite Scroll for Continuous Discovery Feed
  const loadMoreFeed = useCallback(() => {
    if (loadingFeed || feedPage >= feedTotalPages) return;
    setLoadingFeed(true);
    const nextPage = feedPage + 1;
    fetchMovies(nextPage, 48, "All", "All", "All")
      .then((data) => {
        setFeedMovies((prev) => [...prev, ...(data.results || [])]);
        setFeedPage(nextPage);
        setFeedTotalPages(data.total_pages || 1);
      })
      .finally(() => setLoadingFeed(false));
  }, [loadingFeed, feedPage, feedTotalPages]);

  useEffect(() => {
    if (isFiltered) return;
    const sentinel = feedSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingFeed && feedPage < feedTotalPages) {
          loadMoreFeed();
        }
      },
      { rootMargin: "400px" } // Pre-load 400px before user hits the bottom
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isFiltered, loadingFeed, feedPage, feedTotalPages, loadMoreFeed]);

  // 4. Infinite Scroll for Filtered Grid
  const loadMoreFilter = useCallback(() => {
    if (loadingFilter || filterPage >= filterTotalPages) return;
    setLoadingFilter(true);
    const nextPage = filterPage + 1;
    fetchMovies(nextPage, 48, country, category, language)
      .then((data) => {
        setFilterMovies((prev) => [...prev, ...(data.results || [])]);
        setFilterPage(nextPage);
        setFilterTotalPages(data.total_pages || 1);
      })
      .finally(() => setLoadingFilter(false));
  }, [loadingFilter, filterPage, filterTotalPages, country, category, language]);

  useEffect(() => {
    if (!isFiltered) return;
    const sentinel = filterSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingFilter && filterPage < filterTotalPages) {
          loadMoreFilter();
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isFiltered, loadingFilter, filterPage, filterTotalPages, loadMoreFilter]);

  const handleCountryChange = (c) => setCountry(c);
  const handleCategoryChange = (cat) => setCategory(cat);
  const handleLanguageChange = (l) => setLanguage(l);

  return (
    <div className="container" style={{ paddingBottom: "60px" }}>
      {/* Personalized Rotating Hero Spotlight (Only shown when not filtered) */}
      {!isFiltered && heroSlides.length > 0 && <HeroBanner slides={heroSlides} />}

      {/* Dynamic Filter Bar */}
      <FilterBar
        selectedCountry={country}
        onSelectCountry={handleCountryChange}
        selectedCategory={category}
        onSelectCategory={handleCategoryChange}
        selectedLanguage={language}
        onSelectLanguage={handleLanguageChange}
      />

      {/* If Filter is Active: Infinite Scroll Filtered Grid */}
      {isFiltered ? (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
            <h2 style={{ fontSize: "22px", fontWeight: "800" }}>
              📍 Filter Results: <span style={{ color: "#38bdf8" }}>{country} • {category} • {language}</span>
            </h2>
            <span style={{ color: "#94a3b8", fontSize: "14px" }}>
              Showing {filterMovies.length} of {filterTotalItems} titles
            </span>
          </div>

          {filterMovies.length > 0 ? (
            <>
              <div className="movie-grid">
                {filterMovies.map((item) => (
                  <MovieCard key={item.id} item={item} />
                ))}
              </div>

              {/* Infinite Scroll Sentinel for Filters */}
              {filterPage < filterTotalPages && (
                <div ref={filterSentinelRef} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 0" }}>
                  <div className="infinite-scroll-spinner" />
                  <span style={{ fontSize: "13px", color: "#94a3b8", marginTop: "10px", fontWeight: "600" }}>
                    Loading more filtered titles...
                  </span>
                </div>
              )}

              {filterPage >= filterTotalPages && filterMovies.length > 0 && (
                <div style={{ textAlign: "center", padding: "40px 0", color: "#64748b", fontSize: "13px", fontWeight: "600" }}>
                  ✨ All {filterTotalItems} titles loaded
                </div>
              )}
            </>
          ) : loadingFilter ? (
            <div style={{ textAlign: "center", padding: "80px 0", color: "#94a3b8" }}>
              <div className="infinite-scroll-spinner" style={{ margin: "0 auto 12px" }} />
              Loading movies...
            </div>
          ) : (
            <div style={{ textAlign: "center", padding: "60px 20px", background: "rgba(255,255,255,0.02)", borderRadius: "16px" }}>
              <h3>No titles found for this filter</h3>
              <p style={{ color: "#94a3b8", marginTop: "8px" }}>Try selecting "All" or a different combination.</p>
            </div>
          )}
        </div>
      ) : (
        /* If No Filter is Active: Show Curated Shelves + Continuous Discovery Feed (Infinite Scroll) */
        <div>
          {(loadingShelves || loadingFeed) && shelves.length === 0 && feedMovies.length === 0 ? (
            <div style={{ textAlign: "center", padding: "80px 20px", color: "#94a3b8" }}>
              <div className="infinite-scroll-spinner" style={{ margin: "0 auto 14px" }} />
              <div style={{ fontSize: "16px", fontWeight: "700", color: "#e2e8f0" }}>
                Loading Cineverse Catalog...
              </div>
              <div style={{ fontSize: "13px", color: "#64748b", marginTop: "6px" }}>
                Connecting to cloud backend (first load may take a few seconds if waking up)
              </div>
            </div>
          ) : !loadingShelves && !loadingFeed && shelves.length === 0 && feedMovies.length === 0 ? (
            <div style={{ textAlign: "center", padding: "70px 20px", background: "rgba(255,255,255,0.02)", borderRadius: "16px", marginTop: "20px" }}>
              <h3 style={{ color: "#f8fafc", marginBottom: "8px" }}>Unable to reach catalog server</h3>
              <p style={{ color: "#94a3b8", marginBottom: "18px", fontSize: "14px" }}>
                The backend server may still be waking up. Please retry in a moment.
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                🔄 Retry Connection
              </button>
            </div>
          ) : null}

          {shelves.map((shelf) => (
            <MovieShelf key={shelf.id} shelf={shelf} />
          ))}

          {/* Continuous Discovery Feed Header */}
          {feedMovies.length > 0 && (
            <>
              <div style={{ marginTop: "60px", marginBottom: "25px", borderBottom: "2px solid rgba(255,255,255,0.06)", paddingBottom: "14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ fontSize: "22px", fontWeight: "800", display: "flex", alignItems: "center", gap: "10px" }}>
                  <Compass color="#f97316" />
                  <span>Continuous Discovery Feed</span>
                  <span className="badge-counter" style={{ fontSize: "13px" }}>2,500+ Titles Available</span>
                </h2>
                <span style={{ color: "#94a3b8", fontSize: "14px" }}>
                  Scroll down to explore all movies & series automatically
                </span>
              </div>

              <div className="movie-grid">
                {feedMovies.map((item) => (
                  <MovieCard key={item.id} item={item} />
                ))}
              </div>
            </>
          )}

          {/* Infinite Scroll Sentinel for Continuous Feed */}
          {feedPage < feedTotalPages && (
            <div ref={feedSentinelRef} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 0" }}>
              <div className="infinite-scroll-spinner" />
              <span style={{ fontSize: "13px", color: "#94a3b8", marginTop: "10px", fontWeight: "600" }}>
                Auto-loading more movies & series...
              </span>
            </div>
          )}

          {feedPage >= feedTotalPages && feedMovies.length > 0 && (
            <div style={{ textAlign: "center", padding: "50px 0", color: "#64748b", fontSize: "13px", fontWeight: "600" }}>
              ✨ You have reached the end of all {feedTotalItems} titles!
            </div>
          )}
        </div>
      )}

      {/* Floating Back to Top Button */}
      {showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="floating-back-to-top"
          title="Back to Top"
          aria-label="Back to Top"
        >
          <ArrowUp size={20} />
        </button>
      )}
    </div>
  );
}
