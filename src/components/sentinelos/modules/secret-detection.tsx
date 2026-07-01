"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound, Cloud, Github, Gitlab, CreditCard, Database, FileLock2,
  Fingerprint, Key, Search, Eye, EyeOff, ShieldCheck, ShieldX,
  RefreshCw, ExternalLink, AlertTriangle, CheckCircle2,
  Lock, BellRing, GitPullRequest, Upload, Ban, ScanLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  GlassCard, SectionHeader, StatTile, SeverityBadge, Pill,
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

function maskValue(value: string, type: SecretType): string {
  if (type === "private-key") {
    const lines = value.split("\n");
    return `${lines[0] ?? ""}\n${"•".repeat(40)}\n${lines[lines.length - 1] ?? ""}`;
  }
  if (type === "database-url") {
    // mask the credentials portion only
    return value.replace(/(:\/\/[^:]+:)[^@]+(@)/, "$1••••••••$2");
  }
  if (type === "jwt") {
    if (value.length <= 24) return "•".repeat(value.length);
    return `${value.slice(0, 12)}${"•".repeat(20)}${value.slice(-8)}`;
  }
  if (value.length <= 12) return "•".repeat(value.length);
  return `${value.slice(0, 4)}${"•".repeat(Math.min(value.length - 8, 28))}${value.slice(-4)}`;
}

/* realistic seeded findings — these represent secrets already discovered */
const SEEDED_FINDINGS: SecretFinding[] = [
  {
    id: "sec-1", type: "aws", value: "AKIAIOSFODNN7EXAMPLE",
    file: "config/production.env", line: 14, severity: "critical", provider: "AWS", rotated: false,
  },
  {
    id: "sec-2", type: "github", value: "ghp_4f8d2a9c1e7b6d5a3f2c1b9a8d7e6f5c4b3a",
    file: ".scripts/deploy.sh", line: 8, severity: "critical", provider: "GitHub", rotated: false,
  },
  {
    id: "sec-3", type: "stripe", value: "sk_live_51Hqk2fF8d2a9c1e7b6d5a3f2c1b9a8d7e",
    file: "src/lib/payments.ts", line: 42, severity: "critical", provider: "Stripe", rotated: false,
  },
  {
    id: "sec-4", type: "private-key", value: "-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEAz9xK2vP7...truncated...\n-----END RSA PRIVATE KEY-----",
    file: "secrets/id_rsa", line: 1, severity: "critical", provider: "OpenSSL", rotated: true,
  },
  {
    id: "sec-5", type: "jwt", value: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6ImFkbWluIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
    file: "tests/fixtures/auth.json", line: 3, severity: "high", provider: "Auth", rotated: false,
  },
  {
    id: "sec-6", type: "database-url", value: "postgres://acme_admin:s3cr3tP@ss@db.acme.io:5432/production",
    file: "docker-compose.yml", line: 21, severity: "high", provider: "Postgres", rotated: false,
  },
  {
    id: "sec-7", type: "gcp", value: "AIzaSyA1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6",
    file: "src/services/maps.ts", line: 17, severity: "medium", provider: "Google Cloud", rotated: false,
  },
  {
    id: "sec-8", type: "api-key", value: "sk_internal_3f8d2a9c1e7b6d5a3f2c1b9a8d7e6f5c",
    file: ".env.local", line: 5, severity: "high", provider: "Internal", rotated: false,
  },
  {
    id: "sec-9", type: "azure", value: "DefaultEndpointsProtocol=https;AccountName=acmestorage;AccountKey=q9Xk2Lp7Rt8Vm3Nc6Bw1Yz4De5Hg8Jk2Ln3Mp4Qr7St==",
    file: "infra/azure.tf", line: 33, severity: "high", provider: "Azure", rotated: false,
  },
  {
    id: "sec-10", type: "token", value: "Bearer dGhpcyBpcyBhIGZha2UgYWNjZXNzIHRva2VuIGZvciBkZW1v",
    file: "src/api/client.ts", line: 56, severity: "low", provider: "Internal", rotated: true,
  },
];

interface Integration {
  id: "github" | "gitlab" | "bitbucket";
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  connected: boolean;
  reposScanned: number;
  secretsFound: number;
}

const INTEGRATIONS: Integration[] = [
  { id: "github", name: "GitHub", icon: Github, accent: "accent-cyan", connected: true, reposScanned: 47, secretsFound: 12 },
  { id: "gitlab", name: "GitLab", icon: Gitlab, accent: "accent-magenta", connected: true, reposScanned: 18, secretsFound: 3 },
  { id: "bitbucket", name: "Bitbucket", icon: GitPullRequest, accent: "accent-emerald", connected: false, reposScanned: 0, secretsFound: 0 },
];

/* ----------------------- component ----------------------- */

export function SecretDetection() {
  const [repo, setRepo] = useState("https://github.com/acme-io/core-api");
  const [findings, setFindings] = useState<SecretFinding[]>(SEEDED_FINDINGS);
  const [scanning, setScanning] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [integrationState, setIntegrationState] = useState<Record<string, boolean>>(
    () => Object.fromEntries(INTEGRATIONS.map((i) => [i.id, i.connected])) as Record<string, boolean>,
  );

  const [policy, setPolicy] = useState({
    blockCommits: true,
    scanPRs: true,
    scanOnPush: true,
    notify: false,
  });

  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
  }, []);

  const toggleReveal = useCallback((id: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const revokeSecret = useCallback((id: string) => {
    setFindings((prev) =>
      prev.map((f) => (f.id === id ? { ...f, rotated: !f.rotated } : f)),
    );
    const finding = findings.find((f) => f.id === id);
    if (finding) {
      const meta = TYPE_META[finding.type];
      if (!finding.rotated) {
        toast.success(`${meta.label} revoked & rotated`, {
          description: `${meta.provider} credential quarantined in vault.`,
        });
      } else {
        toast.info("Rotation reverted — secret active again");
      }
    }
  }, [findings]);

  const runScan = useCallback(async () => {
    if (scanning) return;
    setScanning(true);
    toast.info("Secret scan initiated", { description: `Probing ${repo}` });

    // shimmer ~2s, then either fetch or use seeded
    try {
      const resPromise = fetch("/api/secrets/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo }),
      });

      // enforce a minimum ~2s shimmer for the hacker-movie effect
      const [res] = await Promise.all([
        resPromise,
        new Promise((r) => { scanTimerRef.current = setTimeout(r, 2000); }),
      ]);

      const data = await res.json().catch(() => null);
      const incoming: SecretFinding[] = Array.isArray(data?.findings) ? data.findings : [];

      // merge: keep current rotation state for matching ids, append new findings
      setFindings((prev) => {
        if (incoming.length === 0) return prev;
        const rotationMap = new Map(prev.map((f) => [f.id, f.rotated]));
        const merged = incoming.map((f) => ({
          ...f,
          rotated: rotationMap.has(f.id) ? (rotationMap.get(f.id) as boolean) : f.rotated,
        }));
        return merged;
      });
      toast.success(`Scan complete — ${incoming.length} secrets detected`, {
        description: incoming.filter((f) => f.severity === "critical").length > 0
          ? `${incoming.filter((f) => f.severity === "critical").length} critical · action required`
          : "No critical exposures",
      });
    } catch {
      // keep seeded findings, just toast
      toast.warning("Scan service degraded — showing cached results");
    } finally {
      setScanning(false);
    }
  }, [repo, scanning]);

  const connectIntegration = useCallback((id: string, name: string) => {
    const nowConnected = !integrationState[id];
    setIntegrationState((prev) => ({ ...prev, [id]: nowConnected }));
    toast[nowConnected ? "success" : "info"](
      nowConnected ? `${name} connected` : `${name} disconnected`,
    );
  }, [integrationState]);

  /* derived stats */
  const stats = useMemo(() => {
    const total = findings.length;
    const critical = findings.filter((f) => f.severity === "critical").length;
    const rotated = findings.filter((f) => f.rotated).length;
    return { total, critical, rotated };
  }, [findings]);

  return (
    <section className="space-y-6">
      <SectionHeader
        kicker="SECRETS // DETECTION"
        title="Secret Detection System"
        icon={KeyRound}
        description="Continuously scan every commit across GitHub, GitLab and Bitbucket for leaked API keys, tokens, credentials and cloud secrets — with one-click rotation into the SentinelOS vault."
        action={
          <Button
            onClick={runScan}
            disabled={scanning}
            className="cyber-frame bg-gradient-to-r from-fuchsia-500/20 to-cyan-500/20 text-fuchsia-200 ring-1 ring-fuchsia-400/40 hover:from-fuchsia-500/30 hover:to-cyan-500/30"
          >
            <ScanLine className="h-4 w-4" />
            Scan repository
          </Button>
        }
      />

      {/* integration cards */}
      <div className="grid gap-3 sm:grid-cols-3">
        {INTEGRATIONS.map((it, idx) => {
          const connected = integrationState[it.id];
          return (
            <motion.div
              key={it.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
            >
              <GlassCard className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={cn("rounded-lg bg-white/5 p-2.5 ring-1 ring-white/10", it.accent)}>
                      <it.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{it.name}</p>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        {connected ? "Connected" : "Not connected"}
                      </p>
                    </div>
                  </div>
                  {connected ? (
                    <Pill tone="emerald">
                      <span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-current" /> Live
                    </Pill>
                  ) : (
                    <Pill tone="muted">Offline</Pill>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Repos scanned</p>
                    <p className="mt-0.5 font-mono text-xl font-bold tabular-nums">{it.reposScanned}</p>
                  </div>
                  <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Secrets found</p>
                    <p className={cn(
                      "mt-0.5 font-mono text-xl font-bold tabular-nums",
                      it.secretsFound > 0 ? "accent-red" : "accent-emerald",
                    )}>{it.secretsFound}</p>
                  </div>
                </div>

                <Button
                  variant={connected ? "outline" : "default"}
                  size="sm"
                  className={cn(
                    "mt-4 w-full",
                    !connected && "bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-black font-medium hover:from-cyan-400 hover:to-fuchsia-400",
                  )}
                  onClick={() => connectIntegration(it.id, it.name)}
                >
                  {connected ? (
                    <><ShieldX className="h-3.5 w-3.5" /> Disconnect</>
                  ) : (
                    <><ShieldCheck className="h-3.5 w-3.5" /> Connect</>
                  )}
                </Button>
              </GlassCard>
            </motion.div>
          );
        })}
      </div>

      {/* stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Total Secrets Found" value={stats.total} sub="across all integrations" icon={KeyRound} accent="cyan" />
        <StatTile label="Critical Exposures" value={stats.critical} sub={stats.critical > 0 ? "immediate action" : "all clear"} icon={ShieldX} accent="red" />
        <StatTile label="Rotated / Quarantined" value={stats.rotated} sub={`${stats.total > 0 ? Math.round((stats.rotated / stats.total) * 100) : 0}% of total`} icon={CheckCircle2} accent="emerald" />
      </div>

      {/* scan input */}
      <GlassCard className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Search className="h-4 w-4 accent-violet" />
            <span className="font-mono text-xs uppercase tracking-wider">Repository URL</span>
          </div>
          <Input
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            placeholder="https://github.com/org/repo"
            className="font-mono h-10 flex-1"
            spellCheck={false}
            aria-label="Repository URL to scan"
          />
          <Button
            onClick={runScan}
            disabled={scanning || !repo.trim()}
            className="h-10 bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-black font-semibold shadow-[0_0_24px_-6px_rgba(192,38,255,0.6)] hover:from-fuchsia-400 hover:to-cyan-400 disabled:opacity-50"
          >
            {scanning ? (
              <><RefreshCw className="h-4 w-4 animate-spin" /> Scanning…</>
            ) : (
              <><ScanLine className="h-4 w-4" /> Scan now</>
            )}
          </Button>
        </div>

        {/* scan progress shimmer */}
        <AnimatePresence>
          {scanning && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 overflow-hidden"
            >
              <div className="relative rounded-md border border-white/5 bg-black/40 p-3">
                <div className="absolute inset-x-0 top-0 h-px scanline" />
                <p className="font-mono text-[11px] text-muted-foreground">
                  <span className="accent-violet">[scan]</span> walking git history · HEAD…{" "}
                  <span className="cursor-blink">tree-walk</span>
                </p>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  <span className="accent-cyan">[regex]</span> 18 entropy + signature rules · scanning 4,219 commits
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
              <KeyRound className="h-4 w-4 accent-red" />
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
                Secrets Found
              </h2>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">
              {findings.length} detected · {findings.filter((f) => !f.rotated).length} active
            </span>
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto scrollbar-thin pr-1">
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
                    transition={{ duration: 0.25, delay: idx * 0.02 }}
                    className={cn(
                      "rounded-lg border bg-white/[0.02] p-3 transition-colors",
                      f.rotated
                        ? "border-emerald-500/20 opacity-75"
                        : f.severity === "critical"
                          ? "border-red-500/25 hover:border-red-500/40"
                          : "border-white/5 hover:border-cyan-500/30",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        "mt-0.5 rounded-md p-2 ring-1",
                        f.rotated
                          ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
                          : "bg-white/5 text-muted-foreground ring-white/10",
                      )}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{meta.label}</span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            {meta.provider}
                          </span>
                          <SeverityBadge severity={f.severity as Severity} />
                          {f.rotated && (
                            <Pill tone="emerald">
                              <CheckCircle2 className="h-3 w-3" /> Rotated
                            </Pill>
                          )}
                        </div>

                        {/* masked value */}
                        <div className="mt-2 flex items-center gap-2 rounded-md border border-white/5 bg-black/50 px-2.5 py-1.5">
                          <code className={cn(
                            "flex-1 overflow-x-auto scrollbar-thin font-mono text-[11.5px]",
                            f.rotated ? "text-muted-foreground/60 line-through" : "text-amber-200/90",
                          )}>
                            {isRevealed ? f.value : maskValue(f.value, f.type)}
                          </code>
                          <button
                            onClick={() => toggleReveal(f.id)}
                            className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-white/5 hover:text-cyan-300"
                            aria-label={isRevealed ? `Hide ${meta.label} value` : `Reveal ${meta.label} value`}
                            disabled={f.rotated}
                          >
                            {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>

                        {/* file:line + actions */}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                            <FileLock2 className="h-3 w-3" />
                            <span className="truncate">{f.file}</span>
                            <span className="accent-cyan">:{f.line}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant={f.rotated ? "outline" : "destructive"}
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => revokeSecret(f.id)}
                            >
                              <RefreshCw className="h-3 w-3" />
                              {f.rotated ? "Restore" : "Revoke"}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2.5 text-[11px] text-cyan-300 hover:text-cyan-200"
                              onClick={() => toast.info(`Opening ${f.file}:${f.line} in repo`, { description: repo })}
                            >
                              <ExternalLink className="h-3 w-3" />
                              View in repo
                            </Button>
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
            <div className="mb-4 flex items-center gap-2">
              <Lock className="h-4 w-4 accent-cyan" />
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
                Secret Scanning Policy
              </h2>
            </div>

            <div className="space-y-4">
              <PolicyToggle
                id="blockCommits"
                icon={Ban}
                label="Block commits with secrets"
                description="Reject any push containing a detected secret at the pre-receive hook."
                checked={policy.blockCommits}
                onChange={(v) => {
                  setPolicy((p) => ({ ...p, blockCommits: v }));
                  toast.success(`Secret blocking ${v ? "enabled" : "disabled"}`);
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
                  toast.success(`PR scanning ${v ? "enabled" : "disabled"}`);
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
                  toast.success(`Push scanning ${v ? "enabled" : "disabled"}`);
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
                  toast.success(`Notifications ${v ? "enabled" : "disabled"}`);
                }}
              />
            </div>
          </GlassCard>

          {/* provider breakdown */}
          <GlassCard className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 accent-amber" />
              <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
                By Provider
              </h2>
            </div>
            <div className="space-y-2">
              {Object.entries(
                findings.reduce<Record<string, number>>((acc, f) => {
                  const p = TYPE_META[f.type].provider;
                  acc[p] = (acc[p] ?? 0) + 1;
                  return acc;
                }, {}),
              )
                .sort((a, b) => b[1] - a[1])
                .map(([provider, count]) => {
                  const pct = (count / findings.length) * 100;
                  return (
                    <div key={provider} className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-muted-foreground">{provider}</span>
                        <span className="tabular-nums text-foreground">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: "linear-gradient(90deg, #c026ff, #22e3ff)" }}
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.5 }}
                        />
                      </div>
                    </div>
                  );
                })}
              {findings.length === 0 && (
                <p className="font-mono text-xs text-muted-foreground">No secrets detected — vault is clean.</p>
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
          "mt-0.5 rounded-md p-1.5 ring-1 transition-colors",
          checked
            ? "bg-cyan-500/10 text-cyan-300 ring-cyan-500/30"
            : "bg-white/5 text-muted-foreground ring-white/10",
        )}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="space-y-0.5">
          <Label htmlFor={id} className="text-sm font-medium cursor-pointer">{label}</Label>
          <p className="text-xs text-muted-foreground max-w-[200px]">{description}</p>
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
