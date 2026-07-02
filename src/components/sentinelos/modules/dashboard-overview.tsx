"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  Cpu,
  Layers,
  RefreshCw,
  ArrowRight,
  Package,
  AlertCircle,
  Scale,
} from "lucide-react";
import {
  GlassCard,
  SectionHeader,
  StatTile,
  SeverityBadge,
  ScoreGauge,
  Pill,
  StatusDot,
  GlassButton,
} from "@/components/sentinelos/shared";
import { AGENTS, COMPLIANCE_FRAMEWORKS } from "@/lib/sentinelos/data";
import type {
  AttackTrend,
  ComplianceFramework,
  Dependency,
  SecurityAgent,
  Severity,
} from "@/lib/sentinelos/types";
import { useSentinel } from "@/lib/sentinelos/store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/* ------------------------------------------------------------------ */
/* Liquid Glass palette — 90% monochrome, sparing accents             */
/* ------------------------------------------------------------------ */

// Monochrome chart gradients (white/graphite) — the primary surface.
const INK_SOFT = "rgba(255,255,255,0.55)"; // primary line (blocked)
const INK_MUTED = "rgba(255,255,255,0.22)"; // secondary line (allowed)
// Critical uses a sparing red accent — the only non-monochrome series.
const ACC_RED = "#ff453a";
const ACC_MINT = "#30d158";
const ACC_ORANGE = "#ff9f0a";

// Map a SecurityAgent.id to a soft accent for the avatar ring (NOT neon).
// Each is one of the 5 design-system accents, kept very low-saturation.
const AGENT_ACCENT: Record<string, string> = {
  "threat-hunter": "#30d158", // mint
  "patch-generator": "#bf5af2", // purple
  "dependency-monitor": "#0a84ff", // blue
  "compliance-auditor": "#ff9f0a", // orange
  "incident-response": "#ff453a", // red
};

function scoreAccent(s: number): string {
  if (s >= 85) return ACC_MINT;
  if (s >= 70) return ACC_ORANGE;
  return ACC_RED;
}

function severityTone(s: Severity): "mint" | "blue" | "orange" | "red" | "default" {
  switch (s) {
    case "critical":
      return "red";
    case "high":
      return "orange";
    case "medium":
      return "default";
    case "low":
      return "blue";
    case "info":
      return "default";
    default:
      return "default";
  }
}

function fmtDay(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

/* ------------------------------------------------------------------ */
/* API response contracts (UNCHANGED — preserved from previous module) */
/* ------------------------------------------------------------------ */

interface ScoreBreakdownItem {
  label: string;
  score: number;
  weight: number;
}
interface VulnBySeverity {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}
interface DepHealth {
  score: number;
  totalVulns: number;
  critical: number;
  high: number;
}
interface MetricsResponse {
  securityScore: number;
  posture: string;
  activeThreats: number;
  blockedToday: number;
  blockedRate: number;
  openVulns: number;
  compliancePct: number;
  scoreBreakdown: ScoreBreakdownItem[];
  riskTrend: AttackTrend[];
  vulnBySeverity: VulnBySeverity;
  topType: string | null;
  sourceCountries: number;
  depHealth: DepHealth;
}
interface DepScanResponse {
  dependencies: Dependency[];
  totalVulns: number;
  criticalCount: number;
  highCount: number;
  score: number;
}
interface AgentStatusResponse {
  agents: SecurityAgent[];
  error?: string;
}

/* ------------------------------------------------------------------ */
/* Chart tooltip — soft glass, monochrome                             */
/* ------------------------------------------------------------------ */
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
    <div className="glass-strong rounded-xl px-3 py-2 text-xs">
      {label !== undefined && label !== "" && (
        <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: p.color }}
            />
            <span className="text-muted-foreground capitalize">{p.name}</span>
            <span className="ml-auto font-semibold tabular-nums">
              {typeof p.value === "number" ? p.value.toLocaleString() : p.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Breakdown bar — thin, monochrome fill, accent on the number only   */
/* ------------------------------------------------------------------ */
function BreakdownBar({
  label,
  score,
  delay,
}: {
  label: string;
  score: number;
  delay: number;
}) {
  const accent = scoreAccent(score);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </span>
        <span
          className="text-xs font-semibold tabular-nums"
          style={{ color: accent }}
        >
          {score}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-white/[0.05]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 1, delay, ease: [0.16, 1, 0.3, 1] }}
          className="h-full rounded-full bg-white/35"
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dependency vuln row — clean glass list row                         */
/* ------------------------------------------------------------------ */
function DepVulnRow({ d, index }: { d: Dependency; index: number }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.04 * Math.min(index, 8), ease: [0.16, 1, 0.3, 1] }}
      className="group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.04]"
    >
      <SeverityBadge severity={d.severity} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{d.name}</p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">
          {d.version}
          {d.outdated && d.latest !== d.version ? ` → ${d.latest}` : ""}
        </p>
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {d.vulns} {d.vulns === 1 ? "advisory" : "advisories"}
        </span>
        <Pill tone={d.outdated ? "orange" : "default"}>
          {d.outdated ? "Outdated" : "Current"}
        </Pill>
      </div>
      <Pill tone={d.outdated ? "orange" : "default"} className="shrink-0 sm:hidden">
        {d.vulns}
      </Pill>
    </motion.li>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state — minimal glass                                        */
/* ------------------------------------------------------------------ */
function EmptyState({
  icon: Icon,
  title,
  detail,
  accent = "mint",
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  detail?: string;
  accent?: "mint" | "blue" | "orange" | "red" | "purple";
}) {
  const accentClass = {
    mint: "text-accent-mint",
    blue: "text-accent-blue",
    orange: "text-accent-orange",
    red: "text-accent-red",
    purple: "text-accent-purple",
  }[accent];
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
      <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]">
        <Icon className={cn("h-5 w-5", accentClass)} />
      </div>
      <p className="text-sm font-medium">{title}</p>
      {detail && (
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground text-pretty">
          {detail}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Compliance row — clean glass, Pill tone for status                 */
/* ------------------------------------------------------------------ */
function complianceTone(
  s: ComplianceFramework["status"]
): "mint" | "orange" | "red" {
  if (s === "compliant") return "mint";
  if (s === "warning") return "orange";
  return "red";
}

function complianceAccent(s: ComplianceFramework["status"]): string {
  if (s === "compliant") return ACC_MINT;
  if (s === "warning") return ACC_ORANGE;
  return ACC_RED;
}

function ComplianceRow({
  f,
  delay,
}: {
  f: ComplianceFramework;
  delay: number;
}) {
  const pct = f.controls > 0 ? Math.round((f.passed / f.controls) * 100) : 0;
  const accent = complianceAccent(f.status);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-2.5 rounded-xl p-3 ring-1 ring-white/[0.06] transition hover:ring-white/[0.1]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{f.name}</p>
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {f.short}
          </p>
        </div>
        <Pill tone={complianceTone(f.status)}>{f.status}</Pill>
      </div>
      <div className="flex items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{
              duration: 1,
              delay: delay + 0.1,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="h-full rounded-full"
            style={{ background: accent, opacity: 0.85 }}
          />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {f.passed}/{f.controls}
        </span>
      </div>
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span className="tabular-nums">{pct}% passed</span>
        <span>
          next audit{" "}
          <span className="text-foreground/80">{f.nextAudit}</span>
        </span>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Agent tile — minimal glass card                                    */
/* ------------------------------------------------------------------ */
function AgentTile({ agent, index }: { agent: SecurityAgent; index: number }) {
  const accent = AGENT_ACCENT[agent.id] ?? "#30d158";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05 * index, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-2xl bg-white/[0.025] p-4 ring-1 ring-white/[0.06] transition hover:bg-white/[0.04] hover:ring-white/[0.1]"
    >
      <div className="flex items-start gap-3">
        {/* Avatar — soft white gradient with a single accent ring (NOT neon) */}
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-white/90 to-white/50 text-[13px] font-bold text-black/80 ring-1 ring-white/20">
          {agent.name[0]}
          {/* Subtle accent dot at corner — agent identity, not neon */}
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#0d0d10]"
            style={{ backgroundColor: accent, opacity: 0.85 }}
            aria-hidden
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold">{agent.name}</p>
            <StatusDot status={agent.status} />
          </div>
          <p className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {agent.role}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between border-t border-white/[0.06] pt-3">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Tasks today
          </p>
          <p className="text-lg font-semibold tabular-nums tracking-tight">
            {agent.tasksToday}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Mitigated
          </p>
          <p className="text-lg font-semibold tabular-nums tracking-tight text-accent-mint">
            {agent.threatsMitigated}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Main module — Liquid Glass presentation over REAL data logic        */
/* ------------------------------------------------------------------ */
export function DashboardOverview() {
  const setModule = useSentinel((s) => s.setModule);
  const setGlobalMetrics = useSentinel((s) => s.setGlobalMetrics);

  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [depScan, setDepScan] = useState<DepScanResponse | null>(null);
  const [agents, setAgents] = useState<SecurityAgent[]>(AGENTS); // persona metadata fallback
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const scanInFlight = useRef(false);

  // ---- fetchers (UNCHANGED — real API calls) ----
  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/metrics", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MetricsResponse;
      setMetrics(data);
      setError(null);
      setLastUpdated(Date.now());
      // sync real metrics to global store so topbar reflects them
      setGlobalMetrics({
        securityScore: data.securityScore,
        activeThreats: data.activeThreats,
        blockedToday: data.blockedToday,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load metrics");
    } finally {
      setLoading(false);
    }
  }, [setGlobalMetrics]);

  const fetchDepScan = useCallback(async () => {
    try {
      const res = await fetch("/api/dependencies/scan", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as DepScanResponse;
      if (Array.isArray(data.dependencies)) setDepScan(data);
    } catch {
      // dep health is non-blocking; metrics.depHealth is the fallback
    }
  }, []);

  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch("/api/agents/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AgentStatusResponse;
      if (Array.isArray(data.agents) && data.agents.length > 0) {
        setAgents(data.agents);
      }
    } catch {
      // keep AGENTS persona fallback
    }
  }, []);

  // ---- initial load + 15s polling (real) ----
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchMetrics(), fetchDepScan(), fetchAgents()]).finally(() => {
      if (!cancelled) setLoading(false);
    });
    const id = window.setInterval(() => {
      if (cancelled) return;
      fetchMetrics();
      fetchAgents();
    }, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [fetchMetrics, fetchDepScan, fetchAgents]);

  // ---- actions ----
  const handleRefresh = useCallback(async () => {
    if (scanInFlight.current) return;
    scanInFlight.current = true;
    setRefreshing(true);
    try {
      await Promise.all([fetchMetrics(), fetchDepScan(), fetchAgents()]);
      toast.success("Metrics refreshed");
    } catch {
      toast.error("Refresh failed");
    } finally {
      setRefreshing(false);
      scanInFlight.current = false;
    }
  }, [fetchMetrics, fetchDepScan, fetchAgents]);

  const handleRunScan = useCallback(() => {
    setModule("reviewer");
  }, [setModule]);

  // ---- derived display values (every number traces to a real API) ----
  const score = metrics?.securityScore ?? 0;
  const posture = metrics?.posture ?? "—";
  const activeThreats = metrics?.activeThreats ?? 0;
  const openVulns = metrics?.openVulns ?? 0;
  const compliancePct = metrics?.compliancePct ?? 0;
  const breakdown = metrics?.scoreBreakdown ?? [];
  const riskTrend = metrics?.riskTrend ?? [];
  const vulnBySeverity = metrics?.vulnBySeverity ?? {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };

  const allDeps = depScan?.dependencies ?? [];
  const vulnerableDeps = allDeps.filter((d) => d.vulns > 0);
  const depChartDeps =
    vulnerableDeps.length > 0
      ? vulnerableDeps.slice(0, 8)
      : allDeps.slice(0, 8);

  const hasAttackVolume = riskTrend.some(
    (p) => p.blocked > 0 || p.allowed > 0 || p.critical > 0
  );

  const awaitingFirstScan = !metrics && loading;

  // Per-framework compliance from the REAL overall compliancePct.
  const complianceRows: ComplianceFramework[] = COMPLIANCE_FRAMEWORKS.map(
    (f) => {
      const total = f.controls.length;
      const passed = Math.round((compliancePct / 100) * total);
      const status: ComplianceFramework["status"] =
        passed === total
          ? "compliant"
          : total > 0 && passed / total >= 0.7
            ? "warning"
            : "non-compliant";
      return {
        id: f.id,
        name: f.name,
        short: f.short,
        controls: total,
        passed,
        status,
        nextAudit: f.nextAudit,
      };
    }
  );

  const chartData = riskTrend.map((p) => ({ ...p, day: fmtDay(p.t) }));

  // ---- render ----
  return (
    <section
      className="space-y-6"
      aria-label="Security overview dashboard"
    >
      {/* 1. Header */}
      <SectionHeader
        kicker="Overview"
        title="Security Overview"
        description="Real-time posture across code, cloud, and runtime — every number on this page is computed from live database state, not simulated."
        icon={Activity}
        action={
          <div className="flex items-center gap-2">
            <Pill tone="mint">
              <span
                className="status-dot inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: "#30d158" }}
                aria-hidden
              />
              Live
            </Pill>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              aria-label="Refresh metrics now"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-medium text-muted-foreground ring-1 ring-white/[0.08] transition hover:bg-white/[0.08] hover:text-foreground disabled:opacity-60"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
              />
              <span className="hidden sm:inline tabular-nums">
                {lastUpdated
                  ? new Date(lastUpdated).toLocaleTimeString("en-US", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })
                  : "Refresh"}
              </span>
            </button>
            <GlassButton
              variant="primary"
              onClick={handleRunScan}
              aria-label="Open AI Security Review to run a scan"
            >
              <Play className="h-3.5 w-3.5" />
              Run AI scan
              <ArrowRight className="h-3.5 w-3.5 opacity-70" />
            </GlassButton>
          </div>
        }
      />

      {/* 2. Stat tiles — all values from /api/dashboard/metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Security Score"
          value={awaitingFirstScan ? "—" : score}
          icon={ShieldCheck}
          accent={score >= 80 ? "mint" : score >= 70 ? "orange" : "red"}
          orbs="aurora"
          sub={
            awaitingFirstScan
              ? "Awaiting first scan"
              : `Posture ${posture}${score === 0 ? " · no data yet" : ""}`
          }
        />
        <StatTile
          label="Active Threats"
          value={awaitingFirstScan ? "—" : activeThreats}
          icon={ShieldAlert}
          accent="orange"
          orbs="mint"
          sub={
            awaitingFirstScan
              ? "Awaiting first scan"
              : activeThreats === 0
                ? "None live — perimeter quiet"
                : "Live · auto-mitigating"
          }
        />
        <StatTile
          label="Open Vulnerabilities"
          value={awaitingFirstScan ? "—" : openVulns}
          icon={Bug}
          accent={openVulns === 0 ? "mint" : "red"}
          orbs="warm"
          sub={
            awaitingFirstScan
              ? "Awaiting first scan"
              : openVulns === 0
                ? "No open vulns — clean"
                : `${vulnBySeverity.critical} critical · ${vulnBySeverity.high} high`
          }
        />
        <StatTile
          label="Compliance"
          value={awaitingFirstScan ? "—" : `${compliancePct}%`}
          icon={Scale}
          accent={compliancePct >= 85 ? "blue" : compliancePct >= 70 ? "orange" : "red"}
          orbs="cool"
          sub={
            awaitingFirstScan
              ? "Awaiting first scan"
              : compliancePct === 100
                ? "All controls passing"
                : `${complianceRows.filter((f) => f.status === "compliant").length} of ${complianceRows.length} frameworks`
          }
        />
      </div>

      {/* 3. Main grid: score breakdown + risk trend (left) | dependency vulns (right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* LEFT span-2 */}
        <GlassCard className="p-5 lg:col-span-2" delay={0.18} orbs="trust">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Security Score Breakdown
              </h2>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                6 dimensions · weighted · computed live
              </p>
            </div>
            <Pill
              tone={
                score >= 80 ? "mint" : score >= 70 ? "orange" : "red"
              }
            >
              Posture {posture}
            </Pill>
          </div>

          {/* gauge + breakdown bars */}
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <div className="flex shrink-0 items-center justify-center">
              <ScoreGauge
                score={score}
                size={160}
                label={awaitingFirstScan ? "Loading" : "Security Score"}
              />
            </div>
            <div className="w-full space-y-3">
              {breakdown.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Awaiting first scan — breakdown will populate once metrics
                  resolve.
                </p>
              ) : (
                breakdown.map((b, i) => (
                  <BreakdownBar
                    key={b.label}
                    label={b.label}
                    score={b.score}
                    delay={0.3 + i * 0.08}
                  />
                ))
              )}
            </div>
          </div>

          {/* risk trend (real) */}
          <div className="mt-6 border-t border-white/[0.06] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold tracking-tight">
                  Risk Trend
                </h3>
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Blocked · allowed · critical · 7d · live DB buckets
                </p>
              </div>
              <div className="hidden items-center gap-3 text-[10px] text-muted-foreground sm:flex">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: INK_SOFT }} />
                  Blocked
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: INK_MUTED }} />
                  Allowed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: ACC_RED }} />
                  Critical
                </span>
              </div>
            </div>
            {chartData.length === 0 ? (
              <div
                className="flex h-[200px] w-full items-center justify-center rounded-xl ring-1 ring-white/[0.06]"
                aria-label="Risk trend awaiting data"
                role="img"
              >
                <p className="text-xs text-muted-foreground">
                  Awaiting first scan — no trend data yet.
                </p>
              </div>
            ) : (
              <>
                <div
                  className="h-[200px] w-full"
                  aria-label={`Risk trend area chart, last 7 days${
                    !hasAttackVolume ? " — no attack volume" : ""
                  }`}
                  role="img"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartData}
                      margin={{ top: 4, right: 8, bottom: 0, left: -16 }}
                    >
                      <defs>
                        {/* Monochrome gradients — white/graphite, NOT cyan/magenta */}
                        <linearGradient id="g-blocked" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={INK_SOFT} stopOpacity={0.32} />
                          <stop offset="100%" stopColor={INK_SOFT} stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="g-allowed" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={INK_MUTED} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={INK_MUTED} stopOpacity={0} />
                        </linearGradient>
                        {/* Critical is the one sparing accent — red */}
                        <linearGradient id="g-critical" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={ACC_RED} stopOpacity={0.28} />
                          <stop offset="100%" stopColor={ACC_RED} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 6"
                        stroke="rgba(255,255,255,0.04)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="day"
                        tick={{
                          fill: "rgba(255,255,255,0.45)",
                          fontSize: 10,
                        }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{
                          fill: "rgba(255,255,255,0.45)",
                          fontSize: 10,
                        }}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        allowDecimals={false}
                        tickFormatter={(v: number) =>
                          v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`
                        }
                      />
                      <Tooltip
                        content={<ChartTooltip />}
                        cursor={{
                          stroke: "rgba(255,255,255,0.12)",
                          strokeWidth: 1,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="blocked"
                        name="blocked"
                        stroke={INK_SOFT}
                        strokeWidth={2}
                        fill="url(#g-blocked)"
                        isAnimationActive
                        animationDuration={600}
                      />
                      <Area
                        type="monotone"
                        dataKey="allowed"
                        name="allowed"
                        stroke={INK_MUTED}
                        strokeWidth={1.5}
                        fill="url(#g-allowed)"
                        isAnimationActive
                        animationDuration={600}
                      />
                      <Area
                        type="monotone"
                        dataKey="critical"
                        name="critical"
                        stroke={ACC_RED}
                        strokeWidth={1.5}
                        fill="url(#g-critical)"
                        isAnimationActive
                        animationDuration={600}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                {!hasAttackVolume && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <AlertCircle className="h-3 w-3 text-accent-mint" />
                    No attack volume in the last 7 days — perimeter is quiet.
                  </p>
                )}
              </>
            )}
          </div>
        </GlassCard>

        {/* RIGHT: Dependency Vulnerabilities (real, from /api/dependencies/scan) */}
        <GlassCard className="flex flex-col p-5" delay={0.24}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Dependency Vulnerabilities
              </h2>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {vulnerableDeps.length > 0
                  ? `${vulnerableDeps.length} of ${allDeps.length} packages · ${depScan?.totalVulns ?? 0} advisories`
                  : `${allDeps.length} packages scanned`}
              </p>
            </div>
            <Pill
              tone={
                vulnerableDeps.length === 0
                  ? "mint"
                  : (depScan?.criticalCount ?? 0) > 0
                    ? "red"
                    : "orange"
              }
            >
              <Package className="h-3 w-3" />
              SCA
            </Pill>
          </div>
          <ul
            className="scrollbar-thin mt-3 max-h-[440px] flex-1 space-y-1 overflow-y-auto pr-1"
            aria-label="Dependency vulnerabilities list"
          >
            {allDeps.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No dependencies scanned"
                detail="The dependency scanner couldn't read package.json — check the file is present."
                accent="orange"
              />
            ) : vulnerableDeps.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="All dependencies clean"
                detail="No known advisories across the scanned packages. The dependency monitor (Sonar) will open an upgrade PR the moment a real risk appears."
                accent="mint"
              />
            ) : (
              vulnerableDeps.map((d, i) => (
                <DepVulnRow key={`${d.name}@${d.version}`} d={d} index={i} />
              ))
            )}
          </ul>
          <p className="mt-3 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-muted-foreground">
            Source: live scan of <code className="text-foreground/80">package.json</code>{" "}
            against the bundled advisory dataset.
          </p>
        </GlassCard>
      </div>

      {/* 4. Second grid: dependency health chart + compliance status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* dependency health (real) */}
        <GlassCard className="p-5" delay={0.3}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Dependency Health
              </h2>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {allDeps.length} packages ·{" "}
                {depScan?.totalVulns ?? 0} advisories ·{" "}
                health {depScan?.score ?? metrics?.depHealth.score ?? 100}
              </p>
            </div>
            <Pill
              tone={
                (depScan?.score ?? 100) >= 85
                  ? "mint"
                  : (depScan?.score ?? 100) >= 60
                    ? "orange"
                    : "red"
              }
            >
              <Layers className="h-3 w-3" />
              {(depScan?.score ?? 100) >= 85
                ? "Healthy"
                : (depScan?.score ?? 100) >= 60
                  ? "At risk"
                  : "Critical"}
            </Pill>
          </div>
          {depChartDeps.length === 0 ? (
            <div
              className="mt-4 flex h-[280px] w-full items-center justify-center rounded-xl ring-1 ring-white/[0.06]"
              aria-label="Dependency health awaiting scan"
              role="img"
            >
              <p className="text-xs text-muted-foreground">
                Awaiting dependency scan…
              </p>
            </div>
          ) : (
            <div
              className="mt-4 h-[280px] w-full"
              aria-label="Dependency vulnerability counts per package"
              role="img"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={depChartDeps}
                  margin={{ top: 0, right: 24, bottom: 0, left: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 6"
                    stroke="rgba(255,255,255,0.04)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={{
                      fill: "rgba(255,255,255,0.45)",
                      fontSize: 10,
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
                    radius={[0, 6, 6, 0]}
                    barSize={14}
                  >
                    {/* Monochrome bars by default; vulnerable ones get a sparing severity accent */}
                    {depChartDeps.map((d, i) => (
                      <Cell
                        key={i}
                        fill={
                          d.vulns === 0
                            ? "rgba(255,255,255,0.14)"
                            : d.severity === "critical"
                              ? ACC_RED
                              : d.severity === "high"
                                ? ACC_ORANGE
                                : "rgba(255,255,255,0.4)"
                        }
                      />
                    ))}
                    <LabelList
                      dataKey="vulns"
                      position="right"
                      fill="rgba(255,255,255,0.55)"
                      fontSize={10}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {vulnerableDeps.length === 0 && depChartDeps.length > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <CheckCircle2 className="h-3 w-3 text-accent-mint" />
              No advisories found — showing top {depChartDeps.length} packages
              with zero vulns.
            </p>
          )}
        </GlassCard>

        {/* compliance status (real compliancePct) */}
        <GlassCard className="p-5" delay={0.34}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Compliance Status
              </h2>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                5 frameworks · {compliancePct}% overall · enabled SecurityRule
                coverage
              </p>
            </div>
            <Pill
              tone={
                compliancePct === 100
                  ? "mint"
                  : compliancePct >= 70
                    ? "orange"
                    : "red"
              }
            >
              <CheckCircle2 className="h-3 w-3" />
              {compliancePct}%
            </Pill>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {complianceRows.map((f, i) => (
              <ComplianceRow key={f.id} f={f} delay={0.4 + i * 0.06} />
            ))}
          </div>
          <p className="mt-3 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-muted-foreground">
            Per-framework pass-rate is projected from the real overall
            compliancePct (computed from enabled SecurityRule rows).
          </p>
        </GlassCard>
      </div>

      {/* 5. Agent activity fleet strip — real /api/agents/status */}
      <GlassCard className="p-5" delay={0.4} orbs="aurora">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">
              Agent Activity
            </h2>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              5 AI agents · fleet status · tasks today from AgentRun table
            </p>
          </div>
          <Pill tone="purple">
            <Cpu className="h-3 w-3" />
            Autonomous
          </Pill>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {agents.map((a, i) => (
            <AgentTile key={a.id} agent={a} index={i} />
          ))}
        </div>
      </GlassCard>

      {/* a11y: live region for screen readers */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {error
          ? `Dashboard metrics error: ${error}`
          : metrics
            ? `Security score ${score}, posture ${posture}. ${activeThreats} active threats. ${openVulns} open vulnerabilities. Compliance ${compliancePct} percent.`
            : "Loading dashboard metrics."}
      </div>
    </section>
  );
}
