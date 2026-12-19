import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Play, Info, Star, ChevronLeft, ChevronRight } from "lucide-react";
import CosmicGlobe from "./CosmicGlobe";

export default function HeroBanner({ movie, slides }) {
  const slideList = Array.isArray(slides) && slides.length > 0 ? slides : (movie ? [movie] : []);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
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

  if (slideList.length === 0) return null;

  const current = slideList[activeIndex] || slideList[0];
  const bgImage = current.backdrop || current.poster;
  const mediaType = current.media_type || (current.category === "Anime" ? "tv" : "movie");

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slideList.length) % slideList.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slideList.length);
  };

  return (
    <div
      className="hero-banner"
      style={{
        backgroundImage: `url(${bgImage})`
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="hero-overlay" />
      <CosmicGlobe />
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
          <Link to={`/watch/${current.id}?type=${mediaType}&watch=1`} className="btn-primary">
            <Play size={18} fill="#ffffff" /> Watch Now
          </Link>
          <Link to={`/watch/${current.id}?type=${mediaType}`} className="btn-secondary">
            <Info size={18} /> Details & Trailer
          </Link>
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
