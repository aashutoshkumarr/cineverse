import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Play, Info, Star, ChevronLeft, ChevronRight } from "lucide-react";
import CosmicGlobe from "./CosmicGlobe";
import { fetchMovieDetail } from "../services/api";

const FALLBACK_POSTER =
  "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80";

export default function HeroBanner({ movie, slides }) {
  const slideList = Array.isArray(slides) && slides.length > 0 ? slides : (movie ? [movie] : []);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [backdropCache, setBackdropCache] = useState({});
  const [posterErrorIds, setPosterErrorIds] = useState({});
  const [isRotationPaused, setIsRotationPaused] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (activeIndex >= slideList.length) {
      setActiveIndex(0);
    }
  }, [slideList.length, activeIndex]);

  useEffect(() => {
    if (slideList.length <= 1 || isHovered || isRotationPaused) return;
    const timer = setInterval(() => {
      if (!document.hidden) {
        setActiveIndex((prev) => (prev + 1) % slideList.length);
      }
    }, 6500);
    return () => clearInterval(timer);
  }, [slideList.length, isHovered, isRotationPaused]);

  const current = slideList[activeIndex] || slideList[0] || null;
  const currentId = current?.id;
  const currentMediaType = current?.media_type || (current?.category === "Anime" ? "tv" : "movie");
  const currentNativeBackdrop = current?.backdrop || null;

  // Fetch true widescreen TMDB backdrop when catalog item only has vertical poster
  useEffect(() => {
    if (!currentId || currentNativeBackdrop || backdropCache[currentId] !== undefined) return;
    let cancelled = false;
    fetchMovieDetail(currentId, currentMediaType)
      .then((data) => {
        if (cancelled) return;
        const foundBackdrop = data?.item?.backdrop || data?.current_thumbnail || "";
        setBackdropCache((prev) => ({
          ...prev,
          [currentId]: foundBackdrop || null
        }));
      })
      .catch(() => {
        if (!cancelled) {
          setBackdropCache((prev) => ({ ...prev, [currentId]: null }));
        }
      });
    return () => { cancelled = true; };
  }, [currentId, currentMediaType, currentNativeBackdrop, backdropCache]);

  if (!current) return null;

  const resolvedBackdrop = currentNativeBackdrop || backdropCache[current.id] || null;
  const posterSrc = (!posterErrorIds[current.id] && current.poster) ? current.poster : FALLBACK_POSTER;
  const hasRealWidescreen = Boolean(resolvedBackdrop && resolvedBackdrop !== current.poster);
  const bgSrc = hasRealWidescreen ? resolvedBackdrop : posterSrc;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slideList.length) % slideList.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slideList.length);
  };

  return (
    <div
      className="hero-banner"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <img
        key={`bg-${current.id}-${hasRealWidescreen ? "wide" : "blur"}`}
        src={bgSrc}
        alt=""
        aria-hidden="true"
        className={`hero-bg-img ${hasRealWidescreen ? "hero-bg-widescreen" : "hero-bg-poster-blur"}`}
        onError={() => {
          if (hasRealWidescreen) {
            setBackdropCache((prev) => ({ ...prev, [current.id]: null }));
          } else {
            setPosterErrorIds((prev) => ({ ...prev, [current.id]: true }));
          }
        }}
      />

      <div className="hero-overlay" />
      <CosmicGlobe />

      <div className="hero-main-grid">
        <div className="hero-content">
          <span className="hero-tag">
            {current.heroTag || "🔥 Featured Spotlight"}
          </span>
          <h1 className="hero-title">{current.title}</h1>
          <div className="hero-meta">
            <span style={{ display: "flex", alignItems: "center", gap: "4px", color: "#facc15", fontWeight: "700" }}>
              <Star size={16} fill="#facc15" /> {current.rating || "7.5"}/10
            </span>
            <span>•</span>
            <span>{current.year || "2024"}</span>
            <span>•</span>
            <span>{current.country || "International"}</span>
            <span>•</span>
            <span style={{ color: "#00e676", fontWeight: "600" }}>Ultra HD 4K</span>
          </div>
          <p className="hero-desc">
            {current.overview || "Stream this featured title on CineVerse with multi-server playback and AI-powered discovery."}
          </p>
          <div className="hero-buttons">
            <Link to={`/watch/${current.id}?type=${currentMediaType}&watch=1`} className="btn-primary">
              <Play size={18} fill="#ffffff" /> Watch Now
            </Link>
            <Link to={`/watch/${current.id}?type=${currentMediaType}`} className="btn-secondary">
              <Info size={18} /> Details & Trailer
            </Link>
          </div>
        </div>

        <Link
          to={`/watch/${current.id}?type=${currentMediaType}`}
          className="hero-poster-card"
          aria-label={`Open ${current.title} details`}
        >
          <img
            src={posterSrc}
            alt={current.title}
            className="hero-poster-img"
            onError={() => setPosterErrorIds((prev) => ({ ...prev, [current.id]: true }))}
          />
        </Link>
      </div>

      {slideList.length > 1 && (
        <div className="hero-carousel-controls">
          <button
            type="button"
            className="hero-nav-btn"
            onClick={handlePrev}
            aria-label="Previous featured title"
            title="Previous featured title"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="hero-dots" role="tablist" aria-label="Featured titles">
            {slideList.map((s, idx) => (
              <button
                key={`${s.id}-${idx}`}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Show ${s.title}`}
                className={`hero-dot ${idx === activeIndex ? "active" : ""}`}
                onClick={() => setActiveIndex(idx)}
              />
            ))}
          </div>

          <button
            type="button"
            className="hero-nav-btn"
            onClick={handleNext}
            aria-label="Next featured title"
            title="Next featured title"
          >
            <ChevronRight size={16} />
          </button>

          <button
            type="button"
            className="hero-auto-btn"
            onClick={() => setIsRotationPaused((p) => !p)}
            title={isRotationPaused ? "Resume banner rotation" : "Pause banner rotation"}
          >
            {isRotationPaused ? "Auto: Off" : "Auto: On"}
          </button>
        </div>
      )}
    </div>
  );
}
