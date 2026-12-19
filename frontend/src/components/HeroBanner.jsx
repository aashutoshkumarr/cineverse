import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Play, Info, Star, ChevronLeft, ChevronRight, Move, RotateCcw } from "lucide-react";
import CosmicGlobe from "./CosmicGlobe";
import { fetchMovieBackdrop } from "../services/api";

const FALLBACK_POSTER =
  "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80";

export default function HeroBanner({ movie, slides }) {
  const navigate = useNavigate();
  const slideList = Array.isArray(slides) && slides.length > 0 ? slides : (movie ? [movie] : []);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [backdropCache, setBackdropCache] = useState({});
  const [posterErrorIds, setPosterErrorIds] = useState({});
  const [isRotationPaused, setIsRotationPaused] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  // Draggable poster card offset (moves smoothly within the hero banner)
  const bannerRef = useRef(null);
  const posterCardRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    moved: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    minX: -600,
    maxX: 60,
    minY: -220,
    maxY: 40
  });
  const [posterOffset, setPosterOffset] = useState(() => {
    try {
      const saved = localStorage.getItem("cineverse_hero_poster_offset");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
          return { x: parsed.x, y: parsed.y };
        }
      }
    } catch (_) {}
    return { x: 0, y: 0 };
  });
  const [isDraggingPoster, setIsDraggingPoster] = useState(false);

  useEffect(() => {
    if (activeIndex >= slideList.length) {
      setActiveIndex(0);
    }
  }, [slideList.length, activeIndex]);

  useEffect(() => {
    if (slideList.length <= 1 || isHovered || isRotationPaused || isDraggingPoster) return;
    const timer = setInterval(() => {
      if (!document.hidden) {
        setActiveIndex((prev) => (prev + 1) % slideList.length);
      }
    }, 6500);
    return () => clearInterval(timer);
  }, [slideList.length, isHovered, isRotationPaused, isDraggingPoster]);

  const current = slideList[activeIndex] || slideList[0] || null;
  const currentId = current?.id;
  const currentMediaType = current?.media_type || (current?.category === "Anime" ? "tv" : "movie");
  const currentNativeBackdrop = current?.backdrop || null;

  // Fetch lightweight widescreen TMDB backdrop when catalog item only has vertical poster
  useEffect(() => {
    if (!currentId || currentNativeBackdrop || backdropCache[currentId] !== undefined) return;
    let cancelled = false;
    fetchMovieBackdrop(currentId, currentMediaType)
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

  const handlePosterPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    // Ignore clicks on reset button inside card
    if (e.target.closest("[data-poster-reset]")) return;

    const bannerRect = bannerRef.current?.getBoundingClientRect();
    const cardRect = posterCardRef.current?.getBoundingClientRect();

    let minX = -520;
    let maxX = 40;
    let minY = -200;
    let maxY = 40;

    if (bannerRect && cardRect) {
      // Natural (untranslated) card box inside banner
      const naturalLeft = cardRect.left - posterOffset.x;
      const naturalRight = cardRect.right - posterOffset.x;
      const naturalTop = cardRect.top - posterOffset.y;
      const naturalBottom = cardRect.bottom - posterOffset.y;
      const pad = 14;
      minX = (bannerRect.left + pad) - naturalLeft;
      maxX = (bannerRect.right - pad) - naturalRight;
      minY = (bannerRect.top + pad) - naturalTop;
      maxY = (bannerRect.bottom - pad) - naturalBottom;
    }

    dragStateRef.current = {
      active: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: posterOffset.x,
      originY: posterOffset.y,
      currentX: posterOffset.x,
      currentY: posterOffset.y,
      minX: Math.min(minX, 0),
      maxX: Math.max(maxX, 0),
      minY: Math.min(minY, 0),
      maxY: Math.max(maxY, 0)
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}
    setIsDraggingPoster(true);
  };

  const handlePosterPointerMove = (e) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 5) {
      st.moved = true;
    }
    const clampedX = Math.round(Math.max(st.minX, Math.min(st.maxX, st.originX + dx)));
    const clampedY = Math.round(Math.max(st.minY, Math.min(st.maxY, st.originY + dy)));
    st.currentX = clampedX;
    st.currentY = clampedY;
    setPosterOffset({ x: clampedX, y: clampedY });
  };

  const handlePosterPointerEnd = (e) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.active = false;
    setIsDraggingPoster(false);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch (_) {}

    if (st.moved) {
      try {
        localStorage.setItem(
          "cineverse_hero_poster_offset",
          JSON.stringify({ x: st.currentX, y: st.currentY })
        );
      } catch (_) {}
    } else if (!e.target.closest("[data-poster-reset]")) {
      navigate(`/watch/${current.id}?type=${currentMediaType}`);
    }
  };

  const handlePosterKeyDown = (e) => {
    const step = 18;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setPosterOffset((p) => ({ ...p, x: p.x - step }));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setPosterOffset((p) => ({ ...p, x: p.x + step }));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setPosterOffset((p) => ({ ...p, y: p.y - step }));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setPosterOffset((p) => ({ ...p, y: p.y + step }));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      navigate(`/watch/${current.id}?type=${currentMediaType}`);
    }
  };

  const handleResetPoster = (e) => {
    e.stopPropagation();
    setPosterOffset({ x: 0, y: 0 });
    try {
      localStorage.removeItem("cineverse_hero_poster_offset");
    } catch (_) {}
  };

  const isPosterMoved = Math.abs(posterOffset.x) > 4 || Math.abs(posterOffset.y) > 4;

  return (
    <div
      ref={bannerRef}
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

        <div
          ref={posterCardRef}
          role="button"
          tabIndex={0}
          aria-label={`${current.title} poster card. Drag to move or click to open details.`}
          title="Drag to move poster anywhere (or click to open)"
          className={`hero-poster-card ${isDraggingPoster ? "dragging" : ""}`}
          style={{
            transform: `translate3d(${posterOffset.x}px, ${posterOffset.y}px, 0)`
          }}
          onPointerDown={handlePosterPointerDown}
          onPointerMove={handlePosterPointerMove}
          onPointerUp={handlePosterPointerEnd}
          onPointerCancel={handlePosterPointerEnd}
          onKeyDown={handlePosterKeyDown}
        >
          <div className="hero-poster-drag-badge">
            <Move size={11} />
            <span>Drag</span>
          </div>
          {isPosterMoved && (
            <button
              type="button"
              data-poster-reset="true"
              className="hero-poster-reset-btn"
              onClick={handleResetPoster}
              title="Reset poster position"
              aria-label="Reset poster position"
            >
              <RotateCcw size={12} />
            </button>
          )}
          <img
            src={posterSrc}
            alt={current.title}
            draggable={false}
            className="hero-poster-img"
            onError={() => setPosterErrorIds((prev) => ({ ...prev, [current.id]: true }))}
          />
        </div>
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
