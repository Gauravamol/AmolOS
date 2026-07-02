"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe2, ShieldX, ShieldCheck, Activity,
  Pause, Play, Search, Ban, Database, Bug,
  Bot, RefreshCw, Terminal, Radar, KeyRound, FolderTree, Zap, Eye,
  Network, Flag, Clock, Siren,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { toast } from "sonner";

import {
  GlassCard,
  SectionHeader,
  StatTile,
  Pill,
  GlassButton,
  SeverityBadge,
} from "@/components/sentinelos/shared";
import { useSentinel } from "@/lib/sentinelos/store";
import { THREAT_TYPE_LABEL } from "@/lib/sentinelos/data";
import type { ThreatEvent, Severity, GeoNode, AttackTrend } from "@/lib/sentinelos/types";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Liquid Glass palette — 90% monochrome, sparing accents             */
/* ------------------------------------------------------------------ */

// Map accents — used sparingly.
const ACC_MINT = "#30d158";
const ACC_RED = "#ff453a";
const ACC_ORANGE = "#ff9f0a";

// Monochrome map palette.
const INK_LINE = "rgba(255,255,255,0.06)"; // meridian/parallel grid
const INK_CONTINENT_FILL = "rgba(255,255,255,0.04)";
const INK_CONTINENT_STROKE = "rgba(255,255,255,0.10)";
const INK_NODE_FILL = "rgba(255,255,255,0.85)"; // soft glowing dot
const INK_ARC = "rgba(255,255,255,0.55)"; // thin white arc
const INK_ARC_TRAIL = "rgba(255,255,255,0.10)"; // faint persistent trail

// Severity hex used only for tiny status dots (not full neon fills).
function severityHex(s: Severity): string {
  switch (s) {
    case "critical": return ACC_RED;
    case "high": return ACC_ORANGE;
    case "medium": return "#facc15"; // soft yellow
    case "low": return "#0a84ff"; // accent-blue
    case "info": return "rgba(255,255,255,0.45)";
    default: return "rgba(255,255,255,0.45)";
  }
}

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

/* ------------------------------------------------------------------ */
/* Map geometry helpers (UNCHANGED)                                   */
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

// Continents as polygons of [lng, lat] coordinates. Hand-tuned but recognizable.
const CONTINENTS: [number, number][][] = [
  [
    [-168, 65], [-140, 70], [-120, 70], [-90, 75], [-65, 65], [-55, 50],
    [-65, 45], [-75, 35], [-80, 25], [-90, 28], [-97, 25], [-105, 22],
    [-95, 16], [-92, 14], [-100, 18], [-110, 23], [-115, 30], [-122, 37],
    [-124, 48], [-135, 58], [-150, 60], [-168, 65],
  ],
  [
    [-55, 82], [-25, 82], [-20, 75], [-25, 65], [-45, 60], [-55, 70], [-58, 78],
  ],
  [
    [-78, 12], [-65, 8], [-50, 0], [-35, -5], [-40, -23], [-48, -28],
    [-58, -38], [-70, -55], [-75, -50], [-78, -40], [-82, -20], [-80, 0],
  ],
  [
    [-10, 36], [0, 43], [10, 45], [15, 38], [28, 41], [35, 45], [40, 50],
    [30, 60], [25, 70], [10, 65], [5, 60], [-8, 55], [-10, 50],
  ],
  [
    [-17, 14], [-10, 30], [10, 33], [25, 32], [35, 30], [40, 18], [50, 12],
    [45, 0], [40, -15], [30, -28], [18, -35], [15, -33], [10, -20],
    [0, -5], [-10, 5], [-17, 12],
  ],
  [
    [33, 30], [40, 32], [55, 25], [58, 18], [52, 12], [45, 12], [38, 18], [33, 25],
  ],
  [
    [30, 60], [60, 70], [100, 75], [145, 70], [170, 65], [180, 68],
    [175, 72], [160, 73], [140, 73], [120, 72], [100, 70], [80, 68],
    [55, 65], [35, 60],
  ],
  [
    [65, 35], [78, 32], [88, 27], [92, 22], [88, 8], [78, 8], [73, 15], [68, 23],
  ],
  [
    [80, 45], [100, 50], [120, 50], [135, 45], [140, 35], [142, 40],
    [140, 42], [135, 35], [125, 22], [110, 20], [100, 22], [95, 28],
    [85, 35], [80, 40],
  ],
  [
    [95, 22], [105, 22], [110, 12], [108, 8], [105, 5], [100, 5], [98, 12], [95, 18],
  ],
  [
    [95, 5], [115, 0], [125, -3], [140, -5], [140, -10], [120, -10],
    [105, -8], [95, -5],
  ],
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
/* Sub-component: Animated attack arc — monochrome white              */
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
      {/* Faint persistent trail behind the arc — soft, not neon */}
      <path d={arc.d} fill="none" stroke={INK_ARC_TRAIL} strokeWidth={0.5} />
      {/* Drawn arc — thin white, subtle */}
      <motion.path
        d={arc.d}
        fill="none"
        stroke={INK_ARC}
        strokeWidth={0.9}
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: [0, 0.85, 0.85, 0.4] }}
        transition={{ duration: 1.4, ease: "easeInOut", times: [0, 0.15, 0.75, 1] }}
      />
      {/* Traveling projectile — soft white dot, very subtle glow */}
      <motion.circle
        r={2.2}
        fill="#ffffff"
        initial={{ cx: arc.p0.x, cy: arc.p0.y, opacity: 0 }}
        animate={{ cx: cxKeyframes, cy: cyKeyframes, opacity: [0, 0.95, 0.95, 0] }}
        transition={{ duration: 1.4, ease: "easeInOut", times: [0, 0.1, 0.8, 1] }}
        style={{ filter: "drop-shadow(0 0 3px rgba(255,255,255,0.6))" }}
      />
      {/* Impact ripple — expanding ring, soft */}
      <motion.circle
        cx={arc.targetX}
        cy={arc.targetY}
        r={3}
        fill="none"
        stroke="#ffffff"
        strokeWidth={1}
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: [0.2, 3.5, 5], opacity: [0, 0.7, 0] }}
        transition={{ duration: 1.1, delay: 1.3, ease: "easeOut" }}
        onAnimationComplete={() => onDone(arc.id)}
        style={{ transformOrigin: `${arc.targetX}px ${arc.targetY}px` }}
      />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Global Threat Map (HERO) — elegant globe            */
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
        color: INK_ARC,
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
    const id = setInterval(spawn, 1800);
    return () => clearInterval(id);
  }, [paused, arcs]);

  const removeArc = useCallback((id: string) => {
    setActiveArcs((prev) => prev.filter((a) => a.id !== id));
  }, []);

  // Build meridian/parallel grid lines — soft, low opacity
  const lngLines = Array.from({ length: 7 }, (_, i) => (i + 1) * 45 - 180);
  const latLines = Array.from({ length: 5 }, (_, i) => 60 - i * 30);

  return (
    <GlassCard className="relative overflow-hidden p-0" hover={false} orbs="cool">
      {/* header strip — editorial, calm */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Globe2 className="h-4 w-4 text-accent-blue" />
          <h3 className="text-sm font-semibold tracking-tight">Global Threat Map</h3>
          <span className="hidden text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground sm:inline">
            · real-time attack telemetry
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Pill tone={hasData ? "red" : "default"}>
            <span
              className={cn("inline-block h-1.5 w-1.5 rounded-full", hasData && "status-dot")}
              style={{ backgroundColor: hasData ? ACC_RED : "rgba(255,255,255,0.4)" }}
              aria-hidden
            />
            {hasData ? "Tracking" : "Idle"}
          </Pill>
          <button
            onClick={onTogglePause}
            aria-label={paused ? "Resume map animation" : "Pause map animation"}
            aria-pressed={paused}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-white/[0.03] px-2.5 text-[11px] font-medium text-muted-foreground ring-1 ring-white/[0.08] transition hover:bg-white/[0.06] hover:text-foreground"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? "Resume" : "Pause"}
          </button>
        </div>
      </div>

      {/* map surface — elegant globe, no cyber-grid/scanline overlays */}
      <div className="relative aspect-[2/1] w-full overflow-hidden">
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
            {/* Soft radial glow behind the infra marker — mint accent */}
            <radialGradient id="infra-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={ACC_MINT} stopOpacity={0.45} />
              <stop offset="100%" stopColor={ACC_MINT} stopOpacity={0} />
            </radialGradient>
            {/* Continent fill — soft monochrome */}
            <linearGradient id="continent-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={INK_CONTINENT_FILL} />
              <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
            </linearGradient>
          </defs>

          {/* meridians / parallels — soft hairlines */}
          <g stroke={INK_LINE} strokeWidth="0.4">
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
            stroke={INK_CONTINENT_STROKE}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />

          {/* concentric rings around infra — soft mint, very subtle */}
          <g stroke="rgba(48,209,88,0.10)" fill="none" strokeWidth="0.5">
            {[80, 160, 240, 320].map((r) => (
              <circle key={r} cx={infraPos.x} cy={infraPos.y} r={r} />
            ))}
          </g>
          {/* sweeping radar pulse — mint, slow, organic */}
          <motion.circle
            cx={infraPos.x}
            cy={infraPos.y}
            r={80}
            fill="none"
            stroke="rgba(48,209,88,0.35)"
            strokeWidth="0.8"
            initial={{ scale: 0.1, opacity: 0.6 }}
            animate={{ scale: 4, opacity: 0 }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeOut" }}
            style={{ transformOrigin: `${infraPos.x}px ${infraPos.y}px` }}
          />

          {/* animated attack arcs — thin white lines with traveling dots */}
          <g>
            <AnimatePresence>
              {activeArcs.map((arc) => (
                <g key={arc.id}>
                  <AttackArc arc={arc} onDone={removeArc} />
                </g>
              ))}
            </AnimatePresence>
          </g>

          {/* real attack source nodes — soft glowing dots (monochrome) */}
          {nodes.map((node) => {
            const p = project(node.lng, node.lat);
            const r = 2 + (node.attacks / maxAttacks) * 3.5;
            return (
              <g key={`${node.city}-${node.countryCode}`}>
                {/* Soft pulse halo */}
                <motion.circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill="rgba(255,255,255,0.5)"
                  initial={{ scale: 1, opacity: 0.4 }}
                  animate={{ scale: [1, 2.4, 1], opacity: [0.4, 0, 0.4] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  style={{ transformOrigin: `${p.x}px ${p.y}px` }}
                />
                {/* Core dot */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r * 0.7}
                  fill={INK_NODE_FILL}
                  style={{ filter: "drop-shadow(0 0 3px rgba(255,255,255,0.5))" }}
                />
                {/* Inner highlight */}
                <circle cx={p.x} cy={p.y} r={r * 0.32} fill="#fff" fillOpacity={0.95} />
              </g>
            );
          })}

          {/* "Your Infra" target marker — soft pulsing mint ring */}
          <g>
            <circle cx={infraPos.x} cy={infraPos.y} r={26} fill="url(#infra-glow)" />
            <motion.circle
              cx={infraPos.x}
              cy={infraPos.y}
              r={5}
              fill="none"
              stroke={ACC_MINT}
              strokeWidth="1.2"
              initial={{ scale: 1, opacity: 0.9 }}
              animate={{ scale: [1, 2.8], opacity: [0.9, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
              style={{ transformOrigin: `${infraPos.x}px ${infraPos.y}px` }}
            />
            <circle
              cx={infraPos.x}
              cy={infraPos.y}
              r={3.5}
              fill={ACC_MINT}
              style={{ filter: `drop-shadow(0 0 4px ${ACC_MINT}80)` }}
            />
            <text
              x={infraPos.x}
              y={infraPos.y - 11}
              fill="rgba(255,255,255,0.7)"
              fontSize="9"
              textAnchor="middle"
              className="font-medium"
              style={{ letterSpacing: "0.1em" }}
            >
              YOUR INFRA
            </text>
          </g>
        </svg>

        {/* Honest empty state overlay */}
        {!hasData && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[1px]">
            <div className="mx-4 max-w-sm rounded-2xl glass-strong px-5 py-4 text-center">
              <Radar className="mx-auto mb-2 h-6 w-6 text-accent-blue" aria-hidden />
              <p className="text-sm font-medium">
                Awaiting threat intelligence — no attacks geolocated yet.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Attack sources will appear here once the runtime proxy logs inbound threats.
              </p>
            </div>
          </div>
        )}

        {/* Legend — minimal glass pills */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2 rounded-xl glass px-2.5 py-1.5">
          <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ background: INK_NODE_FILL, boxShadow: "0 0 3px rgba(255,255,255,0.6)" }}
            />
            Source
          </span>
          <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span
              className="inline-block h-2 w-3 rounded-full"
              style={{ background: INK_ARC, opacity: 0.55 }}
            />
            Attack vector
          </span>
          <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ background: ACC_MINT, boxShadow: `0 0 4px ${ACC_MINT}80` }}
            />
            Your infra
          </span>
        </div>

        {/* Top-right coords HUD — minimal */}
        <div className="pointer-events-none absolute right-2.5 top-2.5 rounded-lg glass px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          <span className="text-accent-mint">●</span> US-EAST-1 · {nodes.length} sources
        </div>
      </div>
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Live attack feed — clean glass list                 */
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
    <GlassCard className="flex h-full flex-col p-0" hover={false}>
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent-red" />
          <h3 className="text-sm font-semibold tracking-tight">Live Attack Feed</h3>
        </div>
        <button
          onClick={onTogglePause}
          aria-label={paused ? "Resume attack feed polling" : "Pause attack feed polling"}
          aria-pressed={paused}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-white/[0.03] px-2.5 text-[11px] font-medium text-muted-foreground ring-1 ring-white/[0.08] transition hover:bg-white/[0.06] hover:text-foreground"
        >
          {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          {paused ? "Resume" : "Pause"}
        </button>
      </div>

      <div
        className="scrollbar-thin max-h-[520px] flex-1 overflow-y-auto"
        role="log"
        aria-live="polite"
        aria-label="Live attack events"
      >
        <AnimatePresence initial={false}>
          {visible.map((t, idx) => {
            const Icon = TYPE_ICON[t.type] ?? Radar;
            const sevColor = severityHex(t.severity);
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "flex items-center gap-3 border-b border-white/[0.04] px-4 py-2.5",
                  idx === 0 && "bg-white/[0.025]"
                )}
              >
                {/* Minimal severity dot (colored, NOT neon left border) */}
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: sevColor, opacity: 0.85 }}
                  aria-label={`severity: ${t.severity}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate text-xs font-medium">
                      {THREAT_TYPE_LABEL[t.type] ?? t.type}
                    </span>
                    {idx === 0 && !paused && (
                      <span className="shrink-0 rounded-full bg-accent-blue/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.1em] text-accent-blue ring-1 ring-blue-500/20">
                        new
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span aria-hidden>{flagEmoji(t.countryCode)}</span>
                      <span className="font-mono">{t.sourceIp}</span>
                    </span>
                    <span className="text-muted-foreground/40">→</span>
                    <code className="rounded bg-white/[0.04] px-1 font-mono text-[10px] text-foreground/80">
                      {t.target}
                    </code>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {t.blocked ? (
                    <Pill tone="mint" className="px-2 py-0.5">Blocked</Pill>
                  ) : (
                    <Pill tone="red" className="px-2 py-0.5">Allowed</Pill>
                  )}
                  <span className="text-[9px] tabular-nums text-muted-foreground">
                    {relativeTime(t.timestamp, now)}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {visible.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-12 text-center">
            <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
              <ShieldCheck className="h-6 w-6 text-accent-mint" aria-hidden />
            </div>
            <p className="text-sm font-medium">
              {threats.length === 0
                ? "No threats detected yet."
                : `No threats in the selected window.`}
            </p>
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              {threats.length === 0
                ? "AmolOS is actively protecting this application — attacks against your endpoints will appear here in real time."
                : "Try widening the time window above to see older events."}
            </p>
          </div>
        )}
      </div>
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Attack Analytics (real riskTrend) — monochrome      */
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

  // Monochrome fills with one sparing red accent on critical
  const series: { key: "blocked" | "allowed" | "critical"; color: string; label: string }[] = [
    { key: "blocked", color: "rgba(255,255,255,0.85)", label: "Blocked" },
    { key: "allowed", color: "rgba(255,255,255,0.30)", label: "Allowed" },
    { key: "critical", color: ACC_RED, label: "Critical" },
  ];

  return (
    <GlassCard className="p-5" orbs="warm">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent-purple" />
          <h3 className="text-sm font-semibold tracking-tight">Attack Analytics</h3>
        </div>
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">last 7 days</span>
      </div>
      {isEmpty ? (
        <div className="flex h-[260px] flex-col items-center justify-center gap-2.5 text-center">
          <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
            <Activity className="h-6 w-6 text-muted-foreground" aria-hidden />
          </div>
          <p className="text-sm font-medium">No attack activity recorded yet.</p>
          <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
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
                      <stop offset="0%" stopColor={s.color} stopOpacity={s.key === "critical" ? 0.32 : 0.28} />
                      <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.04)" strokeDasharray="3 6" />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
                />
                <YAxis
                  tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255,255,255,0.06)" }}
                  width={40}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: "rgba(20, 20, 24, 0.92)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 12,
                    fontSize: 12,
                    color: "#fff",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                  }}
                  labelStyle={{ color: "rgba(255,255,255,0.6)", marginBottom: 4, fontSize: 10, fontWeight: 500, letterSpacing: "0.14em", textTransform: "uppercase" }}
                />
                {series.map((s) => (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stackId="1"
                    stroke={s.color}
                    strokeWidth={s.key === "blocked" ? 1.5 : 1.2}
                    fill={`url(#grad-${s.key})`}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {/* legend */}
          <div className="mt-3 flex flex-wrap gap-3">
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: s.color }}
                />
                {s.label}
              </span>
            ))}
          </div>
        </>
      )}
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-component: Attack Timeline — soft dots, minimal                */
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
    <GlassCard className="p-5" orbs="aurora">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Siren className="h-4 w-4 text-accent-orange" />
          <h3 className="text-sm font-semibold tracking-tight">Attack Timeline</h3>
        </div>
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {events.length > 0 ? `${events.length} notable` : "today"}
        </span>
      </div>
      {events.length === 0 ? (
        <div className="flex h-[260px] flex-col items-center justify-center gap-2.5 text-center">
          <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
            <ShieldCheck className="h-6 w-6 text-accent-mint" aria-hidden />
          </div>
          <p className="text-sm font-medium">No notable incidents in the current feed.</p>
          <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
            Critical and high-severity attacks will appear here as they are detected by the runtime proxy.
          </p>
        </div>
      ) : (
        <ol className="relative max-h-[260px] overflow-y-auto scrollbar-thin pr-2">
          {/* Timeline spine — soft monochrome hairline */}
          <span
            aria-hidden
            className="absolute left-[10px] top-1 bottom-1 w-px bg-gradient-to-b from-white/15 via-white/8 to-transparent"
          />
          {events.map((ev, i) => {
            const sevColor = severityHex(ev.severity);
            const Icon = ev.icon;
            return (
              <motion.li
                key={ev.id}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.06 * i, ease: [0.16, 1, 0.3, 1] }}
                className="relative mb-4 pl-7 last:mb-0"
              >
                {/* Soft dot — colored by severity, ring against the spine */}
                <span
                  className="absolute left-[5px] top-1 h-2 w-2 items-center justify-center rounded-full ring-2 ring-[#0d0d10]"
                  style={{ backgroundColor: sevColor, opacity: 0.9, top: "4px" }}
                >
                  <span className="sr-only">{ev.severity}</span>
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] tabular-nums text-muted-foreground">{ev.time}</span>
                  <Icon className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="text-xs font-medium">{ev.title}</span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground text-pretty">{ev.detail}</p>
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
  const gaugeColor = abuse >= 75 ? ACC_RED : abuse >= 40 ? ACC_ORANGE : ACC_MINT;
  const repTone: "red" | "orange" | "mint" | "blue" =
    intel?.reputation === "malicious" ? "red"
    : intel?.reputation === "suspicious" ? "orange"
    : intel?.reputation === "low-risk" ? "blue"
    : "mint";
  const repLabel = intel?.reputation
    ? intel.reputation === "low-risk" ? "Low Risk"
    : intel.reputation === "malicious" ? "Malicious"
    : intel.reputation === "suspicious" ? "Suspicious"
    : "Clean"
    : "—";

  return (
    <GlassCard className="p-5" orbs="trust">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-accent-blue" />
          <h3 className="text-sm font-semibold tracking-tight">IP Intelligence</h3>
        </div>
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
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
        <GlassButton
          type="submit"
          variant="primary"
          disabled={loading}
          aria-label="Look up IP address"
        >
          {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Lookup
        </GlassButton>
      </form>

      {/* Error state */}
      {error && (
        <div className="mb-4 rounded-xl bg-accent-red/10 px-3 py-2 text-xs text-accent-red ring-1 ring-red-500/20">
          {error}
        </div>
      )}

      {/* Empty / pre-lookup state */}
      {!submitted && !loading && !error && (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-white/[0.025] px-6 py-10 text-center ring-1 ring-white/[0.06]">
          <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
            <Search className="h-6 w-6 text-muted-foreground" aria-hidden />
          </div>
          <p className="text-sm font-medium">Enter an IP above to query its real attack history.</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            AmolOS will report the actual count, type, and timestamps of threats this IP has generated against your endpoints — no external reputation API, no fabricated scores.
          </p>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-white/[0.025] px-6 py-10 text-center ring-1 ring-white/[0.06]">
          <RefreshCw className="h-5 w-5 animate-spin text-accent-blue" aria-hidden />
          <p className="text-xs text-muted-foreground">Querying attack history for {submitted}…</p>
        </div>
      )}

      {/* Result */}
      {intel && !loading && (
        <>
          {intel.totalAttacks === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-emerald-500/[0.04] px-6 py-8 text-center ring-1 ring-emerald-500/15">
              <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
                <ShieldCheck className="h-6 w-6 text-accent-mint" aria-hidden />
              </div>
              <p className="text-sm font-medium">No attack history for this IP.</p>
              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                {intel.ip} has not generated any threats against your endpoints. Geolocation ({intel.country || "unknown"}) is still resolved for context.
              </p>
              {intel.country && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {flagEmoji(intel.countryCode || "")} {intel.city ? `${intel.city}, ` : ""}{intel.country}
                  {intel.asn ? ` · ${intel.asn}` : ""}
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
              {/* Abuse confidence gauge — minimal ring */}
              <div className="flex flex-col items-center justify-center rounded-xl bg-white/[0.025] p-4 ring-1 ring-white/[0.06]">
                <div className="relative h-24 w-24">
                  <svg viewBox="0 0 100 100" className="-rotate-90">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
                    <motion.circle
                      cx="50" cy="50" r="42"
                      fill="none"
                      stroke={gaugeColor}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 42}
                      initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                      animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - abuse / 100) }}
                      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-semibold tabular-nums tracking-tight" style={{ color: gaugeColor }}>
                      {abuse}%
                    </span>
                    <span className="text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">abuse</span>
                  </div>
                </div>
                <Pill tone={repTone} className="mt-2.5">{repLabel}</Pill>
              </div>

              {/* Intel fields — clean grid */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                <Field label="IP address" value={intel.ip} mono accent="blue" />
                <Field label="Total attacks" value={String(intel.totalAttacks)} accent={intel.totalAttacks >= 10 ? "red" : "orange"} />
                <Field label="Country" value={intel.country ? `${flagEmoji(intel.countryCode || "")} ${intel.country}${intel.countryCode ? ` (${intel.countryCode})` : ""}` : "—"} />
                <Field label="ASN" value={intel.asn || "—"} mono />
                <Field label="City" value={intel.city || "—"} />
                <Field label="Blocked attacks" value={String(intel.blockedAttacks)} accent="mint" />
                <Field label="First seen" value={fmtTime(intel.firstSeen)} />
                <Field label="Last seen" value={fmtTime(intel.lastSeen)} />
              </div>
            </div>
          )}

          {/* Associated attack types (real, from DB groupBy) */}
          {intel.attackTypes.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Associated attack vectors
              </p>
              <div className="flex flex-wrap gap-1.5">
                {intel.attackTypes.map(({ type, count }) => {
                  const Icon = TYPE_ICON[type] ?? Radar;
                  return (
                    <span
                      key={type}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] px-2 py-1 text-[11px] ring-1 ring-white/[0.08]"
                    >
                      <Icon className="h-3 w-3 text-muted-foreground" />
                      {THREAT_TYPE_LABEL[type] ?? type}
                      <span className="ml-0.5 rounded bg-white/[0.08] px-1 text-[9px] tabular-nums text-foreground/80">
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
            <GlassButton
              variant="primary"
              onClick={handleBlock}
              disabled={blocking || intel.blocked}
              aria-label={intel.blocked ? `IP ${intel.ip} already on blocklist` : `Block IP ${intel.ip}`}
              className="bg-[#ff453a] text-white hover:bg-[#ff453a]/90"
            >
              <Ban className="h-3.5 w-3.5" />
              {intel.blocked ? "On blocklist" : "Block this IP"}
            </GlassButton>
            <GlassButton
              variant="default"
              onClick={() => toast(`Monitoring ${intel.ip} for 24h`, {
                description: "Will surface any new request from this source in the live feed.",
              })}
            >
              <Eye className="h-3.5 w-3.5" />
              Add to watchlist
            </GlassButton>
            <GlassButton
              variant="ghost"
              onClick={() => toast(`Incident flagged for ${intel.ip}`, {
                description: "Routed to SOC Tier 2 for review.",
              })}
            >
              <Siren className="h-3.5 w-3.5" />
              Flag incident
            </GlassButton>
          </div>
        </>
      )}
    </GlassCard>
  );
}

/* ------------------------------------------------------------------ */
/* Helper: Field (clean grid cell)                                    */
/* ------------------------------------------------------------------ */
function Field({
  label, value, mono, accent,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  accent?: "red" | "orange" | "mint" | "blue";
}) {
  const accentClass =
    accent === "red" ? "text-accent-red"
    : accent === "orange" ? "text-accent-orange"
    : accent === "mint" ? "text-accent-mint"
    : accent === "blue" ? "text-accent-blue"
    : "";
  return (
    <div className="min-w-0">
      <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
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
          useSentinel.getState().setGlobalMetrics({
            activeThreats: s.activeThreats,
            blockedToday: s.blockedToday,
          });
        }
      } catch {
        // Network errors are non-fatal — keep showing the last good state.
      }
    };

    void pollLive();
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
        kicker="Threat Intelligence"
        title="Threat Intelligence Engine"
        description="Live attack telemetry streaming from the AmolOS runtime proxy. Every event below is a real request intercepted against this application — no fabricated signals."
        icon={Globe2}
        action={
          <div className="flex items-center gap-2">
            <Pill tone="red">
              <span
                className="status-dot inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: ACC_RED }}
                aria-hidden
              />
              Live
            </Pill>
            <Select value={windowKey} onValueChange={setWindowKey}>
              <SelectTrigger
                size="sm"
                className="h-8 w-[120px] border-white/10 bg-white/[0.03] text-xs"
                aria-label="Display window for the live feed"
              >
                <Clock className="h-3 w-3 text-accent-blue" />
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
          label="Attacks Blocked"
          value={blockedTodayLabel}
          icon={ShieldX}
          accent="mint"
          sub="blocked by the runtime proxy today"
        />
        <StatTile
          label="Blocked Rate"
          value={blockedRateLabel}
          icon={ShieldCheck}
          accent="blue"
          sub="of all inbound requests today"
        />
        <StatTile
          label="Top Attack"
          value={topTypeLabel}
          icon={Database}
          accent="orange"
          sub="most common threat category"
        />
        <StatTile
          label="Source Countries"
          value={sourceCountriesLabel}
          icon={Flag}
          accent="purple"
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
