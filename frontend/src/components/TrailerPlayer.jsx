import React, { useEffect, useRef, useState } from "react";
import { Play, Film } from "lucide-react";

const YOUTUBE_KEY_RE = /^[A-Za-z0-9_-]{11}$/;

function isSafeHttpsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function TrailerPlayer({ trailer, poster, title }) {
  const videoRef = useRef(null);
  const [trailerStarted, setTrailerStarted] = useState(false);
  const [thumbError, setThumbError] = useState(false);

  const rawKey = trailer?.youtube_key ? String(trailer.youtube_key).trim() : "";
  const validYoutubeKey = YOUTUBE_KEY_RE.test(rawKey) ? rawKey : null;
  const safeMp4Url = trailer?.mp4_url && isSafeHttpsUrl(trailer.mp4_url) ? trailer.mp4_url : null;
  const isMp4 = Boolean(safeMp4Url && (trailer?.is_mp4 || safeMp4Url.includes(".mp4")));

  useEffect(() => {
    setTrailerStarted(false);
    setThumbError(false);
  }, [validYoutubeKey, safeMp4Url, title]);

  const previewImage =
    (!thumbError && validYoutubeKey ? `https://i.ytimg.com/vi/${validYoutubeKey}/hqdefault.jpg` : null) ||
    poster ||
    "";

  return (
    <div style={{ marginBottom: "44px", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: "24px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", gap: "12px", flexWrap: "wrap" }}>
        <h2 style={{ fontSize: "18px", fontWeight: "800", color: "#ffffff", margin: 0 }}>
          Official Trailer
        </h2>
        {(validYoutubeKey || isMp4) && (
          <span style={{ fontSize: "12px", color: "#94a3b8", fontWeight: "600" }}>
            Click-to-Play • Privacy-Enhanced YouTube
          </span>
        )}
      </div>

      <div
        style={{
          maxWidth: "680px",
          width: "100%",
          aspectRatio: "16 / 9",
          borderRadius: "12px",
          overflow: "hidden",
          background: "#061124",
          border: "1px solid rgba(255, 255, 255, 0.12)",
          boxShadow: "0 10px 30px rgba(0, 0, 0, 0.75)",
          position: "relative"
        }}
      >
        {!trailer || (!isMp4 && !validYoutubeKey) ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: "10px",
              color: "#94a3b8",
              padding: "24px",
              textAlign: "center"
            }}
          >
            <Film size={28} color="#38bdf8" />
            <div style={{ fontSize: "14px", fontWeight: "700", color: "#e2e8f0" }}>
              Official trailer is currently unavailable for this title.
            </div>
            <div style={{ fontSize: "12px", color: "#64748b" }}>
              You can use Watch Now above or explore similar recommendations below.
            </div>
          </div>
        ) : !trailerStarted ? (
          <button
            type="button"
            onClick={() => setTrailerStarted(true)}
            aria-label={`Play official trailer for ${title || "this title"}`}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              border: "none",
              padding: 0,
              background: "#040d1d",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden"
            }}
          >
            {previewImage && (
              <img
                src={previewImage}
                alt={`${title || "Movie"} trailer preview`}
                onError={() => setThumbError(true)}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  filter: "brightness(0.6)"
                }}
              />
            )}
            <div
              style={{
                position: "relative",
                zIndex: 2,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "12px",
                padding: "16px"
              }}
            >
              <span
                style={{
                  width: "66px",
                  height: "66px",
                  borderRadius: "50%",
                  background: "linear-gradient(135deg, #f97316, #ef4444)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 8px 28px rgba(239, 68, 68, 0.5)",
                  border: "2px solid rgba(255,255,255,0.4)"
                }}
              >
                <Play size={26} fill="#ffffff" color="#ffffff" style={{ marginLeft: "3px" }} />
              </span>
              <span
                style={{
                  background: "rgba(4, 18, 38, 0.85)",
                  color: "#f8fafc",
                  padding: "6px 16px",
                  borderRadius: "20px",
                  fontSize: "13px",
                  fontWeight: "700",
                  border: "1px solid rgba(56, 189, 248, 0.35)"
                }}
              >
                Watch {trailer.name || "Official Trailer"}
              </span>
            </div>
          </button>
        ) : isMp4 && safeMp4Url ? (
          <video
            ref={videoRef}
            src={safeMp4Url}
            controls
            autoPlay
            playsInline
            poster={poster}
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              objectFit: "contain",
              backgroundColor: "#000000"
            }}
          >
            <source src={safeMp4Url} type="video/mp4" />
            Your browser does not support HTML5 video.
          </video>
        ) : (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${validYoutubeKey}?autoplay=1&controls=1&modestbranding=1&rel=0&iv_load_policy=3&fs=1`}
            title={`${title || "Official"} Trailer`}
            style={{
              width: "100%",
              height: "100%",
              border: "none",
              display: "block"
            }}
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>
    </div>
  );
}
