"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Building2, Users, ScrollText, ShieldCheck, KeyRound, Plus, UserPlus,
  Search, Download, Check, X, Fingerprint, Crown, Globe, Lock, Clock,
  FileCheck, AlertTriangle, Settings2, Server, ChevronRight, UserCog,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { GlassCard, SectionHeader, Pill, ScoreGauge } from "@/components/sentinelos/shared";
import { TENANTS, TEAM, COMPLIANCE, AUDIT_LOGS } from "@/lib/sentinelos/data";
import type { Tenant, TeamMember, ComplianceFramework, AuditLog } from "@/lib/sentinelos/types";
import { cn } from "@/lib/utils";

/* ---------- shared lookups ---------- */
type Tone = "cyan" | "magenta" | "emerald" | "amber" | "red" | "violet" | "muted";

const PLAN_TONE: Record<Tenant["plan"], Tone> = {
  free: "muted", team: "cyan", business: "violet", enterprise: "emerald",
};
const ROLE_TONE: Record<TeamMember["role"], Tone> = {
  owner: "amber", admin: "magenta", analyst: "cyan", developer: "violet", viewer: "muted",
};
const STATUS_TONE: Record<TeamMember["status"], Tone> = {
  active: "emerald", invited: "amber", suspended: "red",
};
const COMPLIANCE_TONE: Record<ComplianceFramework["status"], Tone> = {
  compliant: "emerald", warning: "amber", "non-compliant": "red",
};

const scoreClass = (s: number) =>
  s >= 90 ? "accent-emerald" : s >= 80 ? "accent-cyan" : s >= 70 ? "accent-amber" : "accent-red";

const initials = (name: string) =>
  name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();

const fmtTime = (ts: number) =>
  new Date(ts).toLocaleString("en-US", {
    month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });

/* ---------- RBAC matrix ---------- */
const RBAC_PERMISSIONS = ["read", "write", "deploy", "manage", "admin"] as const;
const RBAC_MATRIX: Record<TeamMember["role"], Record<string, boolean>> = {
  owner:     { read: true, write: true, deploy: true, manage: true, admin: true },
  admin:     { read: true, write: true, deploy: true, manage: true, admin: false },
  analyst:   { read: true, write: true, deploy: false, manage: false, admin: false },
  developer: { read: true, write: true, deploy: true, manage: false, admin: false },
  viewer:    { read: true, write: false, deploy: false, manage: false, admin: false },
};

/* ---------- SSO providers ---------- */
const SSO_PROVIDERS = [
  { id: "saml", name: "SAML 2.0", desc: "Enterprise SSO via identity provider metadata.", status: "connected", icon: KeyRound },
  { id: "oidc", name: "OIDC", desc: "OpenID Connect for modern auth flows.", status: "connected", icon: Lock },
  { id: "google", name: "Google Workspace", desc: "Domain-restricted Google sign-in.", status: "connected", icon: Globe },
  { id: "entra", name: "Microsoft Entra", desc: "Azure AD / Entra ID federation.", status: "available", icon: Building2 },
  { id: "okta", name: "Okta", desc: "Okta Workforce Identity integration.", status: "available", icon: ShieldCheck },
] as const;

const ENTERPRISE_TABS = [
  { id: "tenants", label: "Tenants", icon: Building2 },
  { id: "team", label: "Team & RBAC", icon: Users },
  { id: "audit", label: "Audit Logs", icon: ScrollText },
  { id: "compliance", label: "Compliance", icon: FileCheck },
  { id: "sso", label: "SSO", icon: KeyRound },
] as const;

/* =====================================================================
   Enterprise — main export
   ===================================================================== */
export function Enterprise() {
  return (
    <section className="space-y-6">
      <SectionHeader
        kicker="ENTERPRISE // CONTROL PLANE"
        title="Enterprise"
        description="Multi-tenancy, role-based access, single sign-on, immutable audit logs and compliance — the admin console for running SentinelOS across the org."
        icon={Building2}
      />

      <Tabs defaultValue="tenants" className="w-full">
        <TabsList className="h-9 flex-wrap">
          {ENTERPRISE_TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="font-mono text-xs">
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="tenants"><TenantsTab /></TabsContent>
        <TabsContent value="team"><TeamTab /></TabsContent>
        <TabsContent value="audit"><AuditTab /></TabsContent>
        <TabsContent value="compliance"><ComplianceTab /></TabsContent>
        <TabsContent value="sso"><SsoTab /></TabsContent>
      </Tabs>
    </section>
  );
}

/* ---------- tab transition wrapper ---------- */
function TabPanel({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/* =====================================================================
   1. Tenants
   ===================================================================== */
function TenantsTab() {
  const newTenant = () =>
    toast.success("Provisioning new tenant", {
      description: "Isolated region + RBAC scope will be ready in ~30s.",
    });

  const totals = useMemo(() => ({
    seats: TENANTS.reduce((a, t) => a + t.seats, 0),
    used: TENANTS.reduce((a, t) => a + t.usedSeats, 0),
    projects: TENANTS.reduce((a, t) => a + t.projects, 0),
    avg: Math.round(TENANTS.reduce((a, t) => a + t.score, 0) / TENANTS.length),
  }), []);

  return (
    <TabPanel>
      <div className="space-y-4">
        {/* quick stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { l: "Tenants", v: TENANTS.length, c: "accent-cyan" },
            { l: "Seats used", v: `${totals.used}/${totals.seats}`, c: "accent-emerald" },
            { l: "Projects", v: totals.projects, c: "accent-violet" },
            { l: "Avg score", v: totals.avg, c: totals.avg >= 85 ? "accent-emerald" : "accent-amber" },
          ].map((s) => (
            <GlassCard key={s.l} className="p-4" hover={false}>
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{s.l}</p>
              <p className={cn("mt-1 font-mono text-2xl font-bold tabular-nums", s.c)}>{s.v}</p>
            </GlassCard>
          ))}
        </div>

        <GlassCard hover={false} className="p-0">
          <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 accent-cyan" />
              <span className="font-mono text-xs text-muted-foreground">TENANTS · {TENANTS.length}</span>
            </div>
            <Button onClick={newTenant} size="sm" className="font-mono text-xs">
              <Plus className="h-3.5 w-3.5" /> New tenant
            </Button>
          </div>
          <div className="overflow-x-auto scrollbar-thin">
            <Table>
              <TableHeader>
                <TableRow className="border-white/5 hover:bg-transparent">
                  <TableHead className="pl-4 text-muted-foreground">Tenant</TableHead>
                  <TableHead className="text-muted-foreground">Plan</TableHead>
                  <TableHead className="text-muted-foreground">Seats</TableHead>
                  <TableHead className="text-muted-foreground">Projects</TableHead>
                  <TableHead className="text-muted-foreground">Score</TableHead>
                  <TableHead className="pr-4 text-muted-foreground">Region</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {TENANTS.map((t) => {
                  const pct = Math.round((t.usedSeats / t.seats) * 100);
                  return (
                    <TableRow key={t.id} className="border-white/5">
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400/20 to-fuchsia-500/20 font-mono text-xs font-bold ring-1 ring-white/10">
                            {initials(t.name)}
                          </div>
                          <div>
                            <p className="text-sm font-medium">{t.name}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">{t.id}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Pill tone={PLAN_TONE[t.plan]}>{t.plan}</Pill>
                      </TableCell>
                      <TableCell>
                        <div className="flex w-32 flex-col gap-1">
                          <span className="font-mono text-xs tabular-nums">
                            <span className="text-foreground">{t.usedSeats}</span>
                            <span className="text-muted-foreground"> / {t.seats}</span>
                          </span>
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                pct >= 90 ? "bg-red-400" : pct >= 70 ? "bg-amber-400" : "bg-emerald-400"
                              )}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm tabular-nums">{t.projects}</TableCell>
                      <TableCell>
                        <span className={cn("font-mono text-sm font-bold tabular-nums", scoreClass(t.score))}>
                          {t.score}
                        </span>
                      </TableCell>
                      <TableCell className="pr-4">
                        <span className="font-mono text-xs text-muted-foreground">{t.region}</span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </GlassCard>
      </div>
    </TabPanel>
  );
}

/* =====================================================================
   2. Team & RBAC
   ===================================================================== */
function TeamTab() {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamMember["role"]>("developer");

  const sendInvite = () => {
    if (!email.includes("@")) {
      toast.error("Enter a valid email address");
      return;
    }
    toast.success("Invitation sent", {
      description: `${email} invited as ${role}. They'll receive a magic link.`,
    });
    setEmail("");
    setRole("developer");
    setInviteOpen(false);
  };

  return (
    <TabPanel>
      <div className="space-y-4">
        <GlassCard hover={false} className="p-0">
          <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 accent-magenta" />
              <span className="font-mono text-xs text-muted-foreground">MEMBERS · {TEAM.length}</span>
            </div>
            <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="font-mono text-xs">
                  <UserPlus className="h-3.5 w-3.5" /> Invite member
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-strong">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 accent-cyan" /> Invite team member
                  </DialogTitle>
                  <DialogDescription>
                    They&apos;ll receive a magic sign-in link and inherit the role you pick. You can change it later.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label htmlFor="invite-email">Email address</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      placeholder="agent.scully@acme.io"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && sendInvite()}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="invite-role">Role</Label>
                    <Select value={role} onValueChange={(v) => setRole(v as TeamMember["role"])}>
                      <SelectTrigger id="invite-role" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="owner">Owner — full control</SelectItem>
                        <SelectItem value="admin">Admin — manage tenants & members</SelectItem>
                        <SelectItem value="analyst">Analyst — read & triage threats</SelectItem>
                        <SelectItem value="developer">Developer — ship & deploy</SelectItem>
                        <SelectItem value="viewer">Viewer — read only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setInviteOpen(false)}>Cancel</Button>
                  <Button onClick={sendInvite}>
                    <UserPlus className="h-4 w-4" /> Send invite
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <div className="overflow-x-auto scrollbar-thin">
            <Table>
              <TableHeader>
                <TableRow className="border-white/5 hover:bg-transparent">
                  <TableHead className="pl-4 text-muted-foreground">Member</TableHead>
                  <TableHead className="text-muted-foreground">Role</TableHead>
                  <TableHead className="text-muted-foreground">Status</TableHead>
                  <TableHead className="text-muted-foreground">MFA</TableHead>
                  <TableHead className="pr-4 text-muted-foreground">Last active</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {TEAM.map((m) => (
                  <TableRow key={m.id} className="border-white/5">
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400/30 to-fuchsia-500/30 font-mono text-[11px] font-bold ring-1 ring-white/10">
                          {initials(m.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-sm font-medium">
                            {m.name}
                            {m.role === "owner" && <Crown className="h-3 w-3 accent-amber" />}
                          </p>
                          <p className="truncate font-mono text-[10px] text-muted-foreground">{m.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Pill tone={ROLE_TONE[m.role]}>{m.role}</Pill>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                        <span
                          className={cn(
                            "inline-block h-1.5 w-1.5 rounded-full",
                            m.status === "active" && "bg-emerald-400",
                            m.status === "invited" && "bg-amber-400",
                            m.status === "suspended" && "bg-red-400"
                          )}
                        />
                        <span className={
                          m.status === "active" ? "accent-emerald" :
                          m.status === "invited" ? "accent-amber" : "accent-red"
                        }>{m.status}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      {m.mfa ? (
                        <span className="inline-flex items-center gap-1 font-mono text-xs accent-emerald">
                          <Fingerprint className="h-3.5 w-3.5" /> on
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                          <X className="h-3.5 w-3.5" /> off
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 font-mono text-xs text-muted-foreground">{m.lastActive}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </GlassCard>

        {/* RBAC matrix */}
        <GlassCard hover={false} className="p-5">
          <div className="flex items-center gap-2">
            <UserCog className="h-4 w-4 accent-violet" />
            <h3 className="text-sm font-semibold tracking-tight">Role-Based Access Control</h3>
            <Pill tone="muted" className="ml-1">matrix</Pill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Permissions granted by role. Custom roles available on Enterprise plans.
          </p>
          <div className="mt-4 overflow-x-auto scrollbar-thin">
            <Table>
              <TableHeader>
                <TableRow className="border-white/5 hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Role</TableHead>
                  {RBAC_PERMISSIONS.map((p) => (
                    <TableHead key={p} className="text-center font-mono text-[11px] uppercase text-muted-foreground">{p}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(Object.keys(RBAC_MATRIX) as TeamMember["role"][]).map((r) => (
                  <TableRow key={r} className="border-white/5">
                    <TableCell>
                      <Pill tone={ROLE_TONE[r]}>{r}</Pill>
                    </TableCell>
                    {RBAC_PERMISSIONS.map((p) => {
                      const allowed = RBAC_MATRIX[r][p];
                      return (
                        <TableCell key={p} className="text-center">
                          {allowed ? (
                            <Check className="mx-auto h-4 w-4 accent-emerald" />
                          ) : (
                            <X className="mx-auto h-4 w-4 text-muted-foreground/40" />
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </GlassCard>
      </div>
    </TabPanel>
  );
}

/* =====================================================================
   3. Audit Logs
   ===================================================================== */
function AuditTab() {
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "success" | "denied" | "error">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDIT_LOGS.filter((l) => {
      if (resultFilter !== "all" && l.result !== resultFilter) return false;
      if (!q) return true;
      return (
        l.actor.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.resource.toLowerCase().includes(q) ||
        l.ip.includes(q)
      );
    });
  }, [query, resultFilter]);

  const exportCsv = () =>
    toast.success("Audit log exported", {
      description: `${filtered.length} events → audit-${Date.now()}.csv`,
    });

  const resultMeta = (r: AuditLog["result"]) =>
    r === "success"
      ? { tone: "emerald" as Tone, label: "success" }
      : r === "denied"
      ? { tone: "red" as Tone, label: "denied" }
      : { tone: "amber" as Tone, label: "error" };

  return (
    <TabPanel>
      <GlassCard hover={false} className="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/5 px-4 py-3">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 accent-cyan" />
            <span className="font-mono text-xs text-muted-foreground">AUDIT · {filtered.length} / {AUDIT_LOGS.length}</span>
          </div>
          <div className="relative ml-auto flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search actor, action, resource, IP…"
              className="h-8 pl-8 font-mono text-xs"
              aria-label="Search audit logs"
            />
          </div>
          <Select value={resultFilter} onValueChange={(v) => setResultFilter(v as typeof resultFilter)}>
            <SelectTrigger size="sm" className="h-8 w-28 font-mono text-xs" aria-label="Filter by result">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">all</SelectItem>
              <SelectItem value="success">success</SelectItem>
              <SelectItem value="denied">denied</SelectItem>
              <SelectItem value="error">error</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={exportCsv} size="sm" variant="secondary" className="h-8 font-mono text-xs">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>

        <div className="max-h-[520px] overflow-y-auto scrollbar-thin">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
              <Search className="h-6 w-6 text-muted-foreground/40" />
              <p className="font-mono text-xs text-muted-foreground">No log entries match your search.</p>
            </div>
          ) : (
            <ul className="divide-y divide-white/5">
              {filtered.map((l) => {
                const meta = resultMeta(l.result);
                const isAgent = /\(agent\)/.test(l.actor);
                const isSystem = l.actor === "unknown";
                return (
                  <li key={l.id} className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center">
                    <span className="w-44 shrink-0 font-mono text-[11px] text-muted-foreground">{fmtTime(l.timestamp)}</span>
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ring-1",
                          isAgent
                            ? "bg-fuchsia-500/10 text-fuchsia-300 ring-fuchsia-500/30"
                            : isSystem
                            ? "bg-red-500/10 text-red-300 ring-red-500/30"
                            : "bg-cyan-500/10 text-cyan-300 ring-cyan-500/30"
                        )}
                      >
                        {l.actor}
                      </span>
                      <span className="truncate text-sm">
                        <span className="text-foreground">{l.action}</span>
                        <span className="text-muted-foreground"> → </span>
                        <span className="font-mono text-xs text-muted-foreground">{l.resource}</span>
                      </span>
                    </div>
                    <span className="w-28 shrink-0 font-mono text-[11px] text-muted-foreground sm:text-right">{l.ip}</span>
                    <span className="w-20 shrink-0">
                      <Pill tone={meta.tone}>{meta.label}</Pill>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </GlassCard>
    </TabPanel>
  );
}

/* =====================================================================
   4. Compliance
   ===================================================================== */
function ComplianceTab() {
  const barData = COMPLIANCE.map((c) => ({
    name: c.short,
    rate: Math.round((c.passed / c.controls) * 100),
    status: c.status,
  }));

  const generate = (c: ComplianceFramework) =>
    toast.success(`${c.short} report queued`, {
      description: `Evidence for ${c.passed}/${c.controls} controls collected.`,
    });

  return (
    <TabPanel>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COMPLIANCE.map((c, i) => {
            const pct = Math.round((c.passed / c.controls) * 100);
            return (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.05, 0.3) }}
              >
                <GlassCard className="flex h-full flex-col items-center p-5 text-center">
                  <ScoreGauge score={pct} size={120} label="controls" />
                  <div className="mt-3 space-y-1">
                    <h3 className="text-sm font-semibold tracking-tight">{c.name}</h3>
                    <p className="font-mono text-xs text-muted-foreground">
                      {c.passed} / {c.controls} controls · next audit {c.nextAudit}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Pill tone={COMPLIANCE_TONE[c.status]}>
                      {c.status === "compliant" && <Check className="h-3 w-3" />}
                      {c.status === "non-compliant" && <AlertTriangle className="h-3 w-3" />}
                      {c.status}
                    </Pill>
                  </div>
                  <Button
                    onClick={() => generate(c)}
                    size="sm"
                    variant="outline"
                    className="mt-4 w-full font-mono text-xs"
                  >
                    <FileCheck className="h-3.5 w-3.5" /> Generate report
                  </Button>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>

        <GlassCard hover={false} className="p-5">
          <div className="flex items-center gap-2">
            <FileCheck className="h-4 w-4 accent-emerald" />
            <h3 className="text-sm font-semibold tracking-tight">Control Pass-Rate by Framework</h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Live evidence collected continuously by the Veritas compliance agent.
          </p>
          <div className="mt-4 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11, fontFamily: "var(--font-geist-mono), monospace" }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  contentStyle={{
                    background: "rgba(12,10,26,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                    fontSize: 12,
                    fontFamily: "var(--font-geist-mono), monospace",
                  }}
                  formatter={(v: number) => [`${v}%`, "pass-rate"]}
                />
                <Bar dataKey="rate" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {barData.map((d, idx) => (
                    <Cell
                      key={idx}
                      fill={d.status === "compliant" ? "#00ffa3" : d.status === "warning" ? "#ffb020" : "#ff3860"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>
    </TabPanel>
  );
}

/* =====================================================================
   5. SSO
   ===================================================================== */
function SsoTab() {
  const [enforceSso, setEnforceSso] = useState(true);
  const [scim, setScim] = useState(false);
  const [sessionHours, setSessionHours] = useState("8");

  return (
    <TabPanel>
      <div className="grid gap-4 lg:grid-cols-5">
        {/* Providers */}
        <GlassCard hover={false} className="p-5 lg:col-span-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 accent-cyan" />
            <h3 className="text-sm font-semibold tracking-tight">Identity Providers</h3>
            <Pill tone="muted" className="ml-1">{SSO_PROVIDERS.filter((p) => p.status === "connected").length} connected</Pill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Federate sign-in across your identity providers. Users authenticate once, SentinelOS enforces RBAC.
          </p>
          <ul className="mt-4 space-y-2">
            {SSO_PROVIDERS.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 ring-1 ring-white/10 accent-cyan">
                    <p.icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.desc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:ml-auto">
                  {p.status === "connected" ? (
                    <>
                      <Pill tone="emerald"><span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" /> connected</Pill>
                      <Button size="sm" variant="outline" className="h-7 font-mono text-xs" onClick={() => toast.success(`${p.name} settings opened`)}>
                        <Settings2 className="h-3 w-3" /> Configure
                      </Button>
                    </>
                  ) : (
                    <>
                      <Pill tone="muted">available</Pill>
                      <Button size="sm" variant="secondary" className="h-7 font-mono text-xs" onClick={() => toast.success(`${p.name} connection started`, { description: "Upload metadata XML or enter issuer URL." })}>
                        <Plus className="h-3 w-3" /> Connect
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </GlassCard>

        {/* Settings */}
        <div className="space-y-4 lg:col-span-2">
          <GlassCard hover={false} className="p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 accent-magenta" />
              <h3 className="text-sm font-semibold tracking-tight">Access Policy</h3>
            </div>
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="enforce-sso" className="text-sm">Enforce SSO</Label>
                  <p className="text-xs text-muted-foreground">Disable password login for all members.</p>
                </div>
                <Switch id="enforce-sso" checked={enforceSso} onCheckedChange={(v) => { setEnforceSso(v); toast.success(`SSO enforcement ${v ? "enabled" : "disabled"}`); }} />
              </div>
              <div className="h-px bg-white/5" />
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="scim" className="text-sm">SCIM provisioning</Label>
                  <p className="text-xs text-muted-foreground">Auto-sync users & groups from your IdP.</p>
                </div>
                <Switch id="scim" checked={scim} onCheckedChange={(v) => { setScim(v); toast.success(`SCIM provisioning ${v ? "enabled" : "disabled"}`); }} />
              </div>
              <div className="h-px bg-white/5" />
              <div className="space-y-2">
                <Label htmlFor="session" className="flex items-center gap-1.5 text-sm">
                  <Clock className="h-3.5 w-3.5 accent-amber" /> Session lifetime
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="session"
                    type="number"
                    min={1}
                    max={720}
                    value={sessionHours}
                    onChange={(e) => setSessionHours(e.target.value)}
                    className="h-8 w-24 font-mono text-sm"
                  />
                  <span className="font-mono text-xs text-muted-foreground">hours</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="ml-auto h-8 font-mono text-xs"
                    onClick={() => toast.success("Session policy updated", { description: `Sessions expire after ${sessionHours}h of inactivity.` })}
                  >
                    Apply
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Idle timeout before re-authentication is required.</p>
              </div>
            </div>
          </GlassCard>

          <GlassCard hover={false} className="p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 accent-emerald" />
              <h3 className="text-sm font-semibold tracking-tight">Posture</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {[
                { l: "SSO-enforced accounts", v: "100%", c: "accent-emerald" },
                { l: "MFA adoption", v: "83%", c: "accent-cyan" },
                { l: "SCIM-managed users", v: scim ? "syncing" : "off", c: scim ? "accent-emerald" : "text-muted-foreground" },
                { l: "Idle session cap", v: `${sessionHours}h`, c: "accent-amber" },
              ].map((r) => (
                <li key={r.l} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{r.l}</span>
                  <span className={cn("font-mono font-bold", r.c)}>{r.v}</span>
                </li>
              ))}
            </ul>
            <Button variant="ghost" size="sm" className="mt-3 w-full font-mono text-xs">
              View access policy <ChevronRight className="h-3 w-3" />
            </Button>
          </GlassCard>
        </div>
      </div>
    </TabPanel>
  );
}
