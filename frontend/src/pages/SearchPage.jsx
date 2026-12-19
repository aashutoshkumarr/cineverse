import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { LayoutGrid, Globe } from "lucide-react";
import MovieCard from "../components/MovieCard";
import { searchMovies, saveRecentSearch } from "../services/api";

const SEARCH_LANGUAGES = [
  "All",
  "English",
  "Hindi",
  "Indonesian",
  "Tamil",
  "Telugu",
  "Korean",
  "Japanese",
  "Chinese",
  "Spanish"
];

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const q = searchParams.get("q") || "";
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLang, setSelectedLang] = useState("All");

  useEffect(() => {
    if (!q.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    searchMovies(q.trim(), selectedLang)
      .then((data) => {
        const list = data.results || [];
        setResults(list);
        saveRecentSearch(q.trim(), list);
      })
      .catch((err) => {
        console.error("Search error:", err);
        setResults([]);
      })
      .finally(() => setLoading(false));
  }, [q, selectedLang]);

  // Expand top matching titles into multi-language edition cards when "All" is selected
  // (e.g. English, Indonesian, Hindi cards side by side), or show the chosen language edition
  const displayedCards = useMemo(() => {
    if (selectedLang !== "All") {
      return results.map((item) => ({
        ...item,
        display_language: selectedLang,
        _cardKey: `${item.id}-${selectedLang}`
      }));
    }

    const expanded = [];
    results.forEach((item, idx) => {
      const langs = Array.isArray(item.languages) && item.languages.length > 0
        ? item.languages
        : ["English", "Indonesian", "Hindi"];

      // Expand top 3 matching results into multi-language cards (e.g. English, Indonesian, Hindi)
      if (idx < 3 && langs.length > 1) {
        langs.slice(0, 3).forEach((langName) => {
          expanded.push({
            ...item,
            display_language: langName,
            _cardKey: `${item.id}-${langName}`
          });
        });
      } else {
        expanded.push({
          ...item,
          display_language: langs[0],
          _cardKey: `${item.id}-${langs[0]}-${idx}`
        });
      }
    });
    return expanded;
  }, [results, selectedLang]);

  return (
    <div className="container" style={{ paddingTop: "28px", paddingBottom: "80px" }}>
      {/* Grid View Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", marginBottom: "18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <LayoutGrid size={22} color="#ffffff" />
          <h2 style={{ fontSize: "22px", fontWeight: "800", color: "#ffffff", letterSpacing: "-0.4px" }}>
            Grid View
          </h2>
          {q && (
            <span style={{ fontSize: "14px", color: "#94a3b8", marginLeft: "6px" }}>
              ({displayedCards.length} editions across {results.length} titles for "{q}")
            </span>
          )}
        </div>
      </div>

      {/* Multi-Language Audio & Subtitles Filter Strip */}
      {q && (
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
          marginBottom: "24px",
          padding: "12px 16px",
          background: "rgba(15, 23, 42, 0.7)",
          borderRadius: "12px",
          border: "1px solid rgba(255, 255, 255, 0.08)"
        }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "700", color: "#38bdf8", marginRight: "4px" }}>
            <Globe size={15} /> Audio / Language:
          </span>
          {SEARCH_LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              className={`filter-pill ${selectedLang === lang ? "active" : ""}`}
              onClick={() => setSelectedLang(lang)}
            >
              {lang === "All" ? "All Languages" : lang}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "80px 0", color: "#94a3b8" }}>
          Searching multi-language movies and series...
        </div>
      ) : displayedCards.length > 0 ? (
        <div className="movie-grid">
          {displayedCards.map((item) => (
            <MovieCard key={item._cardKey} item={item} />
          ))}
        </div>
      ) : (
        <div style={{ textAlign: "center", padding: "80px 0", color: "#94a3b8" }}>
          <h3 style={{ fontSize: "20px", color: "#e2e8f0" }}>No titles found for "{q}"</h3>
          <p style={{ marginTop: "10px", fontSize: "14px" }}>
            Try selecting "All Languages" or searching with another keyword.
          </p>
        </div>
      )}
    </div>
  );
}
