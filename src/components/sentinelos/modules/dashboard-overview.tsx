"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ShieldCheck,
  ShieldAlert,
  Bug,
  CheckCircle2,
  Activity,
  Play,
  Loader2,
  Cpu,
  Layers,
} from "lucide-react";
import {
  GlassCard,
  SectionHeader,
  StatTile,
  SeverityBadge,
  ScoreGauge,
  Pill,
  StatusDot,
} from "@/components/sentinelos/shared";
import {
  VULNERABILITIES,
  DEPENDENCIES,
  COMPLIANCE,
  AGENTS,
} from "@/lib/sentinelos/data";
import type {
  AttackTrend,
  ComplianceFramework,
  Severity,
  Vulnerability,
} from "@/lib/sentinelos/types";
import { useSentinel } from "@/lib/sentinelos/store";
import { cn } from "@/lib/utils";

// ---------- palette (cyber) ----------
const CY = "#22e3ff";
const AM = "#ffb020";
const RD = "#ff3860";
const OR = "#ff7a3d";
const VL = "#8b5cff";
const EM = "#00ffa3";

function scoreColorHex(s: number): string {
  if (s >= 90) return EM;
  if (s >= 80) return CY;
  if (s >= 70) return AM;
  return RD;
}

function severityHex(s: Severity): string {
  switch (s) {
    case "critical":
      return RD;
    case "high":
      return OR;
    case "medium":
      return AM;
    case "low":
      return CY;
    case "info":
      return VL;
    default:
      return CY;
  }
}

const BREAKDOWN: { label: string; score: number }[] = [
  { label: "Injection Defense", score: 92 },
  { label: "Auth & Session", score: 88 },
  { label: "Headers & Transport", score: 95 },
  { label: "Dependencies", score: 74 },
  { label: "Secrets", score: 90 },
  { label: "Compliance", score: 92 },
];

function seedTrend(): AttackTrend[] {
  const now = Date.now();
  const base = [
    { blocked: 14200, allowed: 820, critical: 38 },
    { blocked: 15890, allowed: 760, critical: 41 },
    { blocked: 12450, allowed: 940, critical: 29 },
    { blocked: 18730, allowed: 1120, critical: 52 },
    { blocked: 16980, allowed: 690, critical: 34 },
    { blocked: 20110, allowed: 850, critical: 47 },
    { blocked: 19440, allowed: 770, critical: 39 },
  ];
  return base.map((b, i) => ({
    t: new Date(now - (6 - i) * 24 * 60 * 60 * 1000).toISOString(),
    blocked: b.blocked,
    allowed: b.allowed,
    critical: b.critical,
  }));
}

function fmtDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
  });
}

// ---------- chart tooltip (typed, glass) ----------
interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="glass-strong rounded-lg px-3 py-2 text-xs shadow-xl">
      {label !== undefined && label !== "" && (
        <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: p.color }}
            />
            <span className="text-muted-foreground capitalize">{p.name}</span>
            <span className="ml-auto font-mono font-semibold tabular-nums">
              {typeof p.value === "number" ? p.value.toLocaleString() : p.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- breakdown bar ----------
function BreakdownBar({
  label,
  score,
  delay,
}: {
  label: string;
  score: number;
  delay: number;
}) {
  const color = scoreColorHex(score);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span
          className="font-mono text-xs font-semibold tabular-nums"
          style={{ color }}
        >
          {score}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 1, delay, ease: [0.22, 1, 0.36, 1] }}
          className="h-full rounded-full"
          style={{ background: color, boxShadow: `0 0 8px ${color}66` }}
        />
      </div>
    </div>
  );
}

// ---------- vulnerability row ----------
const STATUS_TONE: Record<
  Vulnerability["status"],
  "emerald" | "amber" | "cyan" | "muted"
> = {
  open: "amber",
  patching: "cyan",
  resolved: "emerald",
  accepted: "muted",
};
const STATUS_LABEL: Record<Vulnerability["status"], string> = {
  open: "Open",
  patching: "Patching",
  resolved: "Resolved",
  accepted: "Accepted",
};

function VulnRow({ v, index }: { v: Vulnerability; index: number }) {
  return (
    <motion.li
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: 0.04 * Math.min(index, 8) }}
      className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-white/[0.04]"
    >
      <SeverityBadge severity={v.severity} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{v.title}</p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">
          {v.file}:{v.line}
        </p>
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <span className="font-mono text-[10px] text-muted-foreground">
          {v.cwe}
        </span>
        <Pill tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Pill>
      </div>
      <Pill tone={STATUS_TONE[v.status]} className="shrink-0 sm:hidden">
        {STATUS_LABEL[v.status].slice(0, 4)}
      </Pill>
    </motion.li>
  );
}

// ---------- compliance row ----------
function complianceTone(
  s: ComplianceFramework["status"]
): "emerald" | "amber" | "red" {
  if (s === "compliant") return "emerald";
  if (s === "warning") return "amber";
  return "red";
}
function complianceHex(s: ComplianceFramework["status"]): string {
  if (s === "compliant") return EM;
  if (s === "warning") return AM;
  return RD;
}

function ComplianceRow({
  f,
  delay,
}: {
  f: ComplianceFramework;
  delay: number;
}) {
  const pct = Math.round((f.passed / f.controls) * 100);
  const color = complianceHex(f.status);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className="space-y-2 rounded-lg p-3 ring-1 ring-white/5 transition hover:ring-white/10"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{f.name}</p>
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {f.short}
          </p>
        </div>
        <Pill tone={complianceTone(f.status)}>{f.status}</Pill>
      </div>
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{
              duration: 1,
              delay: delay + 0.1,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="h-full rounded-full"
            style={{ background: color, boxShadow: `0 0 6px ${color}55` }}
          />
        </div>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {f.passed}/{f.controls}
        </span>
      </div>
      <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
        <span>{pct}% passed</span>
        <span>
          next audit{" "}
          <span className="text-foreground/80">{f.nextAudit}</span>
        </span>
      </div>
    </motion.div>
  );
}

// ---------- agent tile ----------
type AgentLike = (typeof AGENTS)[number];

function AgentTile({ agent, index }: { agent: AgentLike; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05 * index }}
      className="relative overflow-hidden rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/5 transition hover:ring-cyan-500/30"
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-mono text-sm font-bold text-black/85 ring-2 ring-white/10",
            agent.avatar
          )}
        >
          {agent.name[0]}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold">{agent.name}</p>
            <StatusDot status={agent.status} />
          </div>
          <p className="truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {agent.role}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Tasks today
          </p>
          <p className="font-mono text-lg font-bold tabular-nums">
            {agent.tasksToday}
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Mitigated
          </p>
          <p className="font-mono text-lg font-bold tabular-nums accent-emerald">
            {agent.threatsMitigated}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

// ---------- main module ----------
export function DashboardOverview() {
  const setGlobalMetrics = useSentinel((s) => s.setGlobalMetrics);
  const [activeThreats, setActiveThreats] = useState<number>(12);
  const [trend, setTrend] = useState<AttackTrend[]>(seedTrend);
  const [scanning, setScanning] = useState<boolean>(false);

  // live: active threats random walk (subtle, every ~4.5s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveThreats((prev) => {
        const delta = Math.floor(Math.random() * 5) - 2; // -2..+2
        return Math.max(3, Math.min(40, prev + delta));
      });
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  // sync live count to global store so topbar reflects it
  useEffect(() => {
    setGlobalMetrics({ activeThreats });
  }, [activeThreats, setGlobalMetrics]);

  // live: append a new risk-trend point periodically (keep 7 visible)
  useEffect(() => {
    const id = window.setInterval(() => {
      setTrend((prev) => {
        const last = prev[prev.length - 1];
        const next: AttackTrend = {
          t: new Date().toISOString(),
          blocked: Math.max(
            8000,
            last.blocked + Math.floor((Math.random() - 0.4) * 3000)
          ),
          allowed: Math.max(
            200,
            last.allowed + Math.floor((Math.random() - 0.5) * 300)
          ),
          critical: Math.max(
            5,
            last.critical + Math.floor((Math.random() - 0.5) * 15)
          ),
        };
        return [...prev.slice(1), next];
      });
    }, 9000);
    return () => window.clearInterval(id);
  }, []);

  const runScan = () => {
    if (scanning) return;
    setScanning(true);
    window.setTimeout(() => setScanning(false), 2600);
  };

  const chartData = trend.map((p) => ({ ...p, day: fmtDay(p.t) }));

  return (
    <section
      className="space-y-6"
      aria-label="Security overview dashboard"
    >
      {/* 1. Header */}
      <SectionHeader
        kicker="SECURITY // COMMAND CENTER"
        title="Security Overview"
        description="Real-time posture across code, cloud, and runtime. Sentinel agents are continuously scanning, blocking, and patching."
        icon={Activity}
        action={
          <div className="flex items-center gap-2">
            <Pill tone="emerald">
              <span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-current" />
              Live
            </Pill>
            <button
              onClick={runScan}
              disabled={scanning}
              aria-label="Run full security scan"
              className="cyber-frame group inline-flex items-center gap-2 rounded-lg bg-cyan-500/10 px-3.5 py-2 text-sm font-medium text-cyan-200 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/20 disabled:opacity-70"
            >
              {scanning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {scanning ? "Scanning…" : "Run full scan"}
            </button>
          </div>
        }
      />

      {/* 2. Stat tiles */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Security Score"
          value={87}
          delta={{ value: "+3", positive: true }}
          icon={ShieldCheck}
          accent="emerald"
          sub="Posture A+"
        />
        <StatTile
          label="Active Threats"
          value={activeThreats}
          delta={{ value: "-4", positive: true }}
          icon={ShieldAlert}
          accent="red"
          sub="Live · auto-mitigating"
        />
        <StatTile
          label="Open Vulnerabilities"
          value={8}
          delta={{ value: "-2", positive: true }}
          icon={Bug}
          accent="amber"
          sub="3 critical"
        />
        <StatTile
          label="Compliance"
          value={
            <span>
              92<span className="text-xl">%</span>
            </span>
          }
          delta={{ value: "+1", positive: true }}
          icon={CheckCircle2}
          accent="cyan"
          sub="4 of 5 frameworks"
        />
      </div>

      {/* 3. Main grid: score breakdown + active vulns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* LEFT span-2 */}
        <GlassCard className="p-5 lg:col-span-2" delay={0.18}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Security Score Breakdown
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                6 dimensions · weighted
              </p>
            </div>
            <Pill tone="emerald">Posture A+</Pill>
          </div>

          {/* gauge + breakdown bars */}
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <div className="flex shrink-0 items-center justify-center">
              <ScoreGauge score={87} size={160} />
            </div>
            <div className="w-full space-y-3">
              {BREAKDOWN.map((b, i) => (
                <BreakdownBar
                  key={b.label}
                  label={b.label}
                  score={b.score}
                  delay={0.3 + i * 0.08}
                />
              ))}
            </div>
          </div>

          {/* risk trend */}
          <div className="mt-6 border-t border-white/5 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold tracking-tight">
                  Risk Trend
                </h3>
                <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Blocked · allowed · critical · 7d
                </p>
              </div>
              <div className="hidden items-center gap-3 font-mono text-[10px] text-muted-foreground sm:flex">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: CY }} />
                  Blocked
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: AM }} />
                  Allowed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: RD }} />
                  Critical
                </span>
              </div>
            </div>
            <div
              className="h-[200px] w-full"
              aria-label="Risk trend area chart, last 7 days"
              role="img"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 4, right: 8, bottom: 0, left: -16 }}
                >
                  <defs>
                    <linearGradient id="g-blocked" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CY} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={CY} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-allowed" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={AM} stopOpacity={0.3} />
                      <stop offset="100%" stopColor={AM} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="g-critical" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={RD} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={RD} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(255,255,255,0.05)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="day"
                    tick={{
                      fill: "rgba(255,255,255,0.45)",
                      fontSize: 10,
                      fontFamily: "monospace",
                    }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{
                      fill: "rgba(255,255,255,0.45)",
                      fontSize: 10,
                      fontFamily: "monospace",
                    }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`
                    }
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{
                      stroke: "rgba(34,227,255,0.2)",
                      strokeWidth: 1,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="blocked"
                    name="blocked"
                    stroke={CY}
                    strokeWidth={2}
                    fill="url(#g-blocked)"
                    isAnimationActive
                    animationDuration={600}
                  />
                  <Area
                    type="monotone"
                    dataKey="allowed"
                    name="allowed"
                    stroke={AM}
                    strokeWidth={1.5}
                    fill="url(#g-allowed)"
                    isAnimationActive
                    animationDuration={600}
                  />
                  <Area
                    type="monotone"
                    dataKey="critical"
                    name="critical"
                    stroke={RD}
                    strokeWidth={1.5}
                    fill="url(#g-critical)"
                    isAnimationActive
                    animationDuration={600}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </GlassCard>

        {/* RIGHT: active vulnerabilities */}
        <GlassCard className="flex flex-col p-5" delay={0.24}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Active Vulnerabilities
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                {VULNERABILITIES.length} findings · 3 critical
              </p>
            </div>
            <Pill tone="amber">Triage</Pill>
          </div>
          <ul
            className="scrollbar-thin mt-3 max-h-[440px] flex-1 space-y-1 overflow-y-auto pr-1"
            aria-label="Active vulnerabilities list"
          >
            {VULNERABILITIES.map((v, i) => (
              <VulnRow key={v.id} v={v} index={i} />
            ))}
          </ul>
        </GlassCard>
      </div>

      {/* 4. Second grid: dependency health + compliance status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* dependency health */}
        <GlassCard className="p-5" delay={0.3}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Dependency Health
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                {DEPENDENCIES.length} packages · 5 with advisories
              </p>
            </div>
            <Pill tone="cyan">
              <Layers className="h-3 w-3" />
              SCA
            </Pill>
          </div>
          <div
            className="mt-4 h-[280px] w-full"
            aria-label="Dependency vulnerability counts"
            role="img"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={DEPENDENCIES}
                margin={{ top: 0, right: 24, bottom: 0, left: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.05)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{
                    fill: "rgba(255,255,255,0.45)",
                    fontSize: 10,
                    fontFamily: "monospace",
                  }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{
                    fill: "rgba(255,255,255,0.7)",
                    fontSize: 11,
                    fontFamily: "monospace",
                  }}
                  tickLine={false}
                  axisLine={false}
                  width={88}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                />
                <Bar
                  dataKey="vulns"
                  name="vulns"
                  radius={[0, 4, 4, 0]}
                  barSize={14}
                >
                  {DEPENDENCIES.map((d, i) => (
                    <Cell
                      key={i}
                      fill={
                        d.vulns === 0
                          ? "rgba(255,255,255,0.12)"
                          : severityHex(d.severity)
                      }
                    />
                  ))}
                  <LabelList
                    dataKey="vulns"
                    position="right"
                    fill="rgba(255,255,255,0.55)"
                    fontSize={10}
                    fontFamily="monospace"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* compliance status */}
        <GlassCard className="p-5" delay={0.34}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Compliance Status
              </h2>
              <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                5 frameworks · 624/665 controls
              </p>
            </div>
            <Pill tone="emerald">
              <CheckCircle2 className="h-3 w-3" />
              94%
            </Pill>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {COMPLIANCE.map((f, i) => (
              <ComplianceRow key={f.id} f={f} delay={0.4 + i * 0.06} />
            ))}
          </div>
        </GlassCard>
      </div>

      {/* 5. Agent activity fleet strip */}
      <GlassCard className="p-5" delay={0.4}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">
              Agent Activity
            </h2>
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              5 AI agents · fleet status
            </p>
          </div>
          <Pill tone="magenta">
            <Cpu className="h-3 w-3" />
            Autonomous
          </Pill>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {AGENTS.map((a, i) => (
            <AgentTile key={a.id} agent={a} index={i} />
          ))}
        </div>
      </GlassCard>
    </section>
  );
}
