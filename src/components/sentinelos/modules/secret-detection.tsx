"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound, Cloud, Github, Gitlab, CreditCard, Database, FileLock2,
  Fingerprint, Key, Search, Eye, EyeOff, ShieldCheck, ShieldX,
  RefreshCw, AlertTriangle, CheckCircle2,
  Lock, BellRing, GitPullRequest, Upload, Ban, ScanLine, Loader2,
  FileCode2, Info,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Tooltip, TooltipTrigger, TooltipContent,
} from "@/components/ui/tooltip";
import { toast } from "sonner";
import {
  GlassCard, SectionHeader, StatTile, SeverityBadge, Pill, GlassButton,
} from "@/components/sentinelos/shared";
import type { SecretFinding, Severity } from "@/lib/sentinelos/types";
import { cn } from "@/lib/utils";

/* ----------------------- helpers ----------------------- */

type SecretType = SecretFinding["type"];

const TYPE_META: Record<
  SecretType,
  { label: string; icon: React.ComponentType<{ className?: string }>; provider: string }
> = {
  aws: { label: "AWS Access Key", icon: Cloud, provider: "AWS" },
  gcp: { label: "Google API Key", icon: Cloud, provider: "Google Cloud" },
  azure: { label: "Azure Storage Key", icon: Cloud, provider: "Azure" },
  github: { label: "GitHub PAT", icon: Github, provider: "GitHub" },
  stripe: { label: "Stripe Secret", icon: CreditCard, provider: "Stripe" },
  "private-key": { label: "RSA Private Key", icon: FileLock2, provider: "OpenSSL" },
  jwt: { label: "JWT Token", icon: Fingerprint, provider: "Auth" },
  "database-url": { label: "Database URL", icon: Database, provider: "Postgres" },
  "api-key": { label: "Generic API Key", icon: Key, provider: "Internal" },
  token: { label: "Bearer Token", icon: KeyRound, provider: "Internal" },
};

function isValidSeverity(s: unknown): s is Severity {
  return s === "critical" || s === "high" || s === "medium" || s === "low" || s === "info";
}

function isValidSecretType(s: unknown): s is SecretType {
  return typeof s === "string" && s in TYPE_META;
}

// Coerce an arbitrary DB row from the API into a typed SecretFinding.
// The backend always returns the value masked — we never see raw secrets here.
function coerceFinding(row: Record<string, unknown>): SecretFinding | null {
  const type = row.type;
  if (!isValidSecretType(type)) return null;
  const severity = isValidSeverity(row.severity) ? row.severity : "medium";
  return {
    id: String(row.id ?? ""),
    type,
    value: String(row.value ?? ""),
    file: String(row.file ?? "unknown"),
    line: Number(row.line ?? 0) || 0,
    severity,
    provider: String(row.provider ?? TYPE_META[type].provider),
    rotated: Boolean(row.rotated),
  };
}

// Truncate the (already masked) value for display when the eye toggle is off.
function truncateMasked(value: string, type: SecretType): string {
  if (type === "private-key") {
    const lines = value.split("\n");
    if (lines.length >= 3) return `${lines[0] ?? ""}\n${"•".repeat(28)}\n${lines[lines.length - 1] ?? ""}`;
    return value.slice(0, 40) + "…";
  }
  if (value.length <= 24) return value;
  return `${value.slice(0, 18)}…${value.slice(-6)}`;
}

interface Integration {
  id: "github" | "gitlab" | "bitbucket";
  name: string;
  icon: React.ComponentType<{ className?: string }>;
}

const INTEGRATIONS: Integration[] = [
  { id: "github", name: "GitHub", icon: Github },
  { id: "gitlab", name: "GitLab", icon: Gitlab },
  { id: "bitbucket", name: "Bitbucket", icon: GitPullRequest },
];

/* ----------------------- component ----------------------- */

export function SecretDetection() {
  const [findings, setFindings] = useState<SecretFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [code, setCode] = useState("");
  const [fileName, setFileName] = useState("");
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [lastScannedAt, setLastScannedAt] = useState<number | null>(null);

  const [policy, setPolicy] = useState({
    blockCommits: true,
    scanPRs: true,
    scanOnPush: true,
    notify: false,
  });

  /* ---- load real findings from the DB on mount ---- */
  const refetchFindings = useCallback(async () => {
    try {
      const res = await fetch("/api/secrets/scan", { method: "GET", cache: "no-store" });
      const data = await res.json().catch(() => null);
      const rows: unknown[] = Array.isArray(data?.findings) ? data.findings : [];
      const coerced: SecretFinding[] = rows
        .map((r) => (r && typeof r === "object" ? coerceFinding(r as Record<string, unknown>) : null))
        .filter((f): f is SecretFinding => f !== null);
      setFindings(coerced);
    } catch {
      // keep whatever we have; surface honest empty state
      setFindings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetchFindings();
  }, [refetchFindings]);

  const toggleReveal = useCallback((id: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /* ---- revoke: REAL DB update via /api/secrets/revoke ---- */
  const revokeSecret = useCallback(async (id: string) => {
    const finding = findings.find((f) => f.id === id);
    if (!finding) return;
    if (finding.rotated) {
      toast.info("Secret already rotated", {
        description: `${TYPE_META[finding.type].label} is marked as rotated in the vault.`,
      });
      return;
    }
    // optimistic update for snappy UI
    setFindings((prev) => prev.map((f) => (f.id === id ? { ...f, rotated: true } : f)));
    try {
      const res = await fetch("/api/secrets/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error || "rotate failed");
      toast.success("Secret marked as rotated", {
        description: `${TYPE_META[finding.type].label} flagged rotated in the vault. Audit log updated.`,
      });
      // refetch to sync authoritative DB state
      await refetchFindings();
    } catch (e) {
      // revert optimistic update
      setFindings((prev) => prev.map((f) => (f.id === id ? { ...f, rotated: false } : f)));
      toast.error("Rotation failed", { description: String(e).slice(0, 120) });
    }
  }, [findings, refetchFindings]);

  /* ---- scan: REAL regex engine over pasted code ---- */
  const runScan = useCallback(async () => {
    if (scanning) return;
    if (!code.trim()) {
      toast.warning("Nothing to scan", { description: "Paste some code below to check for leaked secrets." });
      return;
    }
    setScanning(true);
    setScanNote(null);
    toast.info("Scanning pasted code…", {
      description: `${code.length.toLocaleString()} chars · running regex rules over the content`,
    });
    try {
      const res = await fetch("/api/secrets/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, fileName: fileName.trim() || undefined }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "scan failed");
      const count: number = typeof data?.total === "number" ? data.total : Array.isArray(data?.findings) ? data.findings.length : 0;
      if (typeof data?.note === "string") setScanNote(data.note);
      setLastScannedAt(Date.now());

      if (count === 0) {
        toast.success("Scan complete — no secrets detected", {
          description: "The AmolOS regex engine found no credential patterns in the pasted code.",
        });
      } else {
        const critical = Array.isArray(data?.findings)
          ? data.findings.filter((f: Record<string, unknown>) => f?.severity === "critical").length
          : 0;
        toast.success(`Scan complete — ${count} secret${count === 1 ? "" : "s"} detected`, {
          description: critical > 0 ? `${critical} critical · action required` : "No critical exposures",
        });
      }
      // refetch the DB-backed list so revoke has real DB ids
      await refetchFindings();
    } catch (e) {
      toast.error("Scan failed", { description: String(e).slice(0, 120) });
    } finally {
      setScanning(false);
    }
  }, [code, fileName, scanning, refetchFindings]);

  /* derived stats — all from real loaded findings */
  const stats = useMemo(() => {
    const total = findings.length;
    const critical = findings.filter((f) => f.severity === "critical").length;
    const rotated = findings.filter((f) => f.rotated).length;
    return { total, critical, rotated };
  }, [findings]);

  return (
    <section className="space-y-6">
      <SectionHeader
        kicker="Secret Detection"
        title="Secret Detection System"
        icon={KeyRound}
        description="Paste code or configuration files and the AmolOS regex engine scans for leaked API keys, tokens, cloud credentials and private keys. Findings are persisted and can be marked as rotated in your vault."
        action={
          <GlassButton
            variant="primary"
            onClick={runScan}
            disabled={scanning || !code.trim()}
          >
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
            Scan code for secrets
          </GlassButton>
        }
      />

      {/* integration cards — honest: not implemented, disabled */}
      <div className="grid gap-3 sm:grid-cols-3">
        {INTEGRATIONS.map((it, idx) => (
          <GlassCard key={it.id} delay={idx * 0.05} className="p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/[0.04] p-2.5 ring-1 ring-white/[0.06] text-muted-foreground">
                  <it.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold tracking-tight">{it.name}</p>
                  <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Not connected
                  </p>
                </div>
              </div>
              <Pill tone="default">
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-50" /> Offline
              </Pill>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Git provider integration is not yet available in this environment. Use the code paste scanner below to detect leaked secrets in any source file.
            </p>

            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} className="mt-4 block">
                  <GlassButton
                    variant="default"
                    className="w-full cursor-not-allowed opacity-50"
                    disabled
                    aria-disabled
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Connect
                  </GlassButton>
                </span>
              </TooltipTrigger>
              <TooltipContent>Git provider integration available on Business plan</TooltipContent>
            </Tooltip>
          </GlassCard>
        ))}
      </div>

      {/* stats — computed from real findings */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Total Secrets Found" value={loading ? "—" : stats.total} sub="from pasted-code scans" icon={KeyRound} accent="blue" orbs="aurora" />
        <StatTile label="Critical Exposures" value={loading ? "—" : stats.critical} sub={stats.critical > 0 ? "immediate action" : "all clear"} icon={ShieldX} accent="red" orbs="sunset" />
        <StatTile label="Rotated / Quarantined" value={loading ? "—" : stats.rotated} sub={`${stats.total > 0 ? Math.round((stats.rotated / stats.total) * 100) : 0}% of total`} icon={CheckCircle2} accent="mint" orbs="mint" />
      </div>

      {/* scan input — code paste area */}
      <GlassCard className="p-5" hover={false}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <FileCode2 className="h-4 w-4 text-accent-purple" />
            <span className="text-[11px] font-medium uppercase tracking-[0.14em]">Code to scan</span>
          </div>
          {lastScannedAt && (
            <span className="text-[11px] tabular-nums text-muted-foreground">
              last scan {new Date(lastScannedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <Input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            placeholder="optional file name (e.g. config/production.env)"
            className="h-10 sm:max-w-xs bg-white/[0.03] border-white/[0.08]"
            spellCheck={false}
            aria-label="Optional file name for the scanned code"
          />
        </div>

        <Textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={"// Paste any source code, .env file, docker-compose, terraform, etc.\n// Example patterns the engine detects:\n//   AWS_ACCESS_KEY_ID=[REDACTED:aws_access_key]\n//   GITHUB_TOKEN=[REDACTED:github_token]\n//   stripe_key = 'sk_live_xxxxxxxxxxxxxxxxxxxxxxxx'\n//   [REDACTED:ssh_private_key]"}
          className="mt-3 min-h-[200px] resize-y rounded-xl border border-white/[0.08] bg-black/40 p-3 font-mono text-[12.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/40 focus-visible:border-accent-blue/40 focus-visible:ring-accent-blue/20"
          spellCheck={false}
          aria-label="Code to scan for secrets"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-muted-foreground">
            Regex engine covers AWS · GitHub · Stripe · Google · Azure · private keys · JWTs · database URLs · generic API keys.
          </p>
          <GlassButton
            variant="primary"
            onClick={runScan}
            disabled={scanning || !code.trim()}
          >
            {scanning ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Scanning…</>
            ) : (
              <><ScanLine className="h-4 w-4" /> Scan code for secrets</>
            )}
          </GlassButton>
        </div>

        {/* scan note (honest message from the backend) */}
        <AnimatePresence>
          {scanNote && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 overflow-hidden"
            >
              <div className="flex items-start gap-2 rounded-xl bg-orange-500/[0.06] p-3 ring-1 ring-orange-500/15">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-orange" />
                <p className="text-xs leading-relaxed text-foreground/80">{scanNote}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* scanning shimmer */}
        <AnimatePresence>
          {scanning && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 overflow-hidden"
            >
              <div className="relative overflow-hidden rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.06]">
                <div className="shimmer absolute inset-0 opacity-50" />
                <p className="relative text-[11px] text-muted-foreground">
                  <span className="text-accent-purple">scan</span> running regex rules over pasted content…
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </GlassCard>

      {/* findings list + policy */}
      <div className="grid gap-4 lg:grid-cols-5">
        {/* findings list */}
        <GlassCard className="p-5 lg:col-span-3" hover={false}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent-red" />
              <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Detected Secrets
              </h2>
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {loading ? "loading…" : `${findings.length} detected · ${findings.filter((f) => !f.rotated).length} active`}
            </span>
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto scrollbar-thin pr-1">
            {/* loading skeleton */}
            {loading && (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl bg-white/[0.02] ring-1 ring-white/[0.04]" />
                ))}
              </div>
            )}

            {/* honest empty state */}
            {!loading && findings.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.01] p-8 text-center">
                <div className="rounded-2xl bg-emerald-500/[0.08] p-3 ring-1 ring-emerald-500/20">
                  <ShieldCheck className="h-6 w-6 text-accent-mint" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">No secrets detected yet</p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    Paste code below and scan to check for leaked credentials. Findings from past scans are persisted here.
                  </p>
                </div>
                <GlassButton
                  variant="ghost"
                  className="text-xs"
                  onClick={() => {
                    const ta = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Code to scan for secrets"]');
                    ta?.focus();
                    ta?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                >
                  <Search className="h-3.5 w-3.5" /> Jump to scanner
                </GlassButton>
              </div>
            )}

            <AnimatePresence initial={false}>
              {findings.map((f, idx) => {
                const meta = TYPE_META[f.type];
                const Icon = meta.icon;
                const isRevealed = revealed.has(f.id);
                return (
                  <motion.div
                    key={f.id}
                    layout
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.3, delay: idx * 0.02, ease: [0.16, 1, 0.3, 1] }}
                    className={cn(
                      "rounded-xl p-3 ring-1 transition-colors",
                      f.rotated
                        ? "bg-emerald-500/[0.04] ring-emerald-500/15 opacity-75"
                        : f.severity === "critical"
                          ? "bg-red-500/[0.04] ring-red-500/15 hover:ring-red-500/25"
                          : "bg-white/[0.02] ring-white/[0.06] hover:ring-white/[0.12]",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        "mt-0.5 rounded-lg p-2 ring-1",
                        f.rotated
                          ? "bg-emerald-500/[0.08] text-accent-mint ring-emerald-500/20"
                          : "bg-white/[0.04] text-muted-foreground ring-white/[0.06]",
                      )}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold tracking-tight">{meta.label}</span>
                          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                            {meta.provider}
                          </span>
                          <SeverityBadge severity={f.severity as Severity} />
                          {f.rotated && (
                            <Pill tone="mint">
                              <CheckCircle2 className="h-3 w-3" /> Rotated
                            </Pill>
                          )}
                        </div>

                        {/* masked value — already masked at the source by the backend */}
                        <div className="mt-2 flex items-center gap-2 rounded-lg bg-black/40 px-2.5 py-1.5 ring-1 ring-white/[0.05]">
                          <code className={cn(
                            "flex-1 overflow-x-auto scrollbar-thin font-mono text-[11.5px] break-all",
                            f.rotated ? "text-muted-foreground/60 line-through" : "text-foreground/90",
                          )}>
                            {isRevealed ? f.value : truncateMasked(f.value, f.type)}
                          </code>
                          <button
                            onClick={() => toggleReveal(f.id)}
                            className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
                            aria-label={isRevealed ? `Hide ${meta.label} value` : `Reveal ${meta.label} value`}
                          >
                            {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                        <p className="mt-1 text-[10px] text-muted-foreground/60">
                          value is masked at the source — the backend never returns raw secrets
                        </p>

                        {/* file:line + actions */}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                            <FileLock2 className="h-3 w-3" />
                            <span className="truncate max-w-[240px]">{f.file}</span>
                            <span className="text-accent-blue">:{f.line}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <GlassButton
                              variant="ghost"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => revokeSecret(f.id)}
                              disabled={f.rotated}
                            >
                              <RefreshCw className="h-3 w-3" />
                              {f.rotated ? "Rotated" : "Revoke"}
                            </GlassButton>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </GlassCard>

        {/* policy + provider breakdown */}
        <div className="space-y-4 lg:col-span-2">
          <GlassCard className="p-5">
            <div className="mb-1 flex items-center gap-2">
              <Lock className="h-4 w-4 text-accent-blue" />
              <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Secret Scanning Policy
              </h2>
            </div>
            <p className="mb-4 text-[11px] leading-relaxed text-muted-foreground">
              Policy preview — enforcement applies when the SDK is installed in your app.
            </p>

            <div className="space-y-4">
              <PolicyToggle
                id="blockCommits"
                icon={Ban}
                label="Block commits with secrets"
                description="Reject any push containing a detected secret at the pre-receive hook."
                checked={policy.blockCommits}
                onChange={(v) => {
                  setPolicy((p) => ({ ...p, blockCommits: v }));
                  toast.info(`Policy preview: block-commits ${v ? "enabled" : "disabled"}`, {
                    description: "Active when the SDK is installed in your app.",
                  });
                }}
              />
              <PolicyToggle
                id="scanPRs"
                icon={GitPullRequest}
                label="Scan pull requests"
                description="Run full secret detection on every PR diff before merge."
                checked={policy.scanPRs}
                onChange={(v) => {
                  setPolicy((p) => ({ ...p, scanPRs: v }));
                  toast.info(`Policy preview: PR scanning ${v ? "enabled" : "disabled"}`, {
                    description: "Active when the SDK is installed in your app.",
                  });
                }}
              />
              <PolicyToggle
                id="scanOnPush"
                icon={Upload}
                label="Scan on push"
                description="Real-time detection on every push to any branch."
                checked={policy.scanOnPush}
                onChange={(v) => {
                  setPolicy((p) => ({ ...p, scanOnPush: v }));
                  toast.info(`Policy preview: push scanning ${v ? "enabled" : "disabled"}`, {
                    description: "Active when the SDK is installed in your app.",
                  });
                }}
              />
              <PolicyToggle
                id="notify"
                icon={BellRing}
                label="Notify on detection"
                description="Ping #security with the commit, file and author on every hit."
                checked={policy.notify}
                onChange={(v) => {
                  setPolicy((p) => ({ ...p, notify: v }));
                  toast.info(`Policy preview: notifications ${v ? "enabled" : "disabled"}`, {
                    description: "Active when the SDK is installed in your app.",
                  });
                }}
              />
            </div>
          </GlassCard>

          {/* provider breakdown — computed from real findings */}
          <GlassCard className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-accent-orange" />
              <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                By Provider
              </h2>
            </div>
            <div className="space-y-2.5">
              {Object.entries(
                findings.reduce<Record<string, number>>((acc, f) => {
                  const p = TYPE_META[f.type].provider;
                  acc[p] = (acc[p] ?? 0) + 1;
                  return acc;
                }, {}),
              )
                .sort((a, b) => b[1] - a[1])
                .map(([provider, count]) => {
                  const pct = findings.length > 0 ? (count / findings.length) * 100 : 0;
                  return (
                    <div key={provider} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">{provider}</span>
                        <span className="tabular-nums text-foreground font-medium">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                        <motion.div
                          className="h-full rounded-full bg-white/40"
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </div>
                    </div>
                  );
                })}
              {findings.length === 0 && !loading && (
                <p className="text-xs text-muted-foreground">No secrets detected — vault is clean.</p>
              )}
              {loading && (
                <p className="text-xs text-muted-foreground">Loading from DB…</p>
              )}
            </div>
          </GlassCard>
        </div>
      </div>
    </section>
  );
}

/* ----------------------- policy toggle ----------------------- */

function PolicyToggle({
  id, icon: Icon, label, description, checked, onChange,
}: {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className={cn(
          "mt-0.5 rounded-lg p-1.5 ring-1 transition-colors",
          checked
            ? "bg-blue-500/[0.08] text-accent-blue ring-blue-500/20"
            : "bg-white/[0.04] text-muted-foreground ring-white/[0.06]",
        )}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="space-y-0.5">
          <Label htmlFor={id} className="text-sm font-medium cursor-pointer">{label}</Label>
          <p className="text-xs leading-relaxed text-muted-foreground max-w-[200px]">{description}</p>
        </div>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-label={label}
      />
    </div>
  );
}
