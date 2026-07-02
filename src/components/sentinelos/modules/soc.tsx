"use client";

/**
 * AmolOS — Security Operations Center (SOC)
 *
 * The single screen a security analyst lives in. Unifies live threats,
 * open findings (vulns + secrets), agent activity, active incidents, and the
 * real finding-lifecycle triage workflow — every value comes from a real API.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Bug,
  Bot,
  Cpu,
  Radar,
  Siren,
  Crosshair,
  Wrench,
  Package,
  RefreshCw,
  ChevronDown,
  CheckCircle2,
  KeyRound,
  ArrowUpRight,
  Eye,
  CircleDot,
  Database,
  Code,
  FolderTree,
  Terminal,
  Gauge,
} from "lucide-react";
import {
  GlassCard,
  SectionHeader,
  StatTile,
  SeverityBadge,
  StatusDot,
  Pill,
  GlassButton,
} from "@/components/sentinelos/shared";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { THREAT_TYPE_LABEL } from "@/lib/sentinelos/data";
import type {
  Severity,
  ThreatEvent,
  SecurityAgent,
} from "@/lib/sentinelos/types";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                */
/* ------------------------------------------------------------------ */

const EASE = [0.16, 1, 0.3, 1] as const;

// Sparing accent hexes (the only color allowed in the monochrome UI).
const ACC = {
  red: "#ff453a",
  orange: "#ff9f0a",
  mint: "#30d158",
  blue: "#0a84ff",
  purple: "#bf5af2",
  ink: "rgba(255,255,255,0.55)",
  inkMuted: "rgba(255,255,255,0.22)",
} as const;

function severityHex(s: Severity | string): string {
  switch (s) {
    case "critical":
      return ACC.red;
    case "high":
      return ACC.orange;
    case "medium":
      return ACC.ink;
    case "low":
      return ACC.blue;
    case "info":
      return ACC.inkMuted;
    default:
      return ACC.inkMuted;
  }
}

function flagEmoji(code: string): string {
  if (!code || code.length !== 2) return "🏳️";
  return code
    .toUpperCase()
    .split("")
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join("");
}

function relativeTime(ts: number, now: number): string {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// Threat-type → icon map (kept compact for the live feed).
const TYPE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  sqli: Database,
  xss: Code,
  bruteforce: KeyRound,
  ddos: Siren,
  "path-traversal": FolderTree,
  bot: Bot,
  csrf: ShieldAlert,
  rce: Terminal,
  scanning: Radar,
  "rate-limit": Gauge,
};

// Agent accent colors (kept low-saturation).
const AGENT_ACCENT: Record<string, string> = {
  "threat-hunter": ACC.mint,
  "patch-generator": ACC.purple,
  "dependency-monitor": ACC.blue,
  "compliance-auditor": ACC.orange,
  "incident-response": ACC.red,
};

const AGENT_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  "threat-hunter": Crosshair,
  "patch-generator": Wrench,
  "dependency-monitor": Package,
  "compliance-auditor": ShieldCheck,
  "incident-response": Siren,
};

// Finding lifecycle state machine (mirrors POST /api/findings on the server).
const VULN_TRANSITIONS: Record<string, string[]> = {
  open: ["triaging", "false_positive"],
  triaging: ["patching", "accepted", "false_positive", "open"],
  patching: ["resolved", "open"],
  resolved: ["open"],
  accepted: ["open", "patching"],
  false_positive: ["open"],
};

const SECRET_TRANSITIONS: Record<string, string[]> = {
  open: ["rotated", "false_positive"],
  rotated: ["open"],
  false_positive: ["open"],
};

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  triaging: "Triaging",
  patching: "Patching",
  resolved: "Resolved",
  accepted: "Accepted",
  false_positive: "False Positive",
  rotated: "Rotated",
};

function statusTone(s: string): "default" | "mint" | "orange" | "blue" | "purple" | "red" {
  switch (s) {
    case "resolved":
    case "rotated":
      return "mint";
    case "patching":
      return "blue";
    case "triaging":
      return "orange";
    case "accepted":
      return "purple";
    case "false_positive":
      return "default";
    default:
      return "default";
  }
}

/* ------------------------------------------------------------------ */
/* API response contracts                                             */
/* ------------------------------------------------------------------ */

interface ThreatStats {
  blockedToday: number;
  blockedRate: number;
  topType: string | null;
  sourceCountries: number;
  activeThreats: number;
}
interface ThreatsResponse {
  items: ThreatEvent[];
  stats: ThreatStats | null;
  error?: string;
}

interface VulnBySeverity {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
}
interface MetricsResponse {
  securityScore: number;
  posture: string;
  activeThreats: number;
  blockedToday: number;
  openVulns: number;
  compliancePct: number;
  vulnBySeverity: VulnBySeverity;
  topType?: string | null;
  sourceCountries?: number;
}

interface AgentStatusResponse {
  agents: SecurityAgent[];
  error?: string;
}

// Audit log shape as actually returned by /api/enterprise/audit
// (the global AuditLog type is out of sync — this matches the real JSON).
interface AuditLogRow {
  id: string;
  actorLabel?: string;
  actorType?: string;
  action: string;
  resource: string;
  ip?: string | null;
  timestamp: number | string;
  result: "success" | "denied" | "error";
}

interface AuditResponse {
  logs: AuditLogRow[];
  error?: string;
}

interface FindingListItem {
  id: string;
  findingType: "vulnerability" | "secret";
  title: string;
  severity: Severity | string;
  status: string;
  category?: string;
  location?: string;
  provider?: string;
  cvss?: number;
  detectedAt: number;
}
interface FindingsListResponse {
  items: FindingListItem[];
  error?: string;
}

interface FindingTransitionResponse {
  ok: boolean;
  from: string;
  to: string;
  error?: string;
  allowed?: string[];
}

/* ------------------------------------------------------------------ */
/* Loading skeleton — honest first-paint state                         */
/* ------------------------------------------------------------------ */
function FeedSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-1.5 p-1" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5"
        >
          <div className="shimmer h-1.5 w-1.5 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <div className="shimmer h-3 w-1/3 rounded" />
            <div className="shimmer h-2.5 w-1/2 rounded" />
          </div>
          <div className="shimmer h-5 w-14 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  accent = "mint",
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  accent?: "mint" | "default";
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-10 text-center">
      <div
        className={cn(
          "rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]",
          accent === "mint" && "shadow-mint"
        )}
      >
        <Icon
          className={cn("h-6 w-6", accent === "mint" ? "text-accent-mint" : "text-muted-foreground")}
          aria-hidden
        />
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Module                                                             */
/* ------------------------------------------------------------------ */
export function SecurityOperationsCenter() {
  // ---- live state ----
  const [threats, setThreats] = useState<ThreatEvent[]>([]);
  const [threatStats, setThreatStats] = useState<ThreatStats | null>(null);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [agents, setAgents] = useState<SecurityAgent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [findings, setFindings] = useState<FindingListItem[]>([]);

  // ---- load flags ----
  const [threatsLoaded, setThreatsLoaded] = useState(false);
  const [metricsLoaded, setMetricsLoaded] = useState(false);
  const [agentsLoaded, setAgentsLoaded] = useState(false);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [findingsLoaded, setFindingsLoaded] = useState(false);

  // ---- triage in-flight tracker (per finding id) ----
  const [triaging, setTriaging] = useState<Record<string, boolean>>({});

  // ---- "now" tick for relative times (every 1s) ----
  const [now, setNow] = useState(() => Date.now());

  // ---- fetchers ----
  const fetchThreats = useCallback(async () => {
    try {
      const res = await fetch("/api/threats/live", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as ThreatsResponse;
      if (Array.isArray(data.items)) setThreats(data.items);
      if (data.stats) setThreatStats(data.stats);
    } catch {
      /* keep previous */
    } finally {
      setThreatsLoaded(true);
    }
  }, []);

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/metrics", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MetricsResponse;
      setMetrics(data);
    } catch {
      /* keep previous */
    } finally {
      setMetricsLoaded(true);
    }
  }, []);

  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch("/api/agents/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AgentStatusResponse;
      if (Array.isArray(data.agents)) setAgents(data.agents);
    } catch {
      /* keep previous */
    } finally {
      setAgentsLoaded(true);
    }
  }, []);

  const fetchAudit = useCallback(async () => {
    try {
      const res = await fetch("/api/enterprise/audit", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AuditResponse;
      if (Array.isArray(data.logs)) setAuditLogs(data.logs);
    } catch {
      /* keep previous */
    } finally {
      setAuditLoaded(true);
    }
  }, []);

  const fetchFindings = useCallback(async () => {
    try {
      const res = await fetch("/api/findings/list", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as FindingsListResponse;
      if (Array.isArray(data.items)) setFindings(data.items);
    } catch {
      /* keep previous */
    } finally {
      setFindingsLoaded(true);
    }
  }, []);

  // ---- initial load + staggered polling (per spec intervals) ----
  useEffect(() => {
    let cancelled = false;
    fetchThreats();
    fetchMetrics();
    fetchAgents();
    fetchAudit();
    fetchFindings();

    const idThreats = window.setInterval(() => {
      if (!cancelled) fetchThreats();
    }, 5_000);
    const idMetrics = window.setInterval(() => {
      if (!cancelled) fetchMetrics();
    }, 10_000);
    const idAgents = window.setInterval(() => {
      if (!cancelled) fetchAgents();
    }, 15_000);
    const idAudit = window.setInterval(() => {
      if (!cancelled) fetchAudit();
    }, 20_000);
    const idFindings = window.setInterval(() => {
      if (!cancelled) fetchFindings();
    }, 15_000);
    const idNow = window.setInterval(() => {
      if (!cancelled) setNow(Date.now());
    }, 1_000);

    return () => {
      cancelled = true;
      window.clearInterval(idThreats);
      window.clearInterval(idMetrics);
      window.clearInterval(idAgents);
      window.clearInterval(idAudit);
      window.clearInterval(idFindings);
      window.clearInterval(idNow);
    };
  }, [fetchThreats, fetchMetrics, fetchAgents, fetchAudit, fetchFindings]);

  // ---- triage action: real POST /api/findings lifecycle ----
  const handleTriage = useCallback(
    async (finding: FindingListItem, toStatus: string) => {
      setTriaging((s) => ({ ...s, [finding.id]: true }));
      const label = STATUS_LABEL[toStatus] ?? toStatus;
      try {
        const res = await fetch("/api/findings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            findingType: finding.findingType,
            findingId: finding.id,
            toStatus,
            reason: `Triage action from SOC: → ${label}`,
          }),
        });
        const data = (await res.json()) as FindingTransitionResponse;
        if (!res.ok || !data.ok) {
          const allowed = data.allowed?.length
            ? `Allowed: ${data.allowed.map((a) => STATUS_LABEL[a] ?? a).join(", ")}`
            : "Invalid lifecycle transition from this state.";
          toast.error(`Triage failed — ${label}`, { description: data.error || allowed });
          return;
        }
        // Optimistically update the row's status locally so the UI reacts instantly.
        setFindings((prev) =>
          prev.map((f) => (f.id === finding.id ? { ...f, status: toStatus } : f))
        );
        toast.success(`Finding → ${label}`, {
          description: `${finding.findingType === "secret" ? "Secret" : "Vuln"} · ${finding.title}`,
        });
        // Refresh findings + audit so the lifecycle trail is reflected.
        fetchFindings();
        fetchAudit();
      } catch {
        toast.error("Network error", {
          description: "Could not reach /api/findings — please retry.",
        });
      } finally {
        setTriaging((s) => {
          const next = { ...s };
          delete next[finding.id];
          return next;
        });
      }
    },
    [fetchFindings, fetchAudit]
  );

  // ---- derived values ----
  const criticalThreats = useMemo(
    () => threats.filter((t) => t.severity === "critical").length,
    [threats]
  );
  const activeThreatsCount = threatStats?.activeThreats ?? 0;
  const blockedToday = threatStats?.blockedToday ?? metrics?.blockedToday ?? 0;
  const openVulns = metrics?.openVulns ?? 0;
  const vulnBySeverity = metrics?.vulnBySeverity ?? {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  const securityScore = metrics?.securityScore ?? 0;
  const posture = metrics?.posture ?? "—";

  const activeAgents = useMemo(
    () => agents.filter((a) => a.status === "active" || a.status === "investigating").length,
    [agents]
  );
  const idleAgents = agents.length - activeAgents;

  const recentAudit = useMemo(() => auditLogs.slice(0, 8), [auditLogs]);

  // ---- active incidents: critical threats + critical findings ----
  const incidents = useMemo(() => {
    const out: {
      id: string;
      kind: "threat" | "vuln" | "secret";
      title: string;
      detail: string;
      severity: Severity;
    }[] = [];
    for (const t of threats) {
      if (t.severity === "critical") {
        out.push({
          id: `threat:${t.id}`,
          kind: "threat",
          title: `${THREAT_TYPE_LABEL[t.type] ?? t.type} — ${t.blocked ? "blocked" : "allowed"}`,
          detail: `${flagEmoji(t.countryCode)} ${t.sourceIp} → ${t.target}`,
          severity: "critical",
        });
      }
    }
    for (const f of findings) {
      if (f.severity === "critical") {
        out.push({
          id: `${f.findingType}:${f.id}`,
          kind: f.findingType,
          title: f.title,
          detail: f.location || f.findingType,
          severity: "critical",
        });
      }
    }
    return out.slice(0, 6);
  }, [threats, findings]);

  const handleInvestigate = useCallback((inc: (typeof incidents)[number]) => {
    const moduleLabel =
      inc.kind === "threat"
        ? "Threat Intelligence"
        : inc.kind === "secret"
          ? "Secret Detection"
          : "AI Security Review";
    toast.info(`Investigating in ${moduleLabel}`, {
      description: `Opening ${moduleLabel} for: ${inc.title}`,
    });
  }, []);

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([fetchThreats(), fetchMetrics(), fetchAgents(), fetchAudit(), fetchFindings()]);
    toast.success("SOC refreshed");
  }, [fetchThreats, fetchMetrics, fetchAgents, fetchAudit, fetchFindings]);

  // ---- render ----
  return (
    <section className="space-y-6" aria-label="Security Operations Center">
      {/* 1. Header */}
      <SectionHeader
        kicker="Security Operations"
        title="Security Operations Center"
        description="Unified real-time view of threats, findings, and agent activity."
        icon={Activity}
        action={
          <div className="flex items-center gap-2">
            <Pill tone="red">
              <span
                className="status-dot inline-block h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: ACC.red }}
                aria-hidden
              />
              Live SOC
            </Pill>
            <button
              onClick={handleRefreshAll}
              aria-label="Refresh all SOC feeds"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-medium text-muted-foreground ring-1 ring-white/[0.08] transition hover:bg-white/[0.08] hover:text-foreground"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        }
      />

      {/* 2. Top row — 4 StatTiles */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Critical Threats"
          value={threatsLoaded ? criticalThreats : "—"}
          icon={ShieldX}
          accent="red"
          orbs="sunset"
          sub={
            threatsLoaded
              ? `${activeThreatsCount} un-blocked · ${blockedToday} blocked today`
              : "Awaiting threat feed…"
          }
        />
        <StatTile
          label="Open Vulnerabilities"
          value={metricsLoaded ? openVulns : "—"}
          icon={Bug}
          accent="orange"
          orbs="warm"
          sub={
            metricsLoaded
              ? `${vulnBySeverity.critical} critical · ${vulnBySeverity.high} high`
              : "Awaiting metrics…"
          }
        />
        <ScoreStatTile
          score={securityScore}
          posture={posture}
          loaded={metricsLoaded}
        />
        <StatTile
          label="Active Agents"
          value={agentsLoaded ? activeAgents : "—"}
          icon={Bot}
          accent="blue"
          orbs="cool"
          sub={
            agentsLoaded
              ? `${agents.length} total · ${idleAgents} idle`
              : "Awaiting agent status…"
          }
        />
      </div>

      {/* 3. Main grid — 2 columns on lg */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* LEFT — span 2 */}
        <div className="space-y-4 lg:col-span-2">
          {/* Live Threat Feed */}
          <GlassCard orbs="cool" className="overflow-hidden" hover={false}>
            <CardHeader
              icon={Radar}
              title="Live Threat Feed"
              meta={
                <Pill tone="mint">
                  <span
                    className="status-dot inline-block h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: ACC.mint }}
                    aria-hidden
                  />
                  Polling 5s
                </Pill>
              }
            />
            <div
              className="scrollbar-thin max-h-[420px] overflow-y-auto"
              role="log"
              aria-live="polite"
              aria-label="Live threat events"
            >
              {!threatsLoaded ? (
                <FeedSkeleton rows={6} />
              ) : threats.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No threats detected."
                  description="AmolOS is actively protecting this application — attacks against your endpoints will appear here in real time."
                />
              ) : (
                <AnimatePresence initial={false}>
                  {threats.slice(0, 50).map((t, idx) => {
                    const Icon = TYPE_ICON[t.type] ?? Radar;
                    const sevColor = severityHex(t.severity);
                    return (
                      <motion.div
                        key={t.id}
                        layout
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.35, ease: EASE }}
                        className={cn(
                          "flex items-center gap-3 border-b border-white/[0.04] px-4 py-2.5",
                          idx === 0 && "bg-white/[0.025]"
                        )}
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: sevColor, opacity: 0.85 }}
                          aria-label={`severity: ${t.severity}`}
                        />
                        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">
                            {THREAT_TYPE_LABEL[t.type] ?? t.type}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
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
              )}
            </div>
          </GlassCard>

          {/* Open Findings Queue */}
          <GlassCard orbs="warm" className="overflow-hidden" hover={false}>
            <CardHeader
              icon={Bug}
              title="Open Findings Queue"
              meta={
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {findingsLoaded ? `${findings.length} open` : "loading…"}
                </span>
              }
            />
            {!findingsLoaded ? (
              <FeedSkeleton rows={4} />
            ) : findings.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No open findings."
                description="Triage findings in the AI Review module — new vulnerabilities and leaked secrets will queue here the moment they're detected."
              />
            ) : (
              <div className="scrollbar-thin max-h-[360px] overflow-y-auto">
                <AnimatePresence initial={false}>
                  {findings.slice(0, 30).map((f, idx) => (
                    <FindingRow
                      key={f.id}
                      finding={f}
                      index={idx}
                      inFlight={!!triaging[f.id]}
                      onTriage={handleTriage}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </GlassCard>
        </div>

        {/* RIGHT — span 1 */}
        <div className="space-y-4">
          {/* Agent Activity */}
          <GlassCard orbs="aurora" className="overflow-hidden" hover={false}>
            <CardHeader
              icon={Cpu}
              title="Agent Activity"
              meta={
                <Pill tone="default" className="px-2 py-0.5">
                  {agentsLoaded ? `${activeAgents}/${agents.length} active` : "—"}
                </Pill>
              }
            />
            {!agentsLoaded ? (
              <FeedSkeleton rows={5} />
            ) : agents.length === 0 ? (
              <EmptyState
                icon={Bot}
                title="No agents reporting."
                description="Agent status couldn't be loaded. Retrying automatically."
                accent="default"
              />
            ) : (
              <ul className="space-y-0.5 p-1">
                {agents.map((a, idx) => (
                  <AgentRow key={a.id} agent={a} index={idx} />
                ))}
              </ul>
            )}
          </GlassCard>

          {/* Recent Activity */}
          <GlassCard orbs="trust" className="overflow-hidden" hover={false}>
            <CardHeader
              icon={Activity}
              title="Recent Activity"
              meta={
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {auditLoaded ? `${auditLogs.length} logs` : "loading…"}
                </span>
              }
            />
            {!auditLoaded ? (
              <FeedSkeleton rows={4} />
            ) : recentAudit.length === 0 ? (
              <EmptyState
                icon={Eye}
                title="No recent activity."
                description="Audit log entries will appear here as users and agents act across the platform."
                accent="default"
              />
            ) : (
              <ol className="scrollbar-thin max-h-[320px] overflow-y-auto">
                {recentAudit.map((log, idx) => (
                  <AuditRow key={log.id} log={log} index={idx} now={now} />
                ))}
              </ol>
            )}
          </GlassCard>
        </div>
      </div>

      {/* 4. Bottom row — Active Incidents */}
      <GlassCard orbs="sunset" className="overflow-hidden" hover={false}>
        <CardHeader
          icon={Siren}
          title="Active Incidents"
          meta={
            <Pill tone={incidents.length > 0 ? "red" : "mint"} className="px-2 py-0.5">
              {incidents.length > 0
                ? `${incidents.length} critical`
                : "perimeter calm"}
            </Pill>
          }
        />
        {incidents.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No active incidents — perimeter is calm."
            description="Critical-severity threats and critical findings will surface here the moment they're detected."
          />
        ) : (
          <ul className="divide-y divide-white/[0.04]">
            {incidents.map((inc, idx) => {
              const Icon =
                inc.kind === "threat"
                  ? Radar
                  : inc.kind === "secret"
                    ? KeyRound
                    : Bug;
              return (
                <motion.li
                  key={inc.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.04, ease: EASE }}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1"
                    style={{
                      backgroundColor: "rgba(255,69,58,0.08)",
                      boxShadow: "inset 0 0.5px 0 0 rgba(255,255,255,0.12)",
                      color: ACC.red,
                    }}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{inc.title}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {inc.detail}
                    </p>
                  </div>
                  <SeverityBadge severity={inc.severity} className="hidden sm:inline-flex" />
                  <GlassButton
                    variant="default"
                    className="px-3 py-1.5 text-xs"
                    onClick={() => handleInvestigate(inc)}
                    aria-label={`Investigate: ${inc.title}`}
                  >
                    <Eye className="h-3 w-3" />
                    <span className="hidden sm:inline">Investigate</span>
                    <ArrowUpRight className="h-3 w-3 opacity-60" />
                  </GlassButton>
                </motion.li>
              );
            })}
          </ul>
        )}
      </GlassCard>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-components                                                     */
/* ------------------------------------------------------------------ */

function CardHeader({
  icon: Icon,
  title,
  meta,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  meta?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-white/[0.04] px-4 py-3">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.04] text-muted-foreground ring-1 ring-white/[0.06]">
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </span>
        <h3 className="text-[13px] font-semibold tracking-tight">{title}</h3>
      </div>
      {meta && <div className="shrink-0">{meta}</div>}
    </div>
  );
}

/** Custom Security Score tile with a mini gauge ring. */
function ScoreStatTile({
  score,
  posture,
  loaded,
}: {
  score: number;
  posture: string;
  loaded: boolean;
}) {
  const color = score >= 85 ? ACC.mint : score >= 70 ? ACC.orange : ACC.red;
  const size = 56;
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, score)) / 100) * c;

  return (
    <GlassCard orbs="mint" className="p-5">
      <div className="flex items-start justify-between">
        <div className="space-y-2.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Security Score
          </p>
          <p
            className="text-[28px] font-semibold tabular-nums leading-none"
            style={{ color }}
          >
            {loaded ? score : "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            {loaded ? `Posture ${posture}` : "Awaiting metrics…"}
          </p>
        </div>
        <div
          className="relative flex shrink-0 items-center justify-center rounded-xl bg-white/[0.04] p-1 ring-1 ring-white/[0.06]"
          style={{ width: size + 8, height: size + 8 }}
          aria-hidden
        >
          <svg width={size} height={size} className="-rotate-90">
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={3.5}
            />
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeDasharray={c}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: offset }}
              transition={{ duration: 1.2, ease: EASE }}
              style={{ filter: `drop-shadow(0 0 2px ${color}40)` }}
            />
          </svg>
          <span
            className="absolute text-[10px] font-semibold tabular-nums"
            style={{ color }}
          >
            {loaded ? `${Math.min(100, Math.max(0, score))}` : "—"}
          </span>
        </div>
      </div>
    </GlassCard>
  );
}

/** Finding row with the triage lifecycle dropdown. */
function FindingRow({
  finding,
  index,
  inFlight,
  onTriage,
}: {
  finding: FindingListItem;
  index: number;
  inFlight: boolean;
  onTriage: (f: FindingListItem, toStatus: string) => void;
}) {
  const transitions =
    finding.findingType === "vulnerability"
      ? VULN_TRANSITIONS[finding.status] || []
      : SECRET_TRANSITIONS[finding.status] || [];

  // The lifecycle options to show in the menu.
  // For vulns: triaging, patching, resolved, accepted, false_positive (+ reopen if applicable).
  // For secrets: rotated, false_positive (+ reopen if applicable).
  const vulnOptions = ["triaging", "patching", "resolved", "accepted", "false_positive"];
  const secretOptions = ["rotated", "false_positive"];
  const options = finding.findingType === "vulnerability" ? vulnOptions : secretOptions;

  return (
    <motion.li
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index, 8) * 0.03, ease: EASE }}
      className="flex items-center gap-3 border-b border-white/[0.04] px-4 py-2.5"
    >
      <SeverityBadge severity={finding.severity as Severity} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{finding.title}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          {finding.location && (
            <code className="rounded bg-white/[0.04] px-1 font-mono text-[10px] text-foreground/80">
              {finding.location}
            </code>
          )}
          <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground/70">
            {finding.findingType}
          </span>
        </div>
      </div>
      <Pill tone={statusTone(finding.status)} className="hidden shrink-0 px-2 py-0.5 md:inline-flex">
        {STATUS_LABEL[finding.status] ?? finding.status}
      </Pill>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            disabled={inFlight}
            aria-label={`Triage finding: ${finding.title}`}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium ring-1 ring-white/[0.08] transition hover:bg-white/[0.08] disabled:opacity-50"
            )}
          >
            {inFlight ? (
              <RefreshCw className="h-3 w-3 animate-spin" />
            ) : (
              <CircleDot className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">Triage</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="glass-strong min-w-[12rem] rounded-xl border-white/10 p-1"
        >
          <DropdownMenuLabel className="px-2 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Move to…
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="bg-white/[0.06]" />
          {options.map((opt) => {
            const allowed = transitions.includes(opt);
            return (
              <DropdownMenuItem
                key={opt}
                disabled={!allowed || inFlight}
                onSelect={() => onTriage(finding, opt)}
                className="cursor-pointer rounded-lg px-2 py-1.5 text-[12px] data-[disabled]:opacity-40 data-[disabled]:pointer-events-none"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: allowed ? severityHex(opt === "resolved" || opt === "rotated" ? "low" : opt === "false_positive" ? "info" : "high") : "rgba(255,255,255,0.2)" }}
                />
                {STATUS_LABEL[opt] ?? opt}
                {!allowed && (
                  <span className="ml-auto text-[10px] text-muted-foreground/60">
                    n/a
                  </span>
                )}
              </DropdownMenuItem>
            );
          })}
          {transitions.includes("open") && finding.status !== "open" && (
            <DropdownMenuItem
              disabled={inFlight}
              onSelect={() => onTriage(finding, "open")}
              className="cursor-pointer rounded-lg px-2 py-1.5 text-[12px]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
              Reopen
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </motion.li>
  );
}

/** Compact agent row. */
function AgentRow({ agent, index }: { agent: SecurityAgent; index: number }) {
  const accent = AGENT_ACCENT[agent.id] ?? ACC.ink;
  const Icon = AGENT_ICON[agent.id] ?? Bot;
  return (
    <motion.li
      initial={{ opacity: 0, x: 6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04, ease: EASE }}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.03]"
    >
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-white/[0.08]"
        style={{
          backgroundColor: `${accent}14`,
          color: accent,
        }}
        aria-hidden
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium leading-tight">{agent.name}</p>
        <p className="truncate text-[11px] text-muted-foreground">{agent.role}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-[11px] tabular-nums text-muted-foreground">
          <span className="font-semibold text-foreground">{agent.tasksToday}</span> tasks
        </span>
        <StatusDot status={agent.status} />
      </div>
    </motion.li>
  );
}

/** Compact audit log row. */
function AuditRow({
  log,
  index,
  now,
}: {
  log: AuditLogRow;
  index: number;
  now: number;
}) {
  const resultTone =
    log.result === "success"
      ? ("mint" as const)
      : log.result === "denied"
        ? ("orange" as const)
        : ("red" as const);
  const ts =
    typeof log.timestamp === "number"
      ? log.timestamp
      : new Date(log.timestamp).getTime();
  const actor = log.actorLabel || log.actorType || "system";
  return (
    <motion.li
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03, ease: EASE }}
      className="flex items-start gap-3 border-b border-white/[0.04] px-4 py-2.5"
    >
      <span
        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
        style={{
          backgroundColor:
            log.result === "success"
              ? ACC.mint
              : log.result === "denied"
                ? ACC.orange
                : ACC.red,
          opacity: 0.85,
        }}
        aria-label={`result: ${log.result}`}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-medium leading-tight">
          <span className="text-foreground">{actor}</span>
          <span className="text-muted-foreground"> · {log.action}</span>
        </p>
        <p className="truncate font-mono text-[10px] text-muted-foreground">
          {log.resource}
          {log.ip ? ` · ${log.ip}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Pill tone={resultTone} className="px-1.5 py-0 text-[9px]">
          {log.result}
        </Pill>
        <span className="text-[9px] tabular-nums text-muted-foreground">
          {relativeTime(ts, now)}
        </span>
      </div>
    </motion.li>
  );
}
