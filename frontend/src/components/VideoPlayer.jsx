import React, { useRef, useEffect, useState } from "react";
import Hls from "hls.js";
import { Play, Pause, Volume2, VolumeX, Maximize, Loader2, SlidersHorizontal, Subtitles } from "lucide-react";

function parseQualityHeight(label) {
  if (!label || label === "Auto") return null;
  if (label === "4K" || label === "2160p") return 2160;
  const num = parseInt(String(label), 10);
  return Number.isFinite(num) ? num : null;
}

function formatHeightLabel(height) {
  if (!height || height <= 0) return "SD";
  if (height >= 2160) return "4K";
  return `${height}p`;
}

/**
 * Adaptive Cinema Video Player (HLS & Direct CDN) for Cineverse.
 * Powered by Hls.js + HTML5 Native Video Engine.
 * Features: Adaptive & selectable quality (144p-4K/Auto), custom Cineverse theme,
 * auto-resume, playback rate controls, full error handling.
 */
export default function VideoPlayer({
  src,
  poster,
  initialTime = 0,
  onProgress = null,
  title = "Now Playing",
  preferredQuality = "Auto",
  onQualityChange = null,
  onSwitchServer = null,
  subtitles = null
}) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const hlsRef = useRef(null);
  const lastSavedTime = useRef(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [qualityLevels, setQualityLevels] = useState([]); // [{ index, height, label, bitrate }]
  const [selectedLevel, setSelectedLevel] = useState(-1); // -1 = Auto
  const [activeHeight, setActiveHeight] = useState(null);
  const [nativeResolution, setNativeResolution] = useState(null);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [hlsSubTracks, setHlsSubTracks] = useState([]);
  const [activeSubTrack, setActiveSubTrack] = useState(-1);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const controlsTimeoutRef = useRef(null);
  const preferredQualityRef = useRef(preferredQuality);

  const normalizedSubTracks = React.useMemo(() => {
    if (!subtitles) return [];
    if (Array.isArray(subtitles)) {
      return subtitles.filter((s) => s && s.src).map((s, idx) => ({
        label: s.label || `Subtitle ${idx + 1}`,
        lang: s.lang || "en",
        src: s.src
      }));
    }
    if (typeof subtitles === "string" && subtitles.trim().startsWith("https://")) {
      return [{ label: "English", lang: "en", src: subtitles.trim() }];
    }
    return [];
  }, [subtitles]);

  useEffect(() => {
    preferredQualityRef.current = preferredQuality;
  }, [preferredQuality]);

  // Keep latest onProgress in ref to avoid re-initializing video on parent re-renders
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  // Clean up controls timer on unmount
  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    setHasError(false);
    setErrorMessage("");
    setIsBuffering(true);
    setQualityLevels([]);
    setSelectedLevel(-1);
    setActiveHeight(null);
    setNativeResolution(null);
    setShowQualityMenu(false);
    setHlsSubTracks([]);
    setActiveSubTrack(-1);

    // Clean up previous HLS instance if any
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHlsUrl = src.includes(".m3u8") || src.includes("/manifest");

    if (isHlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 90
      });
      hlsRef.current = hls;

      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        setIsBuffering(false);
        const rawLevels = Array.isArray(data?.levels) && data.levels.length > 0 ? data.levels : hls.levels || [];
        const byHeight = new Map();
        rawLevels.forEach((lvl, idx) => {
          const h = lvl?.height || 0;
          if (h > 0) {
            const existing = byHeight.get(h);
            if (!existing || (lvl.bitrate || 0) > (existing.bitrate || 0)) {
              byHeight.set(h, {
                index: idx,
                height: h,
                label: formatHeightLabel(h),
                bitrate: lvl.bitrate || 0
              });
            }
          }
        });
        const sortedLevels = Array.from(byHeight.values()).sort((a, b) => a.height - b.height);
        setQualityLevels(sortedLevels);

        const targetH = parseQualityHeight(preferredQualityRef.current);
        if (targetH && sortedLevels.length > 0) {
          const closest = sortedLevels.reduce((best, curr) =>
            Math.abs(curr.height - targetH) < Math.abs(best.height - targetH) ? curr : best
          );
          hls.currentLevel = closest.index;
          setSelectedLevel(closest.index);
          setActiveHeight(closest.height);
        } else {
          hls.currentLevel = -1;
          setSelectedLevel(-1);
          if (sortedLevels.length > 0) {
            setActiveHeight(sortedLevels[sortedLevels.length - 1].height);
          }
        }

        if (initialTime > 5) {
          video.currentTime = initialTime;
        }
        video.play().then(() => setIsPlaying(true)).catch(() => {
          video.muted = true;
          setIsMuted(true);
          video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels?.[data.level];
        if (lvl?.height) {
          setActiveHeight(lvl.height);
        }
      });

      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
        const tracks = Array.isArray(data?.subtitleTracks) ? data.subtitleTracks : hls.subtitleTracks || [];
        setHlsSubTracks(tracks.map((t, i) => ({ id: i, name: t.name || t.lang || `Track ${i + 1}` })));
        if (tracks.length > 0) {
          hls.subtitleTrack = 0;
          setActiveSubTrack(0);
        }
      });

      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError();
              break;
            default:
              setHasError(true);
              setErrorMessage("Streaming manifest error. Please switch servers.");
              hls.destroy();
              break;
          }
        }
      });
    } else if (isHlsUrl && video.canPlayType("application/vnd.apple.mpegurl")) {
      // Native Apple Safari HLS
      video.src = src;
      if (initialTime > 5) video.currentTime = initialTime;
      video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      // Native MP4 / WebM / CDN Video
      video.src = src;
      video.load();
      if (initialTime > 5) video.currentTime = initialTime;
      video.play().then(() => setIsPlaying(true)).catch(() => {
        video.muted = true;
        setIsMuted(true);
        video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      });
    }

    const handleLoadedMetadata = () => {
      setDuration(video.duration || 0);
      setIsBuffering(false);
      if (video.videoHeight) {
        setNativeResolution(video.videoHeight);
      }
      if (initialTime > 5) {
        video.currentTime = initialTime;
      }
    };

    const handleTimeUpdate = () => {
      const curr = video.currentTime;
      const dur = video.duration || 0;
      setCurrentTime(curr);
      setDuration(dur);

      if (onProgressRef.current && Math.abs(curr - lastSavedTime.current) > 5) {
        lastSavedTime.current = curr;
        onProgressRef.current(curr, dur);
      }
    };

    const handlePlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };

    const handlePause = () => {
      setIsPlaying(false);
    };

    const handleWaiting = () => {
      setIsBuffering(true);
    };

    const handlePlaying = () => {
      setIsBuffering(false);
      setIsPlaying(true);
    };

    const handleError = () => {
      setHasError(true);
      setIsBuffering(false);
      setIsPlaying(false);
      setErrorMessage("Video playback failed on this stream.");
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("error", handleError);

    return () => {
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("error", handleError);

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, initialTime]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch((err) => {
        console.warn("Autoplay block, unmuting requirement:", err);
        // Fallback with user interaction
        videoRef.current.muted = false;
        videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      });
    }
  };

  const handleSeek = (e) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const handleRateChange = (rate) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const handleSelectQualityLevel = (levelIdx, label) => {
    setSelectedLevel(levelIdx);
    setShowQualityMenu(false);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIdx;
      if (levelIdx >= 0) {
        const match = qualityLevels.find((q) => q.index === levelIdx);
        if (match) setActiveHeight(match.height);
      }
    }
    if (onQualityChange) {
      onQualityChange(label);
    }
  };

  useEffect(() => {
    if (!hlsRef.current || qualityLevels.length === 0) return;
    const targetH = parseQualityHeight(preferredQuality);
    if (!targetH) {
      hlsRef.current.currentLevel = -1;
      setSelectedLevel(-1);
    } else {
      const closest = qualityLevels.reduce((best, curr) =>
        Math.abs(curr.height - targetH) < Math.abs(best.height - targetH) ? curr : best
      );
      hlsRef.current.currentLevel = closest.index;
      setSelectedLevel(closest.index);
      setActiveHeight(closest.height);
    }
  }, [preferredQuality, qualityLevels]);

  const activeQualityLabel = selectedLevel === -1
    ? (activeHeight ? `Auto (${formatHeightLabel(activeHeight)})` : (nativeResolution ? formatHeightLabel(nativeResolution) : "Auto"))
    : (qualityLevels.find((q) => q.index === selectedLevel)?.label || "Auto");

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const toggleCaptions = () => {
    const next = !captionsEnabled;
    setCaptionsEnabled(next);
    if (hlsRef.current && hlsSubTracks.length > 0) {
      const target = next ? (activeSubTrack >= 0 ? activeSubTrack : 0) : -1;
      hlsRef.current.subtitleTrack = target;
      setActiveSubTrack(target);
    }
    if (videoRef.current?.textTracks) {
      for (let i = 0; i < videoRef.current.textTracks.length; i++) {
        videoRef.current.textTracks[i].mode = next && i === 0 ? "showing" : "hidden";
      }
    }
  };

  const handlePlayerKeyDown = (e) => {
    if (!videoRef.current) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const key = String(e.key || "").toLowerCase();
    if (key === " " || key === "k") {
      e.preventDefault();
      togglePlay();
    } else if (key === "f") {
      e.preventDefault();
      toggleFullscreen();
    } else if (key === "m") {
      e.preventDefault();
      toggleMute();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      videoRef.current.currentTime = Math.min(duration || videoRef.current.duration || 0, videoRef.current.currentTime + 10);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
    } else if (key === "c") {
      e.preventDefault();
      toggleCaptions();
    }
  };

  const formatTime = (secs) => {
    if (!secs || isNaN(secs)) return "00:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m < 10 ? "0" + m : m}:${s < 10 ? "0" + s : s}`;
  };

  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 2800);
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handlePlayerKeyDown}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      style={{
        width: "100%",
        height: "100%",
        background: "#000000",
        borderRadius: "10px",
        overflow: "hidden",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        userSelect: "none",
        outline: "none"
      }}
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        preload="auto"
        crossOrigin="anonymous"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          backgroundColor: "#000000",
          cursor: "pointer"
        }}
        onClick={togglePlay}
      >
        {normalizedSubTracks.map((tr, idx) => (
          <track
            key={`${tr.src}-${idx}`}
            kind="subtitles"
            label={tr.label}
            srcLang={tr.lang}
            src={tr.src}
            default={idx === 0 && captionsEnabled}
          />
        ))}
      </video>

      {/* Top Overlay Header */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          padding: "14px 20px",
          background: "linear-gradient(180deg, rgba(0,0,0,0.85) 0%, transparent 100%)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: showControls ? 1 : 0,
          transition: "opacity 0.3s ease",
          pointerEvents: showControls ? "auto" : "none"
        }}
      >
        <span style={{ fontSize: "14px", fontWeight: "700", color: "#ffffff", textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
          {title}
        </span>
        <span style={{ fontSize: "11px", fontWeight: "700", color: "#38bdf8", background: "rgba(56, 189, 248, 0.15)", padding: "3px 10px", borderRadius: "12px", border: "1px solid rgba(56, 189, 248, 0.3)" }}>
          {activeQualityLabel} • {qualityLevels.length > 0 ? "Adaptive HLS" : "Direct Cinema"}
        </span>
      </div>

      {/* Buffering Spinner */}
      {isBuffering && !hasError && (
        <div
          style={{
            position: "absolute",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            color: "#38bdf8",
            pointerEvents: "none"
          }}
        >
          <Loader2 className="animate-spin" size={44} />
          <span style={{ fontSize: "12px", fontWeight: "700", color: "#cbd5e1", textShadow: "0 2px 8px rgba(0,0,0,0.8)" }}>
            Buffering Stream...
          </span>
        </div>
      )}

      {/* Error state fallback overlay */}
      {hasError ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(0, 0, 0, 0.9)",
            backdropFilter: "blur(6px)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            textAlign: "center",
            zIndex: 10
          }}
        >
          <div style={{ fontSize: "32px", marginBottom: "8px" }}>🎬</div>
          <div style={{ color: "#ffffff", fontSize: "16px", fontWeight: "700", marginBottom: "6px" }}>
            {errorMessage || "Direct Stream Unavailable"}
          </div>
          <div style={{ color: "#94a3b8", fontSize: "13px", maxWidth: "420px", marginBottom: "16px" }}>
            Please select another server from <b>Server 1 to Server 10</b> above for guaranteed playback.
          </div>
          {onSwitchServer && (
            <button
              onClick={onSwitchServer}
              style={{
                background: "#eab308",
                color: "#0f172a",
                fontWeight: "700",
                fontSize: "13px",
                padding: "8px 18px",
                borderRadius: "6px",
                border: "none",
                cursor: "pointer"
              }}
            >
              Switch to Next Server
            </button>
          )}
        </div>
      ) : !isPlaying && !isBuffering && (
        <div
          onClick={togglePlay}
          style={{
            position: "absolute",
            width: "72px",
            height: "72px",
            borderRadius: "50%",
            background: "rgba(14, 165, 233, 0.9)",
            border: "2px solid #38bdf8",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            boxShadow: "0 0 35px rgba(56, 189, 248, 0.8)",
            transition: "transform 0.2s"
          }}
          onMouseEnter={(e) => e.currentTarget.style.transform = "scale(1.1)"}
          onMouseLeave={(e) => e.currentTarget.style.transform = "scale(1)"}
        >
          <Play size={32} fill="#ffffff" color="#ffffff" style={{ marginLeft: "4px" }} />
        </div>
      )}

      {/* Bottom Cineverse Control Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          padding: "16px 20px 12px",
          background: "linear-gradient(0deg, rgba(4, 12, 26, 0.96) 0%, rgba(4, 12, 26, 0.7) 70%, transparent 100%)",
          opacity: showControls ? 1 : 0,
          transition: "opacity 0.3s ease",
          pointerEvents: showControls ? "auto" : "none",
          display: "flex",
          flexDirection: "column",
          gap: "8px"
        }}
      >
        {/* Progress Scrubber */}
        <input
          type="range"
          min="0"
          max={duration || 100}
          value={currentTime}
          onChange={handleSeek}
          style={{
            width: "100%",
            height: "5px",
            borderRadius: "3px",
            accentColor: "#38bdf8",
            cursor: "pointer",
            background: "rgba(255,255,255,0.2)"
          }}
        />

        {/* Buttons Row */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {/* Left Controls: Play/Pause, Volume, Time */}
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <button
              onClick={togglePlay}
              style={{ background: "none", border: "none", color: "#ffffff", cursor: "pointer", display: "flex", alignItems: "center" }}
            >
              {isPlaying ? <Pause size={20} /> : <Play size={20} fill="#ffffff" />}
            </button>

            {/* Volume */}
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                onClick={toggleMute}
                style={{ background: "none", border: "none", color: "#ffffff", cursor: "pointer", display: "flex", alignItems: "center" }}
              >
                {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                style={{ width: "65px", height: "4px", accentColor: "#38bdf8", cursor: "pointer" }}
              />
            </div>

            {/* Time Display */}
            <span style={{ fontSize: "12px", color: "#cbd5e1", fontWeight: "600" }}>
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Right Controls: Captions, Quality Selector, Speed Selector & Fullscreen */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", position: "relative" }}>
            {(normalizedSubTracks.length > 0 || hlsSubTracks.length > 0) && (
              <button
                type="button"
                onClick={toggleCaptions}
                title="Toggle Subtitles (Shortcut: C)"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  background: captionsEnabled ? "rgba(56, 189, 248, 0.25)" : "rgba(255,255,255,0.1)",
                  color: captionsEnabled ? "#38bdf8" : "#cbd5e1",
                  border: captionsEnabled ? "1px solid rgba(56, 189, 248, 0.5)" : "1px solid rgba(255,255,255,0.2)",
                  borderRadius: "4px",
                  padding: "3px 7px",
                  fontSize: "11px",
                  fontWeight: "700",
                  cursor: "pointer"
                }}
              >
                <Subtitles size={12} />
                <span>CC</span>
              </button>
            )}
            {/* Quality Menu */}
            <div style={{ position: "relative" }}>
              <button
                type="button"
                onClick={() => setShowQualityMenu((prev) => !prev)}
                title="Change video quality (144p to 1080p / Auto)"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  background: showQualityMenu ? "#0284c7" : "rgba(255,255,255,0.12)",
                  color: "#f8fafc",
                  border: "1px solid rgba(56, 189, 248, 0.35)",
                  borderRadius: "4px",
                  padding: "3px 8px",
                  fontSize: "11px",
                  fontWeight: "700",
                  cursor: "pointer"
                }}
              >
                <SlidersHorizontal size={12} />
                <span>{selectedLevel === -1 ? "Auto" : activeQualityLabel}</span>
              </button>

              {showQualityMenu && (
                <div
                  style={{
                    position: "absolute",
                    bottom: "calc(100% + 8px)",
                    right: 0,
                    minWidth: "128px",
                    background: "rgba(6, 15, 32, 0.96)",
                    border: "1px solid rgba(56, 189, 248, 0.3)",
                    borderRadius: "8px",
                    padding: "4px",
                    boxShadow: "0 10px 28px rgba(0, 0, 0, 0.85)",
                    zIndex: 25,
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px"
                  }}
                >
                  {qualityLevels.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectQualityLevel(-1, "Auto")}
                        style={{
                          textAlign: "left",
                          padding: "5px 9px",
                          fontSize: "11.5px",
                          fontWeight: "700",
                          borderRadius: "5px",
                          border: "none",
                          cursor: "pointer",
                          background: selectedLevel === -1 ? "#0284c7" : "transparent",
                          color: selectedLevel === -1 ? "#ffffff" : "#cbd5e1"
                        }}
                      >
                        Auto {activeHeight ? `(${formatHeightLabel(activeHeight)})` : ""}
                      </button>
                      {qualityLevels.map((lvl) => (
                        <button
                          key={lvl.index}
                          type="button"
                          onClick={() => handleSelectQualityLevel(lvl.index, lvl.label)}
                          style={{
                            textAlign: "left",
                            padding: "5px 9px",
                            fontSize: "11.5px",
                            fontWeight: "700",
                            borderRadius: "5px",
                            border: "none",
                            cursor: "pointer",
                            background: selectedLevel === lvl.index ? "#0284c7" : "transparent",
                            color: selectedLevel === lvl.index ? "#ffffff" : "#cbd5e1",
                            display: "flex",
                            justifyContent: "space-between"
                          }}
                        >
                          <span>{lvl.label}</span>
                          <span style={{ fontSize: "10px", opacity: 0.75 }}>
                            {lvl.height <= 360 ? "Saver" : lvl.height >= 1080 ? "HD+" : "SD"}
                          </span>
                        </button>
                      ))}
                    </>
                  ) : (
                    <div style={{ padding: "6px 8px", fontSize: "11px", color: "#94a3b8" }}>
                      Single file ({nativeResolution ? formatHeightLabel(nativeResolution) : "Original"})
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Speed Pills */}
            <div style={{ display: "flex", gap: "4px" }}>
              {[1, 1.25, 1.5].map((rate) => (
                <button
                  key={rate}
                  onClick={() => handleRateChange(rate)}
                  style={{
                    background: playbackRate === rate ? "#38bdf8" : "rgba(255,255,255,0.1)",
                    color: playbackRate === rate ? "#041226" : "#cbd5e1",
                    border: "none",
                    borderRadius: "4px",
                    padding: "2px 8px",
                    fontSize: "11px",
                    fontWeight: "700",
                    cursor: "pointer"
                  }}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <button
              onClick={toggleFullscreen}
              style={{ background: "none", border: "none", color: "#ffffff", cursor: "pointer", display: "flex", alignItems: "center" }}
              title="Fullscreen"
            >
              <Maximize size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
