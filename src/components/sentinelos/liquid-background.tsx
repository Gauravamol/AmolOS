"use client";

import { useEffect, useRef } from "react";

/**
 * AmolOS Liquid Background — a 7-layer elegant security simulation.
 *
 * Layer 1: Ultra-slow moving world map particles (dotted continents)
 * Layer 2: Animated network routes flowing between continents
 * Layer 3: Threat detection visualization (soft pulses at nodes)
 * Layer 4: Real-time packet streams (dots traveling along routes)
 * Layer 5: Digital security shield pulses (expanding concentric rings)
 * Layer 6: Soft scanning waves (horizontal gradient sweeps)
 * Layer 7: Intelligent AI defense activity (mouse-reactive particle clusters)
 *
 * Aesthetic: monochromatic, subtle, organic. "Apple built a cybersecurity OS."
 * Performance: single canvas, requestAnimationFrame, GPU transforms, capped DPR.
 */
export function LiquidBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio, 2);
    let w = 0;
    let h = 0;
    let raf = 0;
    let frame = 0;

    // Pointer state for mouse reactivity (Layer 7 + parallax)
    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };

    // ---------- Resize ----------
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initLayers();
    };

    // ---------- Layer data ----------
    // Continental node positions (normalized 0-1, mapped to viewport)
    // These represent major internet exchange / datacenter regions.
    const NODES = [
      { x: 0.22, y: 0.35, label: "NA-West", size: 3 },   // North America West
      { x: 0.30, y: 0.38, label: "NA-East", size: 3.5 }, // North America East
      { x: 0.49, y: 0.30, label: "EU-West", size: 3 },   // Europe West
      { x: 0.55, y: 0.32, label: "EU-East", size: 2.5 }, // Europe East
      { x: 0.68, y: 0.45, label: "Asia", size: 3 },      // South/ East Asia
      { x: 0.78, y: 0.38, label: "JP", size: 2.5 },      // Japan
      { x: 0.82, y: 0.62, label: "AU", size: 2 },        // Australia
      { x: 0.52, y: 0.58, label: "AF", size: 2 },        // Africa
      { x: 0.35, y: 0.65, label: "SA", size: 2.5 },      // South America
      { x: 0.60, y: 0.52, label: "ME", size: 2 },        // Middle East
    ];

    // Network routes (pairs of node indices — great-circle-ish arcs)
    const ROUTES: [number, number][] = [
      [0, 2], [1, 2], [1, 3], [2, 3], [3, 4], [4, 5],
      [5, 6], [2, 8], [1, 8], [4, 7], [3, 9], [4, 9], [0, 1], [5, 4],
    ];

    // World map dot grid (sparse representation of continents)
    // Generated from a simple landmass mask — deterministic, no external asset.
    let mapDots: { x: number; y: number; r: number }[] = [];

    // Packets traveling along routes
    let packets: { route: number; t: number; speed: number }[] = [];

    // Shield pulse rings
    let shields: { x: number; y: number; r: number; maxR: number; alpha: number }[] = [];

    // Threat detection pulses at nodes
    let threats: { nodeIdx: number; r: number; maxR: number; alpha: number }[] = [];

    function initLayers() {
      // Generate a sparse world-map dot field using a landmass heuristic.
      // We place dots in regions that roughly correspond to continents.
      mapDots = [];
      const regions = [
        // [cx, cy, rx, ry] continent ellipses (normalized)
        [0.24, 0.32, 0.10, 0.12], // North America
        [0.32, 0.62, 0.06, 0.14], // South America
        [0.50, 0.30, 0.08, 0.10], // Europe
        [0.54, 0.55, 0.07, 0.14], // Africa
        [0.68, 0.40, 0.14, 0.12], // Asia
        [0.80, 0.62, 0.05, 0.06], // Australia
        [0.58, 0.50, 0.06, 0.05], // Middle East
      ];
      for (const [cx, cy, rx, ry] of regions) {
        const count = Math.floor((rx * ry * w * h) / 4000);
        for (let i = 0; i < count; i++) {
          // uniform in ellipse
          const angle = Math.random() * Math.PI * 2;
          const rad = Math.sqrt(Math.random());
          const x = (cx + Math.cos(angle) * rx * rad) * w;
          const y = (cy + Math.sin(angle) * ry * rad) * h;
          mapDots.push({ x, y, r: 0.6 + Math.random() * 0.8 });
        }
      }

      // Seed packets
      packets = ROUTES.map((_, i) => ({
        route: i,
        t: Math.random(),
        speed: 0.0008 + Math.random() * 0.0012,
      }));
    }

    // ---------- Quadratic bezier point for arc routes ----------
    function arcPoint(a: number, b: number, t: number): { x: number; y: number; cx: number; cy: number } {
      const ax = NODES[a].x * w;
      const ay = NODES[a].y * h;
      const bx = NODES[b].x * w;
      const by = NODES[b].y * h;
      // control point: midpoint lifted perpendicular for a gentle curve
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy);
      const lift = Math.min(dist * 0.2, 80);
      const perpX = -dy / dist;
      const perpY = dx / dist;
      const cx = mx + perpX * lift;
      const cy = my + perpY * lift;
      // quadratic bezier
      const u = 1 - t;
      const x = u * u * ax + 2 * u * t * cx + t * t * bx;
      const y = u * u * ay + 2 * u * t * cy + t * t * by;
      return { x, y, cx, cy };
    }

    // ---------- Main render loop ----------
    function render() {
      raf = requestAnimationFrame(render);
      if (prefersReduced) {
        drawStatic();
        return;
      }
      frame++;

      // Smooth pointer interpolation (inertia)
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;

      ctx.clearRect(0, 0, w, h);

      // Parallax offset based on pointer (subtle depth)
      const px = (pointer.x - 0.5) * 20;
      const py = (pointer.y - 0.5) * 20;

      // ===== LAYER 6: Soft scanning waves (horizontal gradient sweep) =====
      const waveY = ((frame * 0.3) % (h + 200)) - 100;
      const waveGrad = ctx.createLinearGradient(0, waveY - 150, 0, waveY + 150);
      waveGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      waveGrad.addColorStop(0.5, "rgba(120, 140, 180, 0.015)");
      waveGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = waveGrad;
      ctx.fillRect(0, waveY - 150, w, 300);

      // ===== LAYER 1: World map particles (ultra-slow drift) =====
      const drift = Math.sin(frame * 0.0003) * 3;
      ctx.save();
      ctx.translate(px * 0.3 + drift, py * 0.3);
      for (const d of mapDots) {
        const opacity = 0.04 + Math.sin(frame * 0.005 + d.x * 0.01) * 0.015;
        ctx.fillStyle = `rgba(180, 190, 210, ${opacity})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ===== LAYER 2: Network routes (thin gradient arcs) =====
      ctx.save();
      ctx.translate(px * 0.5, py * 0.5);
      for (let i = 0; i < ROUTES.length; i++) {
        const [a, b] = ROUTES[i];
        const p = arcPoint(a, b, 0.5);
        const ax = NODES[a].x * w;
        const ay = NODES[a].y * h;
        const bx = NODES[b].x * w;
        const by = NODES[b].y * h;
        const grad = ctx.createLinearGradient(ax, ay, bx, by);
        grad.addColorStop(0, "rgba(120, 140, 180, 0.01)");
        grad.addColorStop(0.5, "rgba(140, 160, 200, 0.06)");
        grad.addColorStop(1, "rgba(120, 140, 180, 0.01)");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(p.cx, p.cy, bx, by);
        ctx.stroke();
      }
      ctx.restore();

      // ===== LAYER 4: Packet streams (dots traveling along routes) =====
      ctx.save();
      ctx.translate(px * 0.5, py * 0.5);
      for (const pkt of packets) {
        pkt.t += pkt.speed;
        if (pkt.t > 1) pkt.t = 0;
        const [a, b] = ROUTES[pkt.route];
        const p = arcPoint(a, b, pkt.t);
        // Soft glowing packet
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 6);
        glow.addColorStop(0, "rgba(160, 180, 220, 0.4)");
        glow.addColorStop(0.5, "rgba(120, 140, 180, 0.15)");
        glow.addColorStop(1, "rgba(120, 140, 180, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(200, 215, 240, 0.5)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ===== LAYER 3: Threat detection pulses at nodes =====
      // Spawn a threat pulse at a random node every ~2s
      if (frame % 120 === 0) {
        const nodeIdx = Math.floor(Math.random() * NODES.length);
        threats.push({ nodeIdx, r: 0, maxR: 30 + Math.random() * 20, alpha: 0.35 });
      }
      ctx.save();
      ctx.translate(px * 0.5, py * 0.5);
      threats = threats.filter((t) => {
        t.r += 0.4;
        t.alpha *= 0.985;
        if (t.r > t.maxR || t.alpha < 0.01) return false;
        const n = NODES[t.nodeIdx];
        const x = n.x * w;
        const y = n.y * h;
        ctx.strokeStyle = `rgba(200, 140, 140, ${t.alpha})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(x, y, t.r, 0, Math.PI * 2);
        ctx.stroke();
        return true;
      });
      ctx.restore();

      // ===== Nodes (drawn on top of routes) =====
      ctx.save();
      ctx.translate(px * 0.5, py * 0.5);
      for (const n of NODES) {
        const x = n.x * w;
        const y = n.y * h;
        const breathe = 0.5 + Math.sin(frame * 0.01 + n.x * 5) * 0.2;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 12);
        glow.addColorStop(0, `rgba(180, 200, 230, ${0.15 * breathe})`);
        glow.addColorStop(1, "rgba(180, 200, 230, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(200, 215, 240, ${0.4 + breathe * 0.2})`;
        ctx.beginPath();
        ctx.arc(x, y, n.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ===== LAYER 5: Digital security shield pulses (concentric rings from center) =====
      if (frame % 240 === 0) {
        shields.push({ x: w / 2, y: h / 2, r: 0, maxR: Math.max(w, h) * 0.7, alpha: 0.08 });
      }
      ctx.save();
      shields = shields.filter((s) => {
        s.r += 1.2;
        s.alpha *= 0.997;
        if (s.r > s.maxR || s.alpha < 0.002) return false;
        ctx.strokeStyle = `rgba(140, 160, 200, ${s.alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.stroke();
        return true;
      });
      ctx.restore();

      // ===== LAYER 7: AI defense activity (mouse-reactive particle clusters) =====
      const mx = pointer.x * w;
      const my = pointer.y * h;
      ctx.save();
      for (let i = 0; i < 12; i++) {
        const angle = (frame * 0.008 + i * (Math.PI * 2 / 12));
        const radius = 80 + Math.sin(frame * 0.02 + i) * 30;
        const x = mx + Math.cos(angle) * radius;
        const y = my + Math.sin(angle) * radius;
        const opacity = 0.04 + Math.sin(frame * 0.03 + i) * 0.02;
        ctx.fillStyle = `rgba(150, 170, 210, ${opacity})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ===== Ambient vignette for depth =====
      const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.8);
      vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
      vignette.addColorStop(1, "rgba(0, 0, 0, 0.4)");
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
    }

    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
      // Just the map dots + routes, no animation
      for (const d of mapDots) {
        ctx.fillStyle = "rgba(180, 190, 210, 0.04)";
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [a, b] of ROUTES) {
        const p = arcPoint(a, b, 0.5);
        ctx.strokeStyle = "rgba(140, 160, 200, 0.04)";
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(NODES[a].x * w, NODES[a].y * h);
        ctx.quadraticCurveTo(p.cx, p.cy, NODES[b].x * w, NODES[b].y * h);
        ctx.stroke();
      }
    }

    // ---------- Pointer tracking ----------
    const onPointer = (e: PointerEvent) => {
      pointer.tx = e.clientX / w;
      pointer.ty = e.clientY / h;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    // ---------- Visibility (pause when hidden for battery/perf) ----------
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        raf = requestAnimationFrame(render);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    resize();
    window.addEventListener("resize", resize);
    render();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="fixed inset-0 -z-10 pointer-events-none gpu"
    />
  );
}
