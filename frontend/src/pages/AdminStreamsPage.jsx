import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  fetchRegisteredStreams,
  registerAuthorizedStream,
  deleteAuthorizedStream,
  checkStreamsHealth
} from "../services/api";
import { Shield, Plus, Trash2, Activity, Play, CheckCircle2, AlertTriangle, RefreshCw, KeyRound } from "lucide-react";

const SAMPLE_DEMO_STREAM = {
  tmdb_id: "550",
  title: "Fight Club (Open Multi-Bitrate HLS Demo)",
  playback_type: "hls",
  playback_url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  subtitles: "",
  source_provider: "Mux Open Test CDN",
  license_type: "open_demo_cc",
  license_expires_at: ""
};

export default function AdminStreamsPage() {
  const [adminKey, setAdminKey] = useState(() => {
    try {
      return sessionStorage.getItem("cineverse_admin_key") || "";
    } catch (_) {
      return "";
    }
  });
  const [streams, setStreams] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [form, setForm] = useState({
    tmdb_id: "",
    title: "",
    playback_type: "hls",
    playback_url: "",
    subtitles: "",
    source_provider: "Cloudflare Stream",
    license_type: "owned_or_authorized",
    license_expires_at: ""
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchRegisteredStreams();
      setStreams(Array.isArray(res?.streams) ? res.streams : []);
      if (res?.error) {
        setFeedback({ type: "warn", text: `Stream API offline or waking up (${res.error})` });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAdminKeyChange = (val) => {
    setAdminKey(val);
    try {
      sessionStorage.setItem("cineverse_admin_key", val);
    } catch (_) {}
  };

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await checkStreamsHealth();
      setHealth(res);
      setFeedback({
        type: "success",
        text: `Health probe complete: ${res.available_count}/${res.checked} mirrors reachable • ${res.registered_streams_count ?? streams.length} registered CDN streams`
      });
    } catch (err) {
      setFeedback({ type: "error", text: `Health probe failed: ${err?.message || "Server unavailable"}` });
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.tmdb_id || !form.title || !form.playback_url) {
      setFeedback({ type: "error", text: "TMDB ID, Title, and HTTPS Playback URL are required." });
      return;
    }
    setSubmitting(true);
    setFeedback({ type: "", text: "" });
    try {
      const res = await registerAuthorizedStream(
        {
          tmdb_id: Number(form.tmdb_id),
          title: form.title.trim(),
          playback_type: form.playback_type,
          playback_url: form.playback_url.trim(),
          subtitles: form.subtitles.trim() || null,
          source_provider: form.source_provider.trim() || "Custom CDN",
          license_type: form.license_type.trim() || "owned_or_authorized",
          license_expires_at: form.license_expires_at.trim() || null,
          is_available: 1
        },
        adminKey
      );
      setFeedback({ type: "success", text: res.message || "Authorized stream saved." });
      setForm({
        tmdb_id: "",
        title: "",
        playback_type: "hls",
        playback_url: "",
        subtitles: "",
        source_provider: "Cloudflare Stream",
        license_type: "owned_or_authorized",
        license_expires_at: ""
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Failed to register stream" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (tmdbId) => {
    setFeedback({ type: "", text: "" });
    try {
      await deleteAuthorizedStream(tmdbId, adminKey);
      setFeedback({ type: "success", text: `Removed stream for TMDB ID ${tmdbId}` });
      await loadData();
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Delete failed" });
    }
  };

  return (
    <div className="container" style={{ paddingTop: "28px", paddingBottom: "80px", maxWidth: "1100px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "22px" }}>
        <div>
          <h1 style={{ fontSize: "26px", fontWeight: "900", color: "#ffffff", display: "flex", alignItems: "center", gap: "10px", margin: 0 }}>
            <Shield size={24} color="#38bdf8" /> Authorized Stream Manager
          </h1>
          <p style={{ color: "#94a3b8", fontSize: "13px", marginTop: "6px" }}>
            Register owned/licensed HLS (.m3u8) or MP4 CDN streams with Native 144p–4K player controls, subtitles &amp; license expiry tracking.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={handleCheckHealth}
            disabled={checkingHealth}
            className="btn-secondary"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 14px", fontSize: "13px" }}
          >
            <Activity size={15} color="#38bdf8" />
            <span>{checkingHealth ? "Probing..." : "Check Stream Health"}</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="btn-secondary"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 14px", fontSize: "13px" }}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {feedback.text && (
        <div
          style={{
            marginBottom: "18px",
            padding: "12px 16px",
            borderRadius: "10px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontSize: "13px",
            fontWeight: "600",
            background:
              feedback.type === "error"
                ? "rgba(239, 68, 68, 0.14)"
                : feedback.type === "warn"
                ? "rgba(245, 158, 11, 0.14)"
                : "rgba(34, 197, 94, 0.14)",
            border:
              feedback.type === "error"
                ? "1px solid rgba(239, 68, 68, 0.45)"
                : feedback.type === "warn"
                ? "1px solid rgba(245, 158, 11, 0.45)"
                : "1px solid rgba(34, 197, 94, 0.45)",
            color:
              feedback.type === "error" ? "#fca5a5" : feedback.type === "warn" ? "#fde68a" : "#86efac"
          }}
        >
          {feedback.type === "success" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Admin Auth + Register Form */}
      <form
        onSubmit={handleSubmit}
        style={{
          background: "rgba(10, 20, 38, 0.92)",
          border: "1px solid rgba(56, 189, 248, 0.24)",
          borderRadius: "14px",
          padding: "20px",
          marginBottom: "24px"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "16px" }}>
          <h2 style={{ fontSize: "16px", fontWeight: "800", color: "#f8fafc", margin: 0 }}>
            Register / Update Authorized Stream
          </h2>
          <button
            type="button"
            onClick={() => setForm(SAMPLE_DEMO_STREAM)}
            style={{
              background: "rgba(56, 189, 248, 0.14)",
              color: "#38bdf8",
              border: "1px solid rgba(56, 189, 248, 0.35)",
              borderRadius: "7px",
              padding: "5px 12px",
              fontSize: "12px",
              fontWeight: "700",
              cursor: "pointer"
            }}
          >
            Fill Open 1080p HLS Demo (Mux CC)
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              <KeyRound size={11} style={{ verticalAlign: "middle", marginRight: "4px" }} />
              ADMIN API KEY (`X-Admin-Key`)
            </label>
            <input
              type="password"
              value={adminKey}
              onChange={(e) => handleAdminKeyChange(e.target.value)}
              placeholder="Enter backend ADMIN_API_KEY"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              TMDB ID *
            </label>
            <input
              type="number"
              required
              value={form.tmdb_id}
              onChange={(e) => setForm({ ...form, tmdb_id: e.target.value })}
              placeholder="e.g. 550"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              TITLE *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Movie or Series title"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              PLAYBACK TYPE
            </label>
            <select
              value={form.playback_type}
              onChange={(e) => setForm({ ...form, playback_type: e.target.value })}
              style={inputStyle}
            >
              <option value="hls">HLS (.m3u8 Adaptive 144p–4K)</option>
              <option value="mp4">Direct MP4 / CDN</option>
              <option value="cloudflare">Cloudflare Stream</option>
              <option value="bunny">Bunny Stream</option>
              <option value="s3">AWS S3 / CloudFront</option>
            </select>
          </div>

          <div style={{ gridColumn: "1 / -1" }}>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              HTTPS PLAYBACK URL * (SSRF-protected)
            </label>
            <input
              type="url"
              required
              value={form.playback_url}
              onChange={(e) => setForm({ ...form, playback_url: e.target.value })}
              placeholder="https://cdn.example.com/movies/master.m3u8"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              SUBTITLES URL (.vtt HTTPS optional)
            </label>
            <input
              type="url"
              value={form.subtitles}
              onChange={(e) => setForm({ ...form, subtitles: e.target.value })}
              placeholder="https://cdn.example.com/subs/en.vtt"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              SOURCE PROVIDER
            </label>
            <input
              type="text"
              value={form.source_provider}
              onChange={(e) => setForm({ ...form, source_provider: e.target.value })}
              placeholder="Cloudflare Stream / Bunny CDN"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              LICENSE TYPE
            </label>
            <input
              type="text"
              value={form.license_type}
              onChange={(e) => setForm({ ...form, license_type: e.target.value })}
              placeholder="owned_or_authorized / public_domain"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11.5px", color: "#94a3b8", fontWeight: "700", marginBottom: "5px" }}>
              LICENSE EXPIRES AT (ISO optional)
            </label>
            <input
              type="date"
              value={form.license_expires_at}
              onChange={(e) => setForm({ ...form, license_expires_at: e.target.value })}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ marginTop: "16px", display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary"
            style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "10px 20px", fontSize: "14px" }}
          >
            <Plus size={16} />
            <span>{submitting ? "Registering..." : "Register Authorized Stream"}</span>
          </button>
        </div>
      </form>

      {/* Health Probe Summary */}
      {health && (
        <div
          style={{
            background: "rgba(15, 23, 42, 0.85)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "12px",
            padding: "16px",
            marginBottom: "24px"
          }}
        >
          <h3 style={{ fontSize: "14px", fontWeight: "800", color: "#e2e8f0", marginBottom: "10px" }}>
            Live Source Health ({health.available_count}/{health.checked} Active)
          </h3>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {(health.mirrors || []).map((m) => (
              <span
                key={m.id}
                style={{
                  padding: "5px 10px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: "700",
                  background: m.available ? "rgba(34, 197, 94, 0.14)" : "rgba(239, 68, 68, 0.14)",
                  color: m.available ? "#86efac" : "#fca5a5",
                  border: m.available ? "1px solid rgba(34, 197, 94, 0.35)" : "1px solid rgba(239, 68, 68, 0.35)"
                }}
              >
                {m.name} ({m.id}): {m.available ? `UP (${m.status_code})` : `DOWN (${m.status_code || "err"})`}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Registered Streams Inventory */}
      <div
        style={{
          background: "rgba(10, 20, 38, 0.92)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: "14px",
          padding: "20px"
        }}
      >
        <h2 style={{ fontSize: "16px", fontWeight: "800", color: "#f8fafc", marginBottom: "14px" }}>
          Registered Authorized Streams ({streams.length})
        </h2>

        {loading ? (
          <div style={{ color: "#94a3b8", fontSize: "13px", padding: "20px 0" }}>Loading registered streams...</div>
        ) : streams.length === 0 ? (
          <div style={{ color: "#94a3b8", fontSize: "13px", padding: "16px 0" }}>
            No custom HLS/MP4 streams registered yet. Use the form above (requires backend `ADMIN_API_KEY`) to attach a hosted `.m3u8` stream to any title.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {streams.map((st) => (
              <div
                key={st.tmdb_id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "12px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background: "rgba(15, 23, 42, 0.85)",
                  border: "1px solid rgba(255,255,255,0.08)"
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: "14px", fontWeight: "800", color: "#ffffff" }}>
                    {st.title} <span style={{ color: "#38bdf8", fontSize: "12px" }}>#{st.tmdb_id}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "3px", wordBreak: "break-all" }}>
                    {(st.playback_type || "hls").toUpperCase()} • {st.source_provider || "CDN"} • License: {st.license_type || "authorized"}
                    {st.license_expires_at ? ` (Exp: ${st.license_expires_at})` : ""}
                  </div>
                  <div style={{ fontSize: "11.5px", color: "#64748b", marginTop: "2px", wordBreak: "break-all" }}>
                    {st.playback_url}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <Link
                    to={`/watch/${st.tmdb_id}?watch=1`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "6px 12px",
                      borderRadius: "7px",
                      fontSize: "12px",
                      fontWeight: "700",
                      background: "#0284c7",
                      color: "#ffffff",
                      textDecoration: "none"
                    }}
                  >
                    <Play size={13} /> Test Stream
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(st.tmdb_id)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      padding: "6px 10px",
                      borderRadius: "7px",
                      fontSize: "12px",
                      fontWeight: "700",
                      background: "rgba(239, 68, 68, 0.14)",
                      color: "#fca5a5",
                      border: "1px solid rgba(239, 68, 68, 0.35)",
                      cursor: "pointer"
                    }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle = {
  width: "100%",
  background: "#0f172a",
  color: "#f8fafc",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: "8px",
  padding: "8px 11px",
  fontSize: "13px",
  outline: "none",
  boxSizing: "border-box"
};
