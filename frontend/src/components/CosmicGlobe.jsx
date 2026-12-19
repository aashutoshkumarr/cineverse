import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/**
 * Generates vertices and deduplicated edges for a subdivided geodesic icosphere.
 */
function createGeodesicMesh() {
  const t = (1 + Math.sqrt(5)) / 2;
  const rawVerts = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
  ];

  const normalize = ([x, y, z]) => {
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
  };

  const verts = rawVerts.map(normalize);
  const baseFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];

  const midCache = new Map();
  const getMid = (i1, i2) => {
    const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
    if (midCache.has(key)) return midCache.get(key);
    const [x1, y1, z1] = verts[i1];
    const [x2, y2, z2] = verts[i2];
    const idx = verts.length;
    verts.push(normalize([(x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2]));
    midCache.set(key, idx);
    return idx;
  };

  const faces = [];
  for (const [a, b, c] of baseFaces) {
    const ab = getMid(a, b);
    const bc = getMid(b, c);
    const ca = getMid(c, a);
    faces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }

  const edgeSet = new Set();
  const edges = [];
  const addEdge = (i, j) => {
    const key = i < j ? `${i}_${j}` : `${j}_${i}`;
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push([i, j]);
    }
  };

  for (const [a, b, c] of faces) {
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }

  return { verts, edges };
}

const MESH = createGeodesicMesh();
const STAR_SPECKS = [
  [-1.25, -0.78], [1.18, -0.95], [1.32, -0.22], [-1.36, 0.25],
  [0.95, 1.12], [-0.88, 1.15], [0.22, -1.28], [-0.42, -1.22],
  [1.26, 0.68], [-1.18, -0.18], [0.65, -1.16], [-0.72, 0.72]
];

export default function CosmicGlobe({ className = "", showToggle = true }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const angleRef = useRef(0.35);

  const [isPaused, setIsPaused] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => {
      if (e.matches) setIsPaused(true);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = null;
    let isVisible = true;
    let lastTime = performance.now();

    const drawScene = (rotY) => {
      const rect = container.getBoundingClientRect();
      const size = Math.max(220, Math.min(rect.width || 420, rect.height || 420));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const radius = size * 0.34;
      const tiltX = 0.34;
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);

      // 1. Soft translucent core aura matching reference globe
      const grad = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.2, radius * 0.1, cx, cy, radius * 1.15);
      grad.addColorStop(0, "rgba(45, 212, 191, 0.22)");
      grad.addColorStop(0.6, "rgba(56, 189, 248, 0.08)");
      grad.addColorStop(1, "rgba(4, 18, 38, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // 2. Ambient geodesic flecks around orbit
      for (const [sx, sy] of STAR_SPECKS) {
        ctx.fillStyle = "rgba(94, 234, 212, 0.55)";
        ctx.fillRect(cx + sx * radius, cy + sy * radius, 2.5, 2.5);
      }

      // 3. Outer thin orbital rings (teal & warm gold accent)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.strokeStyle = "rgba(45, 212, 191, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.24, radius * 1.06, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(0.46);
      ctx.strokeStyle = "rgba(250, 204, 21, 0.42)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.32, radius * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 4. Project 3D vertices
      const projected = MESH.verts.map(([vx, vy, vz]) => {
        const x1 = vx * cosY - vz * sinY;
        const z1 = vx * sinY + vz * cosY;
        const y2 = vy * cosX - z1 * sinX;
        const z2 = vy * sinX + z1 * cosX;
        const fov = 2.8;
        const scale = fov / (fov - z2 * 0.55);
        return {
          x: cx + x1 * radius * scale,
          y: cy + y2 * radius * scale,
          z: z2
        };
      });

      // 5. Depth-sorted wireframe mesh edges
      const sortedEdges = MESH.edges
        .map(([i, j]) => ({
          a: projected[i],
          b: projected[j],
          depth: (projected[i].z + projected[j].z) / 2
        }))
        .sort((e1, e2) => e1.depth - e2.depth);

      for (const edge of sortedEdges) {
        const alpha = 0.14 + Math.max(0, (edge.depth + 1) / 2) * 0.58;
        ctx.strokeStyle = edge.depth > 0.15
          ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
          : `rgba(45, 212, 191, ${alpha.toFixed(3)})`;
        ctx.lineWidth = edge.depth > 0.2 ? 1.25 : 0.85;
        ctx.beginPath();
        ctx.moveTo(edge.a.x, edge.a.y);
        ctx.lineTo(edge.b.x, edge.b.y);
        ctx.stroke();
      }

      // 6. Glowing front vertex squares
      for (const p of projected) {
        if (p.z > 0.05) {
          const alpha = 0.35 + ((p.z + 1) / 2) * 0.55;
          ctx.fillStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
          ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
      }
    };

    const tick = (now) => {
      rafId = null;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!isPaused && isVisible && !document.hidden) {
        angleRef.current += dt * 0.32;
        drawScene(angleRef.current);
        rafId = requestAnimationFrame(tick);
      }
    };

    drawScene(angleRef.current);

    let observer;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
          if (isVisible && !isPaused && !document.hidden && !rafId) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(tick);
          } else if (!isVisible && rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    const handleVisibility = () => {
      if (!document.hidden && isVisible && !isPaused && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    if (!isPaused) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isPaused]);

  return (
    <>
      <div
        ref={containerRef}
        className={`hero-globe-wrap ${className}`}
        aria-hidden="true"
      >
        <canvas ref={canvasRef} className="hero-globe-canvas" />
      </div>

      {showToggle && (
        <button
          type="button"
          className="hero-globe-toggle"
          onClick={() => setIsPaused((prev) => !prev)}
          title={isPaused ? "Resume 3D globe rotation" : "Pause 3D globe rotation"}
        >
          {isPaused ? <Play size={12} /> : <Pause size={12} />}
          <span>{isPaused ? "Rotate globe" : "Pause globe"}</span>
        </button>
      )}
    </>
  );
}
