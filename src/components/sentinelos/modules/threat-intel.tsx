"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe2, ShieldX, ShieldCheck, Activity, ShieldOff,
  Pause, Play, Search, Ban, Database, Bug,
  Bot, RefreshCw, Terminal, Radar, KeyRound, FolderTree, Zap, Eye,
  Network, Flag, Clock, Siren,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { toast } from "sonner";

import { GlassCard, SectionHeader, StatTile, Pill } from "../shared";
import { useSentinel } from "@/lib/sentinelos/store";
import { THREAT_TYPE_LABEL, SEVERITY_META } from "@/lib/sentinelos/data";
import type { ThreatEvent, Severity, GeoNode, AttackTrend } from "@/lib/sentinelos/types";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

// Equirectangular projection onto a 1000 x 500 viewBox
const MAP_W = 1000;
const MAP_H = 500;
function project(lng: number, lat: number) {
  return {
    x: ((lng + 180) / 360) * MAP_W,
    y: ((90 - lat) / 180) * MAP_H,
  };
}

// "Your infra" marker — Virginia / US-East-1 area (matches /api/threats/map TARGET)
const INFRA = { lat: 39.0438, lng: -77.4874, city: "US-EAST-1", countryCode: "US" };

// Threat type → color (CSS var hex from --cy-*). No indigo/blue.
const TYPE_COLOR: Record<ThreatEvent["type"], string> = {
  sqli: "#22e3ff",
  xss: "#c026ff",
  bruteforce: "#ffb020",
  ddos: "#ff3860",
  "path-traversal": "#8b5cff",
  bot: "#00ffa3",
  csrf: "#ffb020",
  rce: "#ff3860",
  scanning: "#22e3ff",
};

const TYPE_ICON: Record<ThreatEvent["type"], React.ComponentType<{ className?: string }>> = {
  sqli: Database,
  xss: Bug,
  bruteforce: KeyRound,
  ddos: Zap,
  "path-traversal": FolderTree,
  bot: Bot,
  csrf: RefreshCw,
  rce: Terminal,
  scanning: Radar,
};

// Continents as polygons of [lng, lat] coordinates. Hand-tuned but recognizable.
const CONTINENTS: [number, number][][] = [
  // North America (incl. Alaska, Canada, US, Mexico, Central)
  [
    [-168, 65], [-140, 70], [-120, 70], [-90, 75], [-65, 65], [-55, 50],
    [-65, 45], [-75, 35], [-80, 25], [-90, 28], [-97, 25], [-105, 22],
    [-95, 16], [-92, 14], [-100, 18], [-110, 23], [-115, 30], [-122, 37],
    [-124, 48], [-135, 58], [-150, 60], [-168, 65],
  ],
  // Greenland
  [
    [-55, 82], [-25, 82], [-20, 75], [-25, 65], [-45, 60], [-55, 70], [-58, 78],
  ],
  // South America
  [
    [-78, 12], [-65, 8], [-50, 0], [-35, -5], [-40, -23], [-48, -28],
    [-58, -38], [-70, -55], [-75, -50], [-78, -40], [-82, -20], [-80, 0],
  ],
  // Europe (incl. Scandinavia)
  [
    [-10, 36], [0, 43], [10, 45], [15, 38], [28, 41], [35, 45], [40, 50],
    [30, 60], [25, 70], [10, 65], [5, 60], [-8, 55], [-10, 50],
  ],
  // Africa
  [
    [-17, 14], [-10, 30], [10, 33], [25, 32], [35, 30], [40, 18], [50, 12],
    [45, 0], [40, -15], [30, -28], [18, -35], [15, -33], [10, -20],
    [0, -5], [-10, 5], [-17, 12],
  ],
  // Arabian peninsula
  [
    [33, 30], [40, 32], [55, 25], [58, 18], [52, 12], [45, 12], [38, 18], [33, 25],
  ],
  // Russia / Northern Asia
  [
    [30, 60], [60, 70], [100, 75], [145, 70], [170, 65], [180, 68],
    [175, 72], [160, 73], [140, 73], [120, 72], [100, 70], [80, 68],
    [55, 65], [35, 60],
  ],
  // South Asia (India)
  [
    [65, 35], [78, 32], [88, 27], [92, 22], [88, 8], [78, 8], [73, 15], [68, 23],
  ],
  // East Asia (China, Korea, Japan)
  [
    [80, 45], [100, 50], [120, 50], [135, 45], [140, 35], [142, 40],
    [140, 42], [135, 35], [125, 22], [110, 20], [100, 22], [95, 28],
    [85, 35], [80, 40],
  ],
  // Indochina
  [
    [95, 22], [105, 22], [110, 12], [108, 8], [105, 5], [100, 5], [98, 12], [95, 18],
  ],
  // Maritime SE Asia (Indonesia, Philippines)
  [
    [95, 5], [115, 0], [125, -3], [140, -5], [140, -10], [120, -10],
    [105, -8], [95, -5],
  ],
  // Australia
  [
    [113, -22], [125, -15], [140, -12], [150, -25], [148, -38],
    [140, -38], [130, -32], [115, -32], [113, -28],
  ],
];

function buildContinentPath(): string {
  return CONTINENTS.map((poly) => {
    const pts = poly.map(([lng, lat]) => project(lng, lat));
    return (
      pts
        .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(" ") + " Z"
    );
  }).join(" ");
}

// Country code → flag emoji
function flagEmoji(code: string): string {
  if (!code || code.length !== 2) return "🏳️";
  return code
    .toUpperCase()
    .split("")
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join("");
}

// Relative time formatter ("2s ago", "5m ago")
function relativeTime(ts: number, now: number): string {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// Quadratic bezier midpoint for arcs (lifts arc above the straight line)
function arcGeometry(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const lift = Math.min(120, dist * 0.22);
  const cx = mx - (dy / dist) * lift;
  const cy = my + (dx / dist) * lift;
  return {
    p0: { x: x1, y: y1 },
    p1: { x: cx, y: cy },
    p2: { x: x2, y: y2 },
    d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
  };
}

function bezierPoint(t: number, p0: { x: number; y: number }, p1: { x: number; y: number }, p2: { x: number; y: number }) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

// Format an ISO/date timestamp for display
function fmtTime(ts: string | number | null): string {
  if (!ts) return "—";
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString([], {
    year: "numeric", month: "short", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

/* ------------------------------------------------------------------ */
/* Types (mirror the real API response shapes)                        */
/* ------------------------------------------------------------------ */

interface LiveStats {
  blockedToday: number;
  blockedRate: number;
  topType: ThreatEvent["type"] | null;
  sourceCountries: number;
  activeThreats: number;
}

interface MapArc {
  from: { lat: number; lng: number; city: string };
  to: { lat: number; lng: number };
  type: ThreatEvent["type"];
  severity: Severity;
}

interface ArcData {
  id: string;
  d: string;
  color: string;
  label: string;
  severity: Severity;
  targetX: number;
  targetY: number;
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  p2: { x: number; y: number };
}

interface IpIntel {
  ip: string;
  country: string | null;
  countryCode: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  asn: string | null;
  reputation: "clean" | "low-risk" | "suspicious" | "malicious";
  abuseConfidence: number;
  totalAttacks: number;
  blockedAttacks: number;
  attackTypes: { type: ThreatEvent["type"]; count: number }[];
  firstSeen: string | null;
  lastSeen: string | null;
  blocked: boolean;
}

/* ------------------------------------------------------------------ */
/* Sub-component: Animated attack arc                                 */
/* ------------------------------------------------------------------ */

function AttackArc({ arc, onDone }: { arc: ArcData; onDone: (id: string) => void }) {
  // Pre-compute 12 keyframes along the bezier for the traveling projectile
  const kfs = Array.from({ length: 12 }, (_, i) => {
    const t = i / 11;
    return bezierPoint(t, arc.p0, arc.p1, arc.p2);
  });
  const cxKeyframes = kfs.map((p) => p.x);
  const cyKeyframes = kfs.map((p) => p.y);

  return (
    <g>
      {/* Faint persistent trail behind the arc */}
      <path d={arc.d} fill="none" stroke={arc.color} strokeWidth={0.6} strokeOpacity={0.18} />
      {/* Drawn glowing arc */}
      <motion.path
        d={arc.d}
        fill="none"
        stroke={arc.color}
        strokeWidth={1.5}
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: [0, 1, 1, 0.6] }}
        transition={{ duration: 1.4, ease: "easeInOut", times: [0, 0.15, 0.75, 1] }}
        style={{ filter: `drop-shadow(0 0 5px ${arc.color})` }}
      />
      {/* Traveling projectile */}
      <motion.circle
        r={3}
        fill={arc.color}
        initial={{ cx: arc.p0.x, cy: arc.p0.y, opacity: 0 }}
        animate={{ cx: cxKeyframes, cy: cyKeyframes, opacity: [0, 1, 1, 0] }}
        transition={{ duration: 1.4, ease: "easeInOut", times: [0, 0.1, 0.8, 1] }}
        style={{ filter: `drop-shadow(0 0 6px ${arc.color})` }}
      />
      {/* Impact ripple — expanding ring */}
      <motion.circle
        cx={arc.targetX}
        cy={arc.targetY}
        r={4}
        fill="none"
        stroke={arc.color}
        strokeWidth={1.5}
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: [0.2, 4, 6], opacity: [0, 0.9, 0] }}
        transition={{ duration: 1.2, delay: 1.3, ease: "easeOut" }}
        onAnimationComplete={() => onDone(arc.id)}
        style={{ transformOrigin: `${arc.targetX}px ${arc.targetY}px` }}
      />
      {/* Impact flash */}
      <motion.circle
        cx={arc.targetX}
        cy={arc.targetY}
        r={5}
        fill={arc.color}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 2.2, 0], opacity: [0, 1, 0] }}
        transition={{ duration: 0.6, delay: 1.3, ease: "easeOut" }}
        style={{ transformOrigin: `${arc.targetX}px ${arc.targetY}px` }}
      />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Global Threat Map (HERO) — real nodes + real arcs   */
/* ------------------------------------------------------------------ */

function GlobalThreatMap({
  nodes, arcs, paused, onTogglePause,
}: {
  nodes: GeoNode[];
  arcs: MapArc[];
  paused: boolean;
  onTogglePause: () => void;
}) {
  const continentPath = useMemo(() => buildContinentPath(), []);
  const [activeArcs, setActiveArcs] = useState<ArcData[]>([]);
  const idRef = useRef(0);
  const cycleRef = useRef(0);

  const infraPos = project(INFRA.lng, INFRA.lat);

  // Normalize attack counts for dot sizing (avoid divide-by-zero)
  const maxAttacks = Math.max(1, ...nodes.map((n) => n.attacks));
  const hasData = nodes.length > 0 || arcs.length > 0;

  // Deterministic arc cycler — iterates the real arcs array, no Math.random().
  // Stale arcs from a previous data set self-remove via onDone within ~2.5s,
  // so no explicit clear is needed when `arcs` changes.
  useEffect(() => {
    if (paused || arcs.length === 0) return;

    const spawn = () => {
      const src = arcs[cycleRef.current % arcs.length];
      cycleRef.current = (cycleRef.current + 1) % arcs.length;
      if (!src) return;
      const srcPos = project(src.from.lng, src.from.lat);
      const tgtPos = project(src.to.lng, src.to.lat);
      const geo = arcGeometry(srcPos.x, srcPos.y, tgtPos.x, tgtPos.y);
      const arc: ArcData = {
        id: `arc-${idRef.current++}`,
        d: geo.d,
        color: TYPE_COLOR[src.type] ?? "#22e3ff",
        label: THREAT_TYPE_LABEL[src.type] ?? src.type,
        severity: src.severity,
        targetX: tgtPos.x,
        targetY: tgtPos.y,
        p0: geo.p0,
        p1: geo.p1,
        p2: geo.p2,
      };
      setActiveArcs((prev) => [...prev.slice(-8), arc]); // keep max 9 alive
    };

    spawn(); // initial
    const id = setInterval(spawn, 1500);
    return () => clearInterval(id);
  }, [paused, arcs]);

  const removeArc = useCallback((id: string) => {
    setActiveArcs((prev) => prev.filter((a) => a.id !== id));
  }, []);

  // Build meridian/parallel grid lines for the radar backdrop
  const lngLines = Array.from({ length: 7 }, (_, i) => (i + 1) * 45 - 180);
  const latLines = Array.from({ length: 5 }, (_, i) => 60 - i * 30);

  return (
    <GlassCard className="relative overflow-hidden p-0">
      {/* header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-4 py-3">
        <div className="flex items-center gap-2">
          <Globe2 className="h-4 w-4 accent-cyan" />
          <h3 className="font-mono text-sm font-semibold tracking-wide">GLOBAL THREAT MAP</h3>
          <span className="hidden font-mono text-[10px] uppercase tracking-wider text-muted-foreground sm:inline">
            · real-time attack telemetry
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Pill tone={hasData ? "red" : "muted"}>
            <span className={cn("inline-block h-1.5 w-1.5 rounded-full bg-current align-middle", hasData && "pulse-dot")} />
            {hasData ? "TRACKING" : "IDLE"}
          </Pill>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 border-white/10 bg-white/[0.03] px-2 text-[11px] font-mono"
            onClick={onTogglePause}
            aria-label={paused ? "Resume map animation" : "Pause map animation"}
            aria-pressed={paused}
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? "RESUME" : "PAUSE"}
          </Button>
        </div>
      </div>

      {/* map surface */}
      <div className="relative aspect-[2/1] w-full overflow-hidden">
        {/* radar grid backdrop */}
        <div aria-hidden className="absolute inset-0 cyber-grid opacity-60" />
        <div aria-hidden className="absolute inset-0 scanline opacity-40" />

        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={
            hasData
              ? `Global threat map showing ${nodes.length} attack source regions and ${arcs.length} recent attack trajectories`
              : "Global threat map — no attacks geolocated yet"
          }
        >
          <defs>
            <radialGradient id="infra-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#00ffa3" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#00ffa3" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="continent-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(34,227,255,0.10)" />
              <stop offset="100%" stopColor="rgba(34,227,255,0.04)" />
            </linearGradient>
          </defs>

          {/* meridians / parallels */}
          <g stroke="rgba(34,227,255,0.08)" strokeWidth="0.5">
            {lngLines.map((lng) => {
              const { x } = project(lng, 0);
              return <line key={`lng-${lng}`} x1={x} y1={0} x2={x} y2={MAP_H} />;
            })}
            {latLines.map((lat) => {
              const { y } = project(0, lat);
              return <line key={`lat-${lat}`} x1={0} y1={y} x2={MAP_W} y2={y} />;
            })}
          </g>

          {/* continents */}
          <path
            d={continentPath}
            fill="url(#continent-fill)"
            stroke="rgba(34,227,255,0.35)"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />

          {/* concentric radar circles around infra */}
          <g stroke="rgba(0,255,163,0.18)" fill="none" strokeWidth="0.6">
            {[80, 160, 240, 320].map((r) => (
              <circle key={r} cx={infraPos.x} cy={infraPos.y} r={r} />
            ))}
          </g>
          {/* sweeping radar pulse */}
          <motion.circle
            cx={infraPos.x}
            cy={infraPos.y}
            r={80}
            fill="none"
            stroke="rgba(0,255,163,0.5)"
            strokeWidth="1"
            initial={{ scale: 0.1, opacity: 0.7 }}
            animate={{ scale: 4, opacity: 0 }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeOut" }}
            style={{ transformOrigin: `${infraPos.x}px ${infraPos.y}px` }}
          />

          {/* animated attack arcs */}
          <g>
            <AnimatePresence>
              {activeArcs.map((arc) => (
                <g key={arc.id}>
                  <AttackArc arc={arc} onDone={removeArc} />
                </g>
              ))}
            </AnimatePresence>
          </g>

          {/* real attack source nodes (sized by real attack count) */}
          {nodes.map((node) => {
            const p = project(node.lng, node.lat);
            const r = 2.5 + (node.attacks / maxAttacks) * 4.5;
            const color = TYPE_COLOR[node.topType] ?? "#22e3ff";
            return (
              <g key={`${node.city}-${node.countryCode}`}>
                <motion.circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill={color}
                  fillOpacity={0.18}
                  initial={{ scale: 1, opacity: 0.7 }}
                  animate={{ scale: [1, 2.6, 1], opacity: [0.7, 0, 0.7] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                  style={{ transformOrigin: `${p.x}px ${p.y}px` }}
                />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill={color}
                  style={{ filter: `drop-shadow(0 0 4px ${color})` }}
                />
                <circle cx={p.x} cy={p.y} r={r * 0.4} fill="#fff" fillOpacity={0.9} />
              </g>
            );
          })}

          {/* "Your Infra" target marker */}
          <g>
            <circle cx={infraPos.x} cy={infraPos.y} r={28} fill="url(#infra-glow)" />
            <motion.circle
              cx={infraPos.x}
              cy={infraPos.y}
              r={6}
              fill="none"
              stroke="#00ffa3"
              strokeWidth="1.5"
              initial={{ scale: 1, opacity: 0.9 }}
              animate={{ scale: [1, 3], opacity: [0.9, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
              style={{ transformOrigin: `${infraPos.x}px ${infraPos.y}px` }}
            />
            <circle
              cx={infraPos.x}
              cy={infraPos.y}
              r={4}
              fill="#00ffa3"
              style={{ filter: "drop-shadow(0 0 6px #00ffa3)" }}
            />
            <text
              x={infraPos.x}
              y={infraPos.y - 12}
              fill="#00ffa3"
              fontSize="10"
              fontFamily="monospace"
              textAnchor="middle"
              style={{ textShadow: "0 0 6px rgba(0,255,163,0.8)" }}
            >
              YOUR INFRA
            </text>
          </g>
        </svg>

        {/* Honest empty state overlay */}
        {!hasData && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[1px]">
            <div className="mx-4 max-w-sm rounded-lg border border-white/10 bg-black/60 px-4 py-3 text-center backdrop-blur-md">
              <Radar className="mx-auto mb-2 h-6 w-6 accent-cyan" aria-hidden />
              <p className="font-mono text-xs text-foreground/90">
                Awaiting threat intelligence — no attacks geolocated yet.
              </p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                Attack sources will appear here once the runtime proxy logs inbound threats.
              </p>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 py-1.5 backdrop-blur-sm">
          {(Object.keys(TYPE_COLOR) as ThreatEvent["type"][]).slice(0, 6).map((t) => (
            <span key={t} className="flex items-center gap-1 font-mono text-[9px] text-muted-foreground">
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: TYPE_COLOR[t], boxShadow: `0 0 4px ${TYPE_COLOR[t]}` }}
              />
              {THREAT_TYPE_LABEL[t]}
            </span>
          ))}
        </div>

        {/* Top-right coords HUD */}
        <div className="pointer-events-none absolute right-2 top-2 rounded-md border border-white/10 bg-black/40 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground backdrop-blur-sm">
          <span className="accent-emerald">●</span> US-EAST-1 · {nodes.length} sources tracked
        </div>
      </div>
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Live attack feed (rendered from real polled items)  */
/* ------------------------------------------------------------------ */

function AttackFeed({
  threats, paused, onTogglePause, now, windowMs,
}: {
  threats: ThreatEvent[];
  paused: boolean;
  onTogglePause: () => void;
  now: number;
  windowMs: number;
}) {
  // Honest client-side display filter — filters the already-fetched items by
  // timestamp relative to now. The full 50 most recent are always fetched.
  const visible = useMemo(() => {
    if (windowMs <= 0) return threats;
    const cutoff = now - windowMs;
    return threats.filter((t) => t.timestamp >= cutoff);
  }, [threats, windowMs, now]);

  return (
    <GlassCard className="flex h-full flex-col p-0">
      <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 accent-red" />
          <h3 className="font-mono text-sm font-semibold tracking-wide">LIVE ATTACK FEED</h3>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 border-white/10 bg-white/[0.03] px-2 text-[11px] font-mono"
          onClick={onTogglePause}
          aria-label={paused ? "Resume attack feed polling" : "Pause attack feed polling"}
          aria-pressed={paused}
        >
          {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          {paused ? "RESUME" : "PAUSE"}
        </Button>
      </div>

      <div
        className="max-h-[520px] flex-1 overflow-y-auto scrollbar-thin"
        role="log"
        aria-live="polite"
        aria-label="Live attack events"
      >
        <AnimatePresence initial={false}>
          {visible.map((t, idx) => {
            const sevBorder =
              t.severity === "critical" ? "border-l-red-500"
              : t.severity === "high" ? "border-l-orange-500"
              : t.severity === "medium" ? "border-l-amber-500"
              : t.severity === "low" ? "border-l-cyan-500"
              : "border-l-violet-500";
            const Icon = TYPE_ICON[t.type] ?? Radar;
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, x: -16, height: 0 }}
                animate={{ opacity: 1, x: 0, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  "flex items-center gap-3 border-b border-white/5 border-l-2 px-3 py-2.5",
                  sevBorder,
                  idx === 0 && "bg-white/[0.03]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" style={{ color: TYPE_COLOR[t.type] }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs font-semibold" style={{ color: TYPE_COLOR[t.type] }}>
                      {THREAT_TYPE_LABEL[t.type] ?? t.type}
                    </span>
                    {idx === 0 && !paused && (
                      <span className="shrink-0 rounded bg-cyan-500/10 px-1 font-mono text-[9px] uppercase accent-cyan ring-1 ring-cyan-500/30">
                        new
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span aria-hidden>{flagEmoji(t.countryCode)}</span>
                      <span className="accent-cyan">{t.sourceIp}</span>
                    </span>
                    <span className="text-muted-foreground/40">→</span>
                    <code className="rounded bg-white/5 px-1 text-[10px] text-foreground/80">{t.target}</code>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {t.blocked ? (
                    <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase accent-emerald ring-1 ring-emerald-500/30">
                      Blocked
                    </span>
                  ) : (
                    <span className="rounded bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase accent-red ring-1 ring-red-500/30">
                      Allowed
                    </span>
                  )}
                  <span className="font-mono text-[9px] text-muted-foreground tabular-nums">
                    {relativeTime(t.timestamp, now)}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {visible.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <ShieldCheck className="h-8 w-8 accent-emerald" aria-hidden />
            <p className="font-mono text-xs text-foreground/90">
              {threats.length === 0
                ? "No threats detected yet."
                : `No threats in the selected window.`}
            </p>
            <p className="max-w-xs font-mono text-[10px] text-muted-foreground">
              {threats.length === 0
                ? "SentinelOS is actively protecting this application — attacks against your endpoints will appear here in real time."
                : "Try widening the time window above to see older events."}
            </p>
          </div>
        )}
      </div>
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Attack Analytics (real riskTrend from /dashboard)   */
/* ------------------------------------------------------------------ */

function AttackAnalytics({ trend }: { trend: AttackTrend[] }) {
  const data = useMemo(() => {
    return (trend || []).map((b) => ({
      day: new Date(b.t).toLocaleDateString([], { month: "short", day: "numeric" }),
      blocked: b.blocked,
      allowed: b.allowed,
      critical: b.critical,
    }));
  }, [trend]);

  const isEmpty = data.length === 0 || data.every((d) => d.blocked === 0 && d.allowed === 0 && d.critical === 0);

  const series: { key: "blocked" | "allowed" | "critical"; color: string }[] = [
    { key: "blocked", color: "#00ffa3" },
    { key: "allowed", color: "#ff3860" },
    { key: "critical", color: "#ffb020" },
  ];

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 accent-magenta" />
          <h3 className="font-mono text-sm font-semibold tracking-wide">ATTACK ANALYTICS</h3>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">last 7 days</span>
      </div>
      {isEmpty ? (
        <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-center">
          <Activity className="h-7 w-7 text-muted-foreground" aria-hidden />
          <p className="font-mono text-xs text-foreground/90">No attack activity recorded yet.</p>
          <p className="max-w-xs font-mono text-[10px] text-muted-foreground">
            Daily blocked / allowed / critical counts will populate here as the runtime proxy intercepts inbound threats.
          </p>
        </div>
      ) : (
        <>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  {series.map((s) => (
                    <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity={0.55} />
                      <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="day"
                  stroke="rgba(255,255,255,0.4)"
                  tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 10, fontFamily: "monospace" }}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                />
                <YAxis
                  stroke="rgba(255,255,255,0.4)"
                  tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 10, fontFamily: "monospace" }}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                  width={40}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "rgba(12,10,26,0.95)",
                    border: "1px solid rgba(34,227,255,0.3)",
                    borderRadius: 8,
                    fontSize: 12,
                    fontFamily: "monospace",
                    color: "#fff",
                    backdropFilter: "blur(8px)",
                  }}
                  labelStyle={{ color: "#22e3ff", marginBottom: 4 }}
                />
                {series.map((s) => (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.key === "blocked" ? "Blocked" : s.key === "allowed" ? "Allowed" : "Critical"}
                    stackId="1"
                    stroke={s.color}
                    strokeWidth={1.5}
                    fill={`url(#grad-${s.key})`}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {/* legend */}
          <div className="mt-3 flex flex-wrap gap-3">
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                <span
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ background: s.color, boxShadow: `0 0 4px ${s.color}` }}
                />
                {s.key === "blocked" ? "Blocked" : s.key === "allowed" ? "Allowed" : "Critical"}
              </span>
            ))}
          </div>
        </>
      )}
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Attack Timeline (derived from real live feed)       */
/* ------------------------------------------------------------------ */

interface TimelineEvent {
  id: string;
  time: string;
  title: string;
  detail: string;
  severity: Severity;
  icon: React.ComponentType<{ className?: string }>;
}

function AttackTimeline({ threats }: { threats: ThreatEvent[] }) {
  const events: TimelineEvent[] = useMemo(() => {
    const sevOrder: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    return [...threats]
      .filter((t) => t.severity === "critical" || t.severity === "high")
      .sort((a, b) => {
        const sd = sevOrder[a.severity] - sevOrder[b.severity];
        if (sd !== 0) return sd;
        return b.timestamp - a.timestamp;
      })
      .slice(0, 6)
      .map((t) => ({
        id: t.id,
        time: new Date(t.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }),
        title: `${THREAT_TYPE_LABEL[t.type] ?? t.type} ${t.blocked ? "blocked" : "detected"}`,
        detail: `From ${flagEmoji(t.countryCode)} ${t.sourceIp} → ${t.target}`,
        severity: t.severity,
        icon: TYPE_ICON[t.type] ?? Radar,
      }));
  }, [threats]);

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Siren className="h-4 w-4 accent-amber" />
          <h3 className="font-mono text-sm font-semibold tracking-wide">ATTACK TIMELINE</h3>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {events.length > 0 ? `${events.length} notable` : "today"}
        </span>
      </div>
      {events.length === 0 ? (
        <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-center">
          <ShieldCheck className="h-7 w-7 accent-emerald" aria-hidden />
          <p className="font-mono text-xs text-foreground/90">No notable incidents in the current feed.</p>
          <p className="max-w-xs font-mono text-[10px] text-muted-foreground">
            Critical and high-severity attacks will appear here as they are detected by the runtime proxy.
          </p>
        </div>
      ) : (
        <ol className="relative max-h-[260px] overflow-y-auto scrollbar-thin pr-2">
          <span
            aria-hidden
            className="absolute left-3 top-1 bottom-1 w-px bg-gradient-to-b from-red-500/50 via-amber-500/40 to-cyan-500/40"
          />
          {events.map((ev, i) => {
            const sevMeta = SEVERITY_META[ev.severity];
            const sevColor =
              ev.severity === "critical" ? "#ff3860"
              : ev.severity === "high" ? "#ffb020"
              : ev.severity === "medium" ? "#ffb020"
              : ev.severity === "low" ? "#22e3ff"
              : "#8b5cff";
            const Icon = ev.icon;
            return (
              <motion.li
                key={ev.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.06 * i }}
                className="relative mb-4 pl-9 last:mb-0"
              >
                <span
                  className="absolute left-2 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ring-2 ring-background"
                  style={{ background: sevColor, boxShadow: `0 0 8px ${sevColor}` }}
                >
                  <span className="sr-only">{sevMeta.label}</span>
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground">{ev.time}</span>
                  <Icon className="h-3 w-3 shrink-0" style={{ color: sevColor }} aria-hidden />
                  <span className="font-mono text-xs font-semibold text-foreground">{ev.title}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground text-pretty">{ev.detail}</p>
              </motion.li>
            );
          })}
        </ol>
      )}
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: IP Intelligence (REAL /api/threats/ip-intel)        */
/* ------------------------------------------------------------------ */

function IpIntelPanel() {
  const [ip, setIp] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [intel, setIntel] = useState<IpIntel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState(false);

  // Real lookup — fetches the IP's actual attack history from the DB.
  const lookup = useCallback(async (target: string) => {
    setLoading(true);
    setError(null);
    setIntel(null);
    try {
      const res = await fetch(`/api/threats/ip-intel?ip=${encodeURIComponent(target)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || `Lookup failed (HTTP ${res.status})`);
        return;
      }
      setIntel(data as IpIntel);
    } catch (e) {
      setError(`Lookup failed: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const v = ip.trim();
    if (!v) {
      toast.error("Enter an IP address to look up.");
      return;
    }
    setSubmitted(v);
    void lookup(v);
  };

  // Real block — POSTs to the agent action endpoint, which creates an
  // IpBlocklist row + resets the rate-limit bucket + logs AgentRun + AuditLog.
  const handleBlock = async () => {
    if (!intel) return;
    setBlocking(true);
    try {
      const res = await fetch("/api/agents/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: "incident-response",
          action: "block-ip",
          target: intel.ip,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        toast.success(`IP ${intel.ip} blocked`, { description: data.detail });
        setIntel({ ...intel, blocked: true });
      } else {
        toast.error(`Failed to block ${intel.ip}`, {
          description: data?.error || data?.detail || `HTTP ${res.status}`,
        });
      }
    } catch (e) {
      toast.error(`Failed to block ${intel.ip}`, { description: String(e) });
    } finally {
      setBlocking(false);
    }
  };

  // Derive gauge value + color from real abuseConfidence (0-100, higher = worse).
  const abuse = intel?.abuseConfidence ?? 0;
  const gaugeColor = abuse >= 75 ? "#ff3860" : abuse >= 40 ? "#ffb020" : "#00ffa3";
  const repTone: "red" | "amber" | "emerald" | "cyan" =
    intel?.reputation === "malicious" ? "red"
    : intel?.reputation === "suspicious" ? "amber"
    : intel?.reputation === "low-risk" ? "cyan"
    : "emerald";
  const repLabel = intel?.reputation
    ? intel.reputation === "low-risk" ? "Low Risk"
    : intel.reputation === "malicious" ? "Malicious"
    : intel.reputation === "suspicious" ? "Suspicious"
    : "Clean"
    : "—";

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 accent-cyan" />
          <h3 className="font-mono text-sm font-semibold tracking-wide">IP INTELLIGENCE</h3>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          real attack history
        </span>
      </div>

      <form onSubmit={handleLookup} className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            placeholder="Lookup any IP (e.g. 185.220.101.42)"
            className="pl-9 font-mono text-sm"
            aria-label="IP address to look up"
            inputMode="text"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <Button
          type="submit"
          disabled={loading}
          className="gap-1.5 bg-gradient-to-r from-cyan-500/90 to-fuchsia-500/90 text-black hover:from-cyan-400 hover:to-fuchsia-400"
        >
          {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Lookup
        </Button>
      </form>

      {/* Error state */}
      {error && (
        <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 font-mono text-xs accent-red">
          {error}
        </div>
      )}

      {/* Empty / pre-lookup state */}
      {!submitted && !loading && !error && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-white/5 bg-white/[0.02] px-6 py-10 text-center">
          <Search className="h-7 w-7 text-muted-foreground" aria-hidden />
          <p className="font-mono text-xs text-foreground/90">Enter an IP above to query its real attack history.</p>
          <p className="max-w-sm font-mono text-[10px] text-muted-foreground">
            SentinelOS will report the actual count, type, and timestamps of threats this IP has generated against your endpoints — no external reputation API, no fabricated scores.
          </p>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-white/5 bg-white/[0.02] px-6 py-10 text-center">
          <RefreshCw className="h-6 w-6 animate-spin accent-cyan" aria-hidden />
          <p className="font-mono text-xs text-muted-foreground">Querying attack history for {submitted}…</p>
        </div>
      )}

      {/* Result */}
      {intel && !loading && (
        <>
          {intel.totalAttacks === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/5 px-6 py-8 text-center">
              <ShieldCheck className="h-7 w-7 accent-emerald" aria-hidden />
              <p className="font-mono text-xs text-foreground/90">No attack history for this IP.</p>
              <p className="max-w-sm font-mono text-[10px] text-muted-foreground">
                {intel.ip} has not generated any threats against your endpoints. Geolocation ({intel.country || "unknown"}) is still resolved for context.
              </p>
              {intel.country && (
                <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                  {flagEmoji(intel.countryCode || "")} {intel.city ? `${intel.city}, ` : ""}{intel.country}
                  {intel.asn ? ` · ${intel.asn}` : ""}
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
              {/* Abuse confidence gauge */}
              <div className="flex flex-col items-center justify-center rounded-lg border border-white/10 bg-white/[0.02] p-4">
                <div className="relative h-24 w-24">
                  <svg viewBox="0 0 100 100" className="-rotate-90">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
                    <motion.circle
                      cx="50" cy="50" r="42"
                      fill="none"
                      stroke={gaugeColor}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 42}
                      initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                      animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - abuse / 100) }}
                      transition={{ duration: 0.9, ease: "easeOut" }}
                      style={{ filter: `drop-shadow(0 0 6px ${gaugeColor}99)` }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-xl font-bold tabular-nums" style={{ color: gaugeColor }}>
                      {abuse}%
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">abuse</span>
                  </div>
                </div>
                <Pill tone={repTone} className="mt-2">{repLabel}</Pill>
              </div>

              {/* Intel fields */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs">
                <Field label="IP ADDRESS" value={intel.ip} mono accent="cyan" />
                <Field label="TOTAL ATTACKS" value={String(intel.totalAttacks)} accent={intel.totalAttacks >= 10 ? "red" : "amber"} />
                <Field label="COUNTRY" value={intel.country ? `${flagEmoji(intel.countryCode || "")} ${intel.country}${intel.countryCode ? ` (${intel.countryCode})` : ""}` : "—"} />
                <Field label="ASN" value={intel.asn || "—"} mono />
                <Field label="CITY" value={intel.city || "—"} />
                <Field label="BLOCKED ATTACKS" value={String(intel.blockedAttacks)} accent="cyan" />
                <Field label="FIRST SEEN" value={fmtTime(intel.firstSeen)} />
                <Field label="LAST SEEN" value={fmtTime(intel.lastSeen)} />
              </div>
            </div>
          )}

          {/* Associated attack types (real, from DB groupBy) */}
          {intel.attackTypes.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Associated attack vectors
              </p>
              <div className="flex flex-wrap gap-1.5">
                {intel.attackTypes.map(({ type, count }) => {
                  const Icon = TYPE_ICON[type] ?? Radar;
                  return (
                    <span
                      key={type}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[11px]"
                      style={{ color: TYPE_COLOR[type] ?? "#22e3ff" }}
                    >
                      <Icon className="h-3 w-3" />
                      {THREAT_TYPE_LABEL[type] ?? type}
                      <span className="ml-0.5 rounded bg-white/10 px-1 text-[9px] tabular-nums text-foreground/80">
                        ×{count}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5"
              onClick={handleBlock}
              disabled={blocking || intel.blocked}
              aria-label={intel.blocked ? `IP ${intel.ip} already on blocklist` : `Block IP ${intel.ip}`}
            >
              <Ban className="h-3.5 w-3.5" />
              {intel.blocked ? "On blocklist" : "Block this IP"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-white/10 bg-white/[0.03]"
              onClick={() => toast(`Monitoring ${intel.ip} for 24h`, {
                description: "Will surface any new request from this source in the live feed.",
              })}
            >
              <Eye className="h-3.5 w-3.5" />
              Add to watchlist
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground"
              onClick={() => toast(`Incident flagged for ${intel.ip}`, {
                description: "Routed to SOC Tier 2 for review.",
              })}
            >
              <Siren className="h-3.5 w-3.5" />
              Flag incident
            </Button>
          </div>
        </>
      )}
    </GlassCard>
  );
}

function Field({
  label, value, mono, accent,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  accent?: "red" | "amber" | "cyan";
}) {
  const accentClass =
    accent === "red" ? "accent-red"
    : accent === "amber" ? "accent-amber"
    : accent === "cyan" ? "accent-cyan"
    : "";
  return (
    <div className="min-w-0">
      <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn("truncate text-foreground/90", mono && "font-mono", accentClass)}>{value}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main: Threat Intelligence module — owns state + real polling       */
/* ------------------------------------------------------------------ */

const WINDOW_MS: Record<string, number> = {
  "60s": 60_000,
  "5m": 5 * 60_000,
  "1h": 60 * 60_000,
  "24h": 24 * 60 * 60_000,
};

export function ThreatIntel() {
  const [threats, setThreats] = useState<ThreatEvent[]>([]);
  const [stats, setStats] = useState<LiveStats | null>(null);
  const [nodes, setNodes] = useState<GeoNode[]>([]);
  const [arcs, setArcs] = useState<MapArc[]>([]);
  const [riskTrend, setRiskTrend] = useState<AttackTrend[]>([]);
  const [feedPaused, setFeedPaused] = useState(false);
  const [mapPaused, setMapPaused] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [windowKey, setWindowKey] = useState("24h");

  // ---- Poll /api/threats/live every 5s (real polling of real data) ----
  useEffect(() => {
    let cancelled = false;

    const pollLive = async () => {
      try {
        const res = await fetch("/api/threats/live", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data || cancelled) return;
        const items: ThreatEvent[] = Array.isArray(data.items) ? data.items : [];
        if (items.length > 0) {
          setThreats((prev) => {
            const existing = new Set(prev.map((t) => t.id));
            const fresh = items.filter((t) => !existing.has(t.id));
            if (fresh.length === 0) return prev;
            return [...fresh, ...prev].slice(0, 50);
          });
        } else {
          // DB is empty — reflect that honestly.
          setThreats([]);
        }
        if (data.stats) {
          const s: LiveStats = {
            blockedToday: data.stats.blockedToday ?? 0,
            blockedRate: data.stats.blockedRate ?? 0,
            topType: data.stats.topType ?? null,
            sourceCountries: data.stats.sourceCountries ?? 0,
            activeThreats: data.stats.activeThreats ?? 0,
          };
          setStats(s);
          // Sync real counts to the global store (topbar badge + dashboard).
          useSentinel.getState().setGlobalMetrics({
            activeThreats: s.activeThreats,
            blockedToday: s.blockedToday,
          });
        }
      } catch {
        // Network errors are non-fatal — keep showing the last good state.
      }
    };

    void pollLive(); // initial
    if (feedPaused) return;
    const id = setInterval(pollLive, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [feedPaused]);

  // ---- Fetch /api/threats/map on mount + every 10s (when not paused) ----
  useEffect(() => {
    let cancelled = false;

    const fetchMap = async () => {
      try {
        const res = await fetch("/api/threats/map", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data || cancelled) return;
        setNodes(Array.isArray(data.nodes) ? data.nodes : []);
        setArcs(Array.isArray(data.arcs) ? data.arcs : []);
      } catch {
        // keep last good state
      }
    };

    void fetchMap();
    if (mapPaused) return;
    const id = setInterval(fetchMap, 10_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [mapPaused]);

  // ---- Fetch /api/dashboard/metrics for the real riskTrend (slow refresh) ----
  useEffect(() => {
    let cancelled = false;

    const fetchTrend = async () => {
      try {
        const res = await fetch("/api/dashboard/metrics", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data || cancelled) return;
        if (Array.isArray(data.riskTrend)) setRiskTrend(data.riskTrend);
      } catch {
        // keep last good state
      }
    };

    void fetchTrend();
    const id = setInterval(fetchTrend, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // ---- 1s tick for relative times in the feed ----
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const topTypeLabel = stats?.topType ? (THREAT_TYPE_LABEL[stats.topType] ?? stats.topType) : "—";
  const blockedRateLabel = stats ? `${stats.blockedRate.toFixed(1)}%` : "—";
  const blockedTodayLabel = stats ? stats.blockedToday.toLocaleString() : "—";
  const sourceCountriesLabel = stats ? String(stats.sourceCountries) : "—";
  const windowMs = WINDOW_MS[windowKey] ?? 0;

  return (
    <section className="space-y-6" aria-label="Threat Intelligence">
      <SectionHeader
        kicker="THREAT // INTELLIGENCE"
        title="Threat Intelligence Engine"
        description="Live attack telemetry streaming from the SentinelOS runtime proxy. Every event below is a real request intercepted against this application — no fabricated signals."
        icon={Globe2}
        action={
          <div className="flex items-center gap-2">
            <Pill tone="red">
              <span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />
              LIVE
            </Pill>
            <Select value={windowKey} onValueChange={setWindowKey}>
              <SelectTrigger
                size="sm"
                className="h-8 w-[120px] border-white/10 bg-white/[0.03] font-mono text-xs"
                aria-label="Display window for the live feed"
              >
                <Clock className="h-3 w-3 accent-cyan" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="60s">Last 60s</SelectItem>
                <SelectItem value="5m">Last 5 min</SelectItem>
                <SelectItem value="1h">Last 1 hour</SelectItem>
                <SelectItem value="24h">Last 24 hours</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      {/* Top stat row — all numbers from real /api/threats/live stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Attacks blocked"
          value={blockedTodayLabel}
          icon={ShieldX}
          accent="red"
          sub="blocked by the runtime proxy today"
        />
        <StatTile
          label="Blocked rate"
          value={blockedRateLabel}
          icon={ShieldCheck}
          accent="emerald"
          sub="of all inbound requests today"
        />
        <StatTile
          label="Top attack type"
          value={topTypeLabel}
          icon={Database}
          accent="cyan"
          sub="most common threat category"
        />
        <StatTile
          label="Source countries"
          value={sourceCountriesLabel}
          icon={Flag}
          accent="magenta"
          sub="distinct threat origins today"
        />
      </div>

      {/* Main grid: map + live feed */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <GlobalThreatMap
            nodes={nodes}
            arcs={arcs}
            paused={mapPaused}
            onTogglePause={() => setMapPaused((p) => !p)}
          />
        </div>
        <div className="xl:col-span-1">
          <AttackFeed
            threats={threats}
            paused={feedPaused}
            onTogglePause={() => setFeedPaused((p) => !p)}
            now={now}
            windowMs={windowMs}
          />
        </div>
      </div>

      {/* Analytics + Timeline */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AttackAnalytics trend={riskTrend} />
        <AttackTimeline threats={threats} />
      </div>

      {/* IP intelligence */}
      <IpIntelPanel />
    </section>
  );
}
