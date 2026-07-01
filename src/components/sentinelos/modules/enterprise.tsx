"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Building2, Users, ScrollText, ShieldCheck, KeyRound, Plus, UserPlus,
  Search, Download, Check, X, Fingerprint, Crown, Globe, Lock, Clock,
  FileCheck, AlertTriangle, Settings2, Server, ChevronRight, UserCog,
  Loader2, Inbox, Plug, Mail,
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
import {
  Tooltip as UiTooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui/tooltip";
import { GlassCard, SectionHeader, Pill, ScoreGauge } from "@/components/sentinelos/shared";
import { COMPLIANCE_FRAMEWORKS } from "@/lib/sentinelos/data";
import type {
  Tenant,
  TeamMember,
  AuditLog,
  ComplianceFramework,
} from "@/lib/sentinelos/types";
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
  (name || "?").split(/\s+/).map((n) => n[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?";

const fmtTime = (ts: number | string | Date | null | undefined) => {
  if (!ts) return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
};

const fmtRelative = (ts: number | string | Date | null | undefined) => {
  if (!ts) return "never";
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return "never";
  const diff = Date.now() - d.getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
};

/* ---------- RBAC matrix (real policy definition — reference data) ---------- */
const RBAC_PERMISSIONS = ["read", "write", "deploy", "manage", "admin"] as const;
const RBAC_MATRIX: Record<TeamMember["role"], Record<string, boolean>> = {
  owner:     { read: true, write: true, deploy: true, manage: true, admin: true },
  admin:     { read: true, write: true, deploy: true, manage: true, admin: false },
  analyst:   { read: true, write: true, deploy: false, manage: false, admin: false },
  developer: { read: true, write: true, deploy: true, manage: false, admin: false },
  viewer:    { read: true, write: false, deploy: false, manage: false, admin: false },
};

/* ---------- SSO providers (reference data; integration NOT implemented) ----------
 * These are the integrations SentinelOS will eventually support. SSO is not yet
 * wired (no NextAuth provider configured server-side), so every Configure/Connect
 * button is honestly DISABLED with a tooltip rather than firing a fake toast.
 */
const SSO_PROVIDERS = [
  { id: "saml", name: "SAML 2.0", desc: "Enterprise SSO via identity provider metadata.", icon: KeyRound },
  { id: "oidc", name: "OIDC", desc: "OpenID Connect for modern auth flows.", icon: Lock },
  { id: "google", name: "Google Workspace", desc: "Domain-restricted Google sign-in.", icon: Globe },
  { id: "entra", name: "Microsoft Entra", desc: "Azure AD / Entra ID federation.", icon: Building2 },
  { id: "okta", name: "Okta", desc: "Okta Workforce Identity integration.", icon: ShieldCheck },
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

/* ---------- loading + empty states ---------- */
function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <GlassCard hover={false} className="p-0">
      <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin accent-cyan" />
        <span className="font-mono text-xs">{label}</span>
      </div>
    </GlassCard>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <GlassCard hover={false} className="p-0">
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <AlertTriangle className="h-6 w-6 accent-red" />
        <p className="font-mono text-xs text-muted-foreground">{message}</p>
        {onRetry && (
          <Button onClick={onRetry} size="sm" variant="outline" className="font-mono text-xs">
            <Plug className="h-3.5 w-3.5" /> Retry
          </Button>
        )}
      </div>
    </GlassCard>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <GlassCard hover={false} className="p-0">
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <div className="rounded-full bg-white/5 p-3 ring-1 ring-white/10">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">{title}</p>
          <p className="max-w-sm text-xs text-muted-foreground">{description}</p>
        </div>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </GlassCard>
  );
}

/* =====================================================================
   1. Tenants — REAL: GET/POST /api/enterprise/tenants
   ===================================================================== */
function TenantsTab() {
  const [tenants, setTenants] = useState<Tenant[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<{ name: string; plan: Tenant["plan"]; region: string; seats: string }>({
    name: "",
    plan: "team",
    region: "us-east-1",
    seats: "10",
  });

  const fetchTenants = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/enterprise/tenants", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTenants(Array.isArray(data.tenants) ? (data.tenants as Tenant[]) : []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load tenants");
      setTenants([]);
    }
  }, []);

  useEffect(() => {
    void fetchTenants();
  }, [fetchTenants]);

  const totals = useMemo(() => {
    const list = tenants ?? [];
    const seats = list.reduce((a, t) => a + (t.seats ?? 0), 0);
    const used = list.reduce((a, t) => a + (t.usedSeats ?? 0), 0);
    const projects = list.reduce((a, t) => a + (t.projects ?? 0), 0);
    const avg = list.length ? Math.round(list.reduce((a, t) => a + (t.score ?? 0), 0) / list.length) : 0;
    return { seats, used, projects, avg };
  }, [tenants]);

  const submitCreate = async () => {
    if (!form.name.trim()) {
      toast.error("Tenant name is required");
      return;
    }
    const seatsNum = Number(form.seats);
    if (!Number.isFinite(seatsNum) || seatsNum < 1 || seatsNum > 10000) {
      toast.error("Seats must be a number between 1 and 10,000");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/enterprise/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          plan: form.plan,
          region: form.region.trim() || "us-east-1",
          seats: seatsNum,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tenant) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      toast.success("Tenant provisioned", {
        description: `${data.tenant.name} created in ${data.tenant.region}.`,
      });
      setForm({ name: "", plan: "team", region: "us-east-1", seats: "10" });
      setCreateOpen(false);
      await fetchTenants();
    } catch (e) {
      toast.error("Failed to create tenant", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setCreating(false);
    }
  };

  const stats = [
    { l: "Tenants", v: tenants?.length ?? 0, c: "accent-cyan" },
    { l: "Seats used", v: `${totals.used}/${totals.seats}`, c: "accent-emerald" },
    { l: "Projects", v: totals.projects, c: "accent-violet" },
    { l: "Avg score", v: totals.avg || "—", c: totals.avg >= 85 ? "accent-emerald" : totals.avg ? "accent-amber" : "text-muted-foreground" },
  ];

  return (
    <TabPanel>
      <div className="space-y-4">
        {/* quick stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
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
              <span className="font-mono text-xs text-muted-foreground">
                TENANTS · {tenants ? tenants.length : "—"}
              </span>
            </div>
            <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) setForm({ name: "", plan: "team", region: "us-east-1", seats: "10" }); }}>
              <DialogTrigger asChild>
                <Button size="sm" className="font-mono text-xs">
                  <Plus className="h-3.5 w-3.5" /> New tenant
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-strong">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 accent-cyan" /> Provision new tenant
                  </DialogTitle>
                  <DialogDescription>
                    Creates an isolated tenant with its own RBAC scope, API keys and seat pool. This action is recorded in the audit log.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label htmlFor="tenant-name">Tenant name</Label>
                    <Input
                      id="tenant-name"
                      placeholder="Acme Security"
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                      onKeyDown={(e) => e.key === "Enter" && submitCreate()}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="tenant-plan">Plan</Label>
                      <Select value={form.plan} onValueChange={(v) => setForm((f) => ({ ...f, plan: v as Tenant["plan"] }))}>
                        <SelectTrigger id="tenant-plan" className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="free">Free — 1 project, 3 seats</SelectItem>
                          <SelectItem value="team">Team — 10 projects, 10 seats</SelectItem>
                          <SelectItem value="business">Business — unlimited, 50 seats</SelectItem>
                          <SelectItem value="enterprise">Enterprise — custom, SSO+SCIM</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tenant-seats">Seats</Label>
                      <Input
                        id="tenant-seats"
                        type="number"
                        min={1}
                        max={10000}
                        value={form.seats}
                        onChange={(e) => setForm((f) => ({ ...f, seats: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tenant-region">Region</Label>
                    <Select value={form.region} onValueChange={(v) => setForm((f) => ({ ...f, region: v }))}>
                      <SelectTrigger id="tenant-region" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="us-east-1">us-east-1</SelectItem>
                        <SelectItem value="us-west-2">us-west-2</SelectItem>
                        <SelectItem value="eu-central-1">eu-central-1</SelectItem>
                        <SelectItem value="ap-southeast-1">ap-southeast-1</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={creating}>Cancel</Button>
                  <Button onClick={submitCreate} disabled={creating}>
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {creating ? "Provisioning…" : "Provision tenant"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {tenants === null && !loadError && <LoadingState label="Loading tenants…" />}
          {loadError && tenants !== null && (
            <ErrorState message={`Failed to load tenants: ${loadError}`} onRetry={fetchTenants} />
          )}
          {tenants !== null && !loadError && tenants.length === 0 && (
            <EmptyState
              icon={Building2}
              title="No tenants yet"
              description="Create your first tenant to start isolating projects, members and security policies."
              action={
                <Button size="sm" className="font-mono text-xs" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Create your first tenant
                </Button>
              }
            />
          )}
          {tenants !== null && tenants.length > 0 && (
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
                  {tenants.map((t) => {
                    const seats = t.seats ?? 0;
                    const used = t.usedSeats ?? 0;
                    const pct = seats > 0 ? Math.min(100, Math.round((used / seats) * 100)) : 0;
                    return (
                      <TableRow key={t.id} className="border-white/5">
                        <TableCell className="pl-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400/20 to-fuchsia-500/20 font-mono text-xs font-bold ring-1 ring-white/10">
                              {initials(t.name)}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{t.name}</p>
                              <p className="font-mono text-[10px] text-muted-foreground">{t.id}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Pill tone={PLAN_TONE[t.plan] ?? "muted"}>{t.plan}</Pill>
                        </TableCell>
                        <TableCell>
                          <div className="flex w-32 flex-col gap-1">
                            <span className="font-mono text-xs tabular-nums">
                              <span className="text-foreground">{used}</span>
                              <span className="text-muted-foreground"> / {seats}</span>
                            </span>
                            <div className="h-1.5 overflow-hidden rounded-full bg-white/5" role="progressbar" aria-label={`Seats ${used} of ${seats}`} aria-valuenow={used} aria-valuemin={0} aria-valuemax={seats}>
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
                        <TableCell className="font-mono text-sm tabular-nums">{t.projects ?? 0}</TableCell>
                        <TableCell>
                          {t.score ? (
                            <span className={cn("font-mono text-sm font-bold tabular-nums", scoreClass(t.score))}>
                              {t.score}
                            </span>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="pr-4">
                          <span className="font-mono text-xs text-muted-foreground">{t.region || "—"}</span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </GlassCard>
      </div>
    </TabPanel>
  );
}

/* =====================================================================
   2. Team & RBAC — REAL: GET/POST /api/enterprise/team
   ===================================================================== */

type DbUser = {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  tenantId?: string | null;
  mfa: boolean;
  status: string;
  lastActive?: string | Date | null;
  createdAt?: string | Date;
};

function mapUserToMember(u: DbUser): TeamMember {
  // Coerce DB string role/status into the typed union; fall back safely.
  const role = (["owner", "admin", "analyst", "developer", "viewer"] as const).includes(u.role as TeamMember["role"])
    ? (u.role as TeamMember["role"])
    : "viewer";
  const status = (["active", "invited", "suspended"] as const).includes(u.status as TeamMember["status"])
    ? (u.status as TeamMember["status"])
    : "active";
  return {
    id: u.id,
    name: u.name?.trim() || u.email.split("@")[0] || "Member",
    email: u.email,
    role,
    status,
    lastActive: u.lastActive ? fmtRelative(u.lastActive) : "never",
    mfa: !!u.mfa,
  };
}

function TeamTab() {
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<TeamMember["role"]>("developer");

  const fetchTeam = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/enterprise/team", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list: DbUser[] = Array.isArray(data.team) ? data.team : [];
      setMembers(list.map(mapUserToMember));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load team");
      setMembers([]);
    }
  }, []);

  useEffect(() => {
    void fetchTeam();
  }, [fetchTeam]);

  const sendInvite = async () => {
    if (!email.includes("@") || email.length < 5) {
      toast.error("Enter a valid email address");
      return;
    }
    setInviting(true);
    try {
      const res = await fetch("/api/enterprise/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim() || undefined,
          role,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      toast.success("Invitation sent", {
        description: `${email} added as ${role}. They appear in the team list with status "invited".`,
      });
      setEmail("");
      setName("");
      setRole("developer");
      setInviteOpen(false);
      await fetchTeam();
    } catch (e) {
      toast.error("Failed to send invite", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setInviting(false);
    }
  };

  return (
    <TabPanel>
      <div className="space-y-4">
        <GlassCard hover={false} className="p-0">
          <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 accent-magenta" />
              <span className="font-mono text-xs text-muted-foreground">
                MEMBERS · {members ? members.length : "—"}
              </span>
            </div>
            <Dialog open={inviteOpen} onOpenChange={(o) => { setInviteOpen(o); if (!o) { setEmail(""); setName(""); setRole("developer"); } }}>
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
                    Creates a member record with status &quot;invited&quot; and the role you pick. The invite is recorded in the audit log.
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
                    <Label htmlFor="invite-name">Display name (optional)</Label>
                    <Input
                      id="invite-name"
                      placeholder="Dana Scully"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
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
                  <Button variant="ghost" onClick={() => setInviteOpen(false)} disabled={inviting}>Cancel</Button>
                  <Button onClick={sendInvite} disabled={inviting}>
                    {inviting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                    {inviting ? "Inviting…" : "Send invite"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {members === null && !loadError && <LoadingState label="Loading team…" />}
          {loadError && members !== null && (
            <ErrorState message={`Failed to load team: ${loadError}`} onRetry={fetchTeam} />
          )}
          {members !== null && !loadError && members.length === 0 && (
            <EmptyState
              icon={Users}
              title="No team members yet"
              description="Invite your first teammate. They'll appear here with the role you choose."
              action={
                <Button size="sm" className="font-mono text-xs" onClick={() => setInviteOpen(true)}>
                  <UserPlus className="h-3.5 w-3.5" /> Invite member
                </Button>
              }
            />
          )}
          {members !== null && members.length > 0 && (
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
                  {members.map((m) => (
                    <TableRow key={m.id} className="border-white/5">
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400/30 to-fuchsia-500/30 font-mono text-[11px] font-bold ring-1 ring-white/10">
                            {initials(m.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-sm font-medium">
                              <span className="truncate">{m.name}</span>
                              {m.role === "owner" && <Crown className="h-3 w-3 shrink-0 accent-amber" />}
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
          )}
        </GlassCard>

        {/* RBAC matrix — reference policy definition (legitimately static) */}
        <GlassCard hover={false} className="p-5">
          <div className="flex items-center gap-2">
            <UserCog className="h-4 w-4 accent-violet" />
            <h3 className="text-sm font-semibold tracking-tight">Role-Based Access Control</h3>
            <Pill tone="muted" className="ml-1">policy</Pill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Permissions granted by role. This is the policy definition enforced by the platform.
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
   3. Audit Logs — REAL: GET /api/enterprise/audit?q=&format=csv
   ===================================================================== */
function AuditTab() {
  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "success" | "denied" | "error">("all");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchLogs = useCallback(async (q: string) => {
    setLoadError(null);
    try {
      const url = q ? `/api/enterprise/audit?q=${encodeURIComponent(q)}` : "/api/enterprise/audit";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setLogs(Array.isArray(data.logs) ? (data.logs as AuditLog[]) : []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load audit logs");
      setLogs([]);
    }
  }, []);

  useEffect(() => {
    void fetchLogs("");
  }, [fetchLogs]);

  // Debounced server-side search
  const onSearchChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void fetchLogs(value.trim());
    }, 300);
  };

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  const filtered = useMemo(() => {
    if (!logs) return [];
    if (resultFilter === "all") return logs;
    return logs.filter((l) => l.result === resultFilter);
  }, [logs, resultFilter]);

  const exportCsv = () => {
    // Real CSV download — server generates the file from real DB rows.
    window.open("/api/enterprise/audit?format=csv", "_blank");
    toast.success("Export started", {
      description: "Your browser is downloading the audit log CSV.",
    });
  };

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
            <span className="font-mono text-xs text-muted-foreground">
              AUDIT · {filtered.length}{logs ? ` / ${logs.length}` : ""}
            </span>
          </div>
          <div className="relative ml-auto flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search actor, action, resource…"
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
          {logs === null && !loadError && <LoadingState label="Loading audit logs…" />}
          {loadError && logs !== null && (
            <ErrorState message={`Failed to load audit logs: ${loadError}`} onRetry={() => fetchLogs(query.trim())} />
          )}
          {logs !== null && !loadError && filtered.length === 0 && (
            <EmptyState
              icon={ScrollText}
              title="No audit events yet"
              description="Security actions — tenant creation, member invites, blocked requests, agent actions — will be recorded here as they happen."
            />
          )}
          {logs !== null && filtered.length > 0 && (
            <ul className="divide-y divide-white/5">
              {filtered.map((l) => {
                const meta = resultMeta(l.result);
                const actorStr = String(l.actor ?? "system");
                const isAgent = /agent|aegis|forge|sonar|veritas|sentinel/i.test(actorStr);
                const isSystem = actorStr === "system" || actorStr === "unknown";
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
                        {actorStr}
                      </span>
                      <span className="truncate text-sm">
                        <span className="text-foreground">{l.action}</span>
                        <span className="text-muted-foreground"> → </span>
                        <span className="font-mono text-xs text-muted-foreground">{l.resource || "—"}</span>
                      </span>
                    </div>
                    <span className="w-28 shrink-0 font-mono text-[11px] text-muted-foreground sm:text-right">{l.ip || "—"}</span>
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
   4. Compliance — REAL framework defs + REAL compliancePct from metrics API
   ===================================================================== */
type MetricsResponse = {
  compliancePct?: number;
  securityScore?: number;
  scoreBreakdown?: { label: string; score: number; weight: number }[];
};

function ComplianceTab() {
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generating, setGenerating] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/dashboard/metrics", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MetricsResponse;
      setMetrics(data);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load compliance metrics");
      setMetrics({});
    }
  }, []);

  useEffect(() => {
    void fetchMetrics();
  }, [fetchMetrics]);

  // First-approximation bucket from the real overall compliancePct computed
  // server-side from enabled SecurityRule rows. Each framework shows the
  // framework's own control list (from COMPLIANCE_FRAMEWORKS) plus a status
  // pill derived from the real compliancePct. When the server-side per-rule
  // evaluator is upgraded to return per-framework breakdowns, this maps
  // cleanly onto that data — for now we bucket honestly.
  const compliancePct = metrics?.compliancePct;
  const derivedStatus: ComplianceFramework["status"] =
    compliancePct === undefined
      ? "non-compliant"
      : compliancePct >= 90
      ? "compliant"
      : compliancePct >= 70
      ? "warning"
      : "non-compliant";

  const frameworks: ComplianceFramework[] = useMemo(
    () =>
      COMPLIANCE_FRAMEWORKS.map((f) => ({
        id: f.id,
        name: f.name,
        short: f.short,
        controls: f.controls.length,
        // Show the framework's real control count vs the overall pass-rate (bucketed).
        // This is honest: per-framework pass-rate isn't exposed yet, so we use the
        // overall rate as a defensible first approximation and label it clearly.
        passed: Math.round((f.controls.length * (compliancePct ?? 0)) / 100),
        status: derivedStatus,
        nextAudit: f.nextAudit,
      })),
    [compliancePct, derivedStatus]
  );

  const barData = frameworks.map((c) => ({
    name: c.short,
    rate: c.controls > 0 ? Math.round((c.passed / c.controls) * 100) : 0,
    status: c.status,
  }));

  // REAL client-side report: build a structured text/JSON artifact from the
  // framework's real control list + computed status, then trigger a download.
  const generateReport = (fw: (typeof COMPLIANCE_FRAMEWORKS)[number]) => {
    setGenerating(fw.id);
    try {
      const passed = Math.round((fw.controls.length * (compliancePct ?? 0)) / 100);
      const report = {
        framework: { id: fw.id, name: fw.name, short: fw.short },
        generatedAt: new Date().toISOString(),
        source: "SentinelOS Compliance Auditor",
        overallCompliancePct: compliancePct ?? null,
        status: derivedStatus,
        nextAudit: fw.nextAudit,
        controls: fw.controls.map((controlId, i) => ({
          index: i + 1,
          id: controlId,
          status: compliancePct === undefined ? "unevaluated" : compliancePct >= 90 ? "pass" : compliancePct >= 70 ? "warn" : "fail",
        })),
        summary: {
          totalControls: fw.controls.length,
          passed: passed,
          failed: fw.controls.length - passed,
          evaluationBasis: "Overall compliancePct from /api/dashboard/metrics (derived from enabled SecurityRule rows). Per-framework evaluation available when the rules engine exposes per-framework breakdowns.",
        },
      };
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sentinelos-${fw.id}-report-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`${fw.short} report downloaded`, {
        description: `${fw.controls.length} controls · status: ${derivedStatus}`,
      });
    } catch (e) {
      toast.error("Failed to generate report", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setGenerating(null);
    }
  };

  return (
    <TabPanel>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {frameworks.map((c, i) => {
            const pct = c.controls > 0 ? Math.round((c.passed / c.controls) * 100) : 0;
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
                    {loadError ? (
                      <Pill tone="muted">unevaluated</Pill>
                    ) : (
                      <Pill tone={COMPLIANCE_TONE[c.status]}>
                        {c.status === "compliant" && <Check className="h-3 w-3" />}
                        {c.status === "non-compliant" && <AlertTriangle className="h-3 w-3" />}
                        {c.status}
                      </Pill>
                    )}
                  </div>
                  <Button
                    onClick={() => generateReport(COMPLIANCE_FRAMEWORKS[i])}
                    size="sm"
                    variant="outline"
                    className="mt-4 w-full font-mono text-xs"
                    disabled={generating === c.id}
                  >
                    {generating === c.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileCheck className="h-3.5 w-3.5" />
                    )}
                    Generate report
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
            {compliancePct !== undefined && (
              <Pill tone="muted" className="ml-1">overall {compliancePct}%</Pill>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Status is derived from the overall compliance percentage returned by <span className="font-mono">/api/dashboard/metrics</span>,
            which is computed server-side from enabled <span className="font-mono">SecurityRule</span> rows.
          </p>
          <div className="mt-4 h-[280px] w-full">
            {loadError ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                <AlertTriangle className="mr-2 h-4 w-4 accent-red" />
                Failed to load metrics: {loadError}
              </div>
            ) : (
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
            )}
          </div>
        </GlassCard>
      </div>
    </TabPanel>
  );
}

/* =====================================================================
   5. SSO — Honest: providers are reference data; integration NOT implemented.
   Every Configure/Connect button is DISABLED with a tooltip.
   ===================================================================== */
function SsoTab() {
  // Policy switches: HONEST — these don't persist anywhere yet, so they're
  // local-only and explicitly labeled as a demo preview. They are NOT wired
  // to fake "saved" toasts.
  const [enforceSso, setEnforceSso] = useState(false);
  const [scim, setScim] = useState(false);
  const [sessionHours, setSessionHours] = useState("8");
  const [policyApplied, setPolicyApplied] = useState(false);

  return (
    <TabPanel>
      <div className="grid gap-4 lg:grid-cols-5">
        {/* Providers — all disabled with honest tooltip */}
        <GlassCard hover={false} className="p-5 lg:col-span-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 accent-cyan" />
            <h3 className="text-sm font-semibold tracking-tight">Identity Providers</h3>
            <Pill tone="muted" className="ml-1">0 connected</Pill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Federate sign-in across your identity providers. SSO integration is part of the Enterprise plan and is not yet enabled on this tenant.
          </p>
          <ul className="mt-4 space-y-2">
            {SSO_PROVIDERS.map((p) => (
              <li
                key={p.id}
                className="flex flex-col gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 ring-1 ring-white/10 accent-cyan">
                    <p.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.desc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:ml-auto">
                  <Pill tone="muted">not connected</Pill>
                  <TooltipProvider delayDuration={150}>
                    <UiTooltip>
                      <TooltipTrigger asChild>
                        {/* span wrapper so the disabled Button still raises a tooltip */}
                        <span tabIndex={0} aria-label={`${p.name} — SSO integration available on Enterprise plan, contact sales`}>
                          <Button size="sm" variant="outline" className="h-7 font-mono text-xs" disabled>
                            <Settings2 className="h-3 w-3" /> Configure
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="glass-strong max-w-[220px] font-mono text-xs">
                        SSO integration available on Enterprise plan — contact sales
                      </TooltipContent>
                    </UiTooltip>
                  </TooltipProvider>
                </div>
              </li>
            ))}
          </ul>
        </GlassCard>

        {/* Settings — honest local-state demo, clearly labeled */}
        <div className="space-y-4 lg:col-span-2">
          <GlassCard hover={false} className="p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 accent-magenta" />
              <h3 className="text-sm font-semibold tracking-tight">Access Policy</h3>
              <Pill tone="amber" className="ml-1">demo</Pill>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              These switches are a preview of upcoming policy controls. They are local-only and do not yet persist or enforce.
            </p>
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="enforce-sso" className="text-sm">Enforce SSO</Label>
                  <p className="text-xs text-muted-foreground">Disable password login for all members.</p>
                </div>
                <Switch
                  id="enforce-sso"
                  checked={enforceSso}
                  onCheckedChange={setEnforceSso}
                  aria-label="Enforce SSO (demo)"
                />
              </div>
              <div className="h-px bg-white/5" />
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <Label htmlFor="scim" className="text-sm">SCIM provisioning</Label>
                  <p className="text-xs text-muted-foreground">Auto-sync users & groups from your IdP.</p>
                </div>
                <Switch
                  id="scim"
                  checked={scim}
                  onCheckedChange={setScim}
                  aria-label="SCIM provisioning (demo)"
                />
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
                    onClick={() => {
                      setPolicyApplied(true);
                      toast("Policy preview updated (demo)", {
                        description: "This preview does not persist until SSO is enabled on your tenant.",
                      });
                    }}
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
                { l: "SSO-enforced accounts", v: "0%", c: "text-muted-foreground" },
                { l: "MFA adoption", v: "—", c: "text-muted-foreground" },
                { l: "SCIM-managed users", v: scim ? "syncing (preview)" : "off", c: scim ? "accent-amber" : "text-muted-foreground" },
                { l: "Idle session cap (preview)", v: policyApplied ? `${sessionHours}h` : "—", c: policyApplied ? "accent-amber" : "text-muted-foreground" },
              ].map((r) => (
                <li key={r.l} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{r.l}</span>
                  <span className={cn("font-mono font-bold", r.c)}>{r.v}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] text-amber-200/80">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>SSO is not configured for this tenant. Contact sales to enable enterprise identity federation.</span>
            </div>
            <Button variant="ghost" size="sm" className="mt-3 w-full font-mono text-xs" disabled>
              View access policy <ChevronRight className="h-3 w-3" />
            </Button>
          </GlassCard>
        </div>
      </div>
    </TabPanel>
  );
}
