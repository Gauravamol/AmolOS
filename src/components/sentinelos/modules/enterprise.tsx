"use client";

/* =====================================================================
   AmolOS Phase 2 — Organization & Identity
   ---------------------------------------------------------------------
   The visible deliverable of the Phase 2 RBAC architecture.

   43 action-based permissions · 7 system roles · multi-tenant isolation
   Public access continues to work; auth unlocks advanced capabilities.

   Design language: Apple VisionOS × Linear. 90% monochromatic, sparing
   accents, real 3D elevation (solid-1..4), minimal colorful shadows
   (shadow-blue/purple/mint/orange/red), premium solid surfaces
   (solid-surface / solid-surface-blue/purple/mint). Real DB data only.
   ===================================================================== */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Building2, Users, ScrollText, ShieldCheck, Plus, UserPlus,
  Search, Download, Check, Fingerprint, Crown, Globe, Clock,
  AlertTriangle, ChevronDown, Loader2, Inbox, Mail, Github, Chrome,
  Shield, UserCog, Eye, Briefcase, Cpu, FileBarChart, Server, Code,
  CircleUser,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Tooltip as UiTooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  GlassCard, SectionHeader, Pill, GlassButton, StatTile,
} from "@/components/sentinelos/shared";
import { cn } from "@/lib/utils";

/* ============================================================
   Constants
   ============================================================ */

const EASE = [0.16, 1, 0.3, 1] as const;

type Category = "security" | "org" | "billing" | "agents" | "reports" | "platform";

const CATEGORIES_ORDER: Category[] = [
  "security", "org", "agents", "reports", "billing", "platform",
];

/** Reference metadata for the 6 permission categories (labels + icons + tone). */
const CATEGORY_META: Record<
  Category,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: "blue" | "purple" | "mint" | "orange" | "red" | "default";
    blurb: string;
  }
> = {
  security: {
    label: "Security",
    icon: ShieldCheck,
    tone: "red",
    blurb: "Scans, vulnerabilities, threats, secrets",
  },
  org: {
    label: "Organization",
    icon: Building2,
    tone: "blue",
    blurb: "Team, roles, tenants, workspaces, projects",
  },
  agents: {
    label: "Agents",
    icon: Cpu,
    tone: "purple",
    blurb: "AI security agent invocation & config",
  },
  reports: {
    label: "Reports",
    icon: FileBarChart,
    tone: "mint",
    blurb: "Generation, viewing, export",
  },
  billing: {
    label: "Billing",
    icon: Briefcase,
    tone: "orange",
    blurb: "Plans, payment methods, invoices",
  },
  platform: {
    label: "Platform",
    icon: Server,
    tone: "red",
    blurb: "Super-admin platform control",
  },
};

const PLAN_TONE: Record<string, "default" | "blue" | "purple" | "mint" | "orange" | "red"> = {
  free: "default",
  team: "default",
  business: "blue",
  enterprise: "mint",
  mssp: "purple",
};

const ENTERPRISE_TABS = [
  { id: "identity", label: "Identity", icon: CircleUser },
  { id: "organizations", label: "Organizations", icon: Building2 },
  { id: "roles", label: "Roles & Permissions", icon: Shield },
  { id: "team", label: "Team", icon: Users },
  { id: "audit", label: "Audit", icon: ScrollText },
] as const;

/* ============================================================
   Types — mirror the API response shapes (kept module-local)
   ============================================================ */

interface MeResponse {
  authenticated: boolean;
  user: {
    id: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
  } | null;
  organization: {
    id: string;
    name: string;
    slug: string;
    plan: string;
  } | null;
  membership: {
    roleId: string;
    roleSlug: string;
    roleWeight: number;
  } | null;
  permissions: string[];
  isPlatformAdmin: boolean;
  note?: string;
}

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  region: string;
  seats: number;
  members: number;
  projects: number;
  isMember: boolean;
}

interface RolePermission {
  action: string;
  resource: string;
  category: Category;
  isDangerous?: boolean;
}

interface RoleRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  color: string | null;
  weight: number;
  isDefault: boolean;
  permissions: RolePermission[];
}

interface PermissionDef {
  action: string;
  resource: string;
  description: string;
  category: Category;
  isDangerous?: boolean;
}

interface MembershipRow {
  id: string;
  userId: string;
  organizationId: string;
  roleId: string;
  status: string;
  joinedAt: string;
  invitedAt: string | null;
  invitedBy: string | null;
  user: {
    id: string;
    email: string;
    name: string | null;
    avatarUrl: string | null;
    mfa: boolean;
    status: string;
    lastActive: string | null;
  };
  role: {
    id: string;
    slug: string;
    name: string;
    color: string | null;
    weight: number;
    description: string | null;
  };
}

interface AuditLogRow {
  id: string;
  actorLabel?: string;
  actorType?: string;
  action: string;
  resource: string;
  ip: string | null;
  timestamp: number | string;
  result: string; // success | denied | error
}

/* ============================================================
   Helpers
   ============================================================ */

const initials = (name: string) =>
  (name || "?")
    .split(/\s+/)
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?";

const fmtTime = (ts: number | string | Date | null | undefined) => {
  if (!ts) return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
};

const fmtDate = (ts: number | string | Date | null | undefined) => {
  if (!ts) return "—";
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" });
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

const hexToRgba = (hex: string, alpha: number) => {
  let m = (hex || "").replace("#", "");
  if (m.length === 3) m = m.split("").map((c) => c + c).join("");
  const r = parseInt(m.substring(0, 2), 16);
  const g = parseInt(m.substring(2, 4), 16);
  const b = parseInt(m.substring(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(142, 142, 147, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const RESULT_TONE: Record<string, "default" | "blue" | "purple" | "mint" | "orange" | "red"> = {
  success: "mint",
  denied: "red",
  error: "orange",
};

const ACCENT_TEXT: Record<string, string> = {
  default: "text-foreground",
  blue: "text-accent-blue",
  purple: "text-accent-purple",
  mint: "text-accent-mint",
  orange: "text-accent-orange",
  red: "text-accent-red",
};

function groupByCategory(perms: RolePermission[]): Record<Category, RolePermission[]> {
  const out: Record<Category, RolePermission[]> = {
    security: [], org: [], billing: [], agents: [], reports: [], platform: [],
  };
  for (const p of perms) {
    if (out[p.category]) out[p.category].push(p);
  }
  return out;
}

/** Pick a representative icon per system role slug. */
function RoleIcon({
  slug,
  className,
  style,
}: {
  slug: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const map: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
    "super-admin": Crown,
    "org-owner": Building2,
    "security-lead": Shield,
    "security-analyst": ShieldCheck,
    developer: Code,
    auditor: Eye,
    "billing-manager": Briefcase,
  };
  const Icon = map[slug] || Shield;
  return <Icon className={className} style={style} />;
}

/** A soft pill tinted with a role's hex color (the shadcn Pill only takes preset tones). */
function RolePill({
  name,
  color,
  slug,
  className,
}: {
  name: string;
  color?: string | null;
  slug?: string;
  className?: string;
}) {
  const c = color || "#8e8e93";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
        className
      )}
      style={{
        backgroundColor: hexToRgba(c, 0.1),
        color: c,
        boxShadow: `inset 0 0 0 1px ${hexToRgba(c, 0.25)}`,
      }}
    >
      {slug === "org-owner" && <Crown className="h-3 w-3" />}
      {slug === "super-admin" && <Shield className="h-3 w-3" />}
      {name}
    </span>
  );
}

/* ============================================================
   Enterprise — main export
   ============================================================ */
export function Enterprise() {
  // Resolve identity once at the parent level so every tab can react to
  // authed vs public state without duplicate fetches.
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/identity/me", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as MeResponse;
        if (!cancelled) setMe(data);
      } catch {
        if (!cancelled) setMe(null);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const isAuthed = !!me?.authenticated;

  return (
    <section className="space-y-6">
      <SectionHeader
        kicker="Organization & Identity"
        title="Identity, Roles & Organizations"
        description="Phase 2 architecture: 43 action-based permissions, 7 system roles, multi-tenant isolation. Public access continues to work; sign in unlocks team management, multi-org, and advanced capabilities."
        icon={Shield}
        action={
          <div className="hidden sm:flex items-center gap-2">
            <Pill tone={isAuthed ? "mint" : "default"}>
              <span
                className={cn(
                  "inline-block h-1.5 w-1.5 rounded-full",
                  isAuthed ? "bg-emerald-400" : "bg-white/40"
                )}
              />
              {isAuthed ? "Authenticated" : "Public access"}
            </Pill>
          </div>
        }
      />

      <Tabs defaultValue="identity" className="w-full">
        <TabsList className="glass h-auto flex-wrap gap-1 rounded-2xl p-1.5">
          {ENTERPRISE_TABS.map((t) => (
            <TabsTrigger
              key={t.id}
              value={t.id}
              className="rounded-xl px-3.5 py-1.5 text-[13px] font-medium data-[state=active]:glass-active data-[state=active]:text-foreground"
            >
              <t.icon className="h-[15px] w-[15px]" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="identity" className="mt-4">
          <IdentityTab me={me} />
        </TabsContent>
        <TabsContent value="organizations" className="mt-4">
          <OrganizationsTab me={me} />
        </TabsContent>
        <TabsContent value="roles" className="mt-4">
          <RolesTab me={me} />
        </TabsContent>
        <TabsContent value="team" className="mt-4">
          <TeamTab me={me} />
        </TabsContent>
        <TabsContent value="audit" className="mt-4">
          <AuditTab />
        </TabsContent>
      </Tabs>
    </section>
  );
}

/* ============================================================
   Shared tab primitives
   ============================================================ */

function TabPanel({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-accent-blue" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="rounded-full bg-red-500/[0.08] p-2.5 ring-1 ring-red-500/20">
        <AlertTriangle className="h-4 w-4 text-accent-red" />
      </div>
      <p className="text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <GlassButton variant="default" onClick={onRetry} className="px-3 py-1.5 text-xs">
          Retry
        </GlassButton>
      )}
    </div>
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
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.08]">
        <Icon className="h-5 w-5 text-muted-foreground" />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold tracking-tight">{title}</p>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/* ============================================================
   1. Identity — fetch /api/identity/me
   ============================================================ */
function IdentityTab({ me }: { me: MeResponse | null }) {
  const [roles, setRoles] = useState<RoleRow[]>([]);

  useEffect(() => {
    fetch("/api/identity/roles", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { roles: [] }))
      .then((d) => setRoles(Array.isArray(d.roles) ? (d.roles as RoleRow[]) : []))
      .catch(() => setRoles([]));
  }, []);

  if (!me) {
    return (
      <TabPanel>
        <LoadingState label="Resolving identity…" />
      </TabPanel>
    );
  }

  /* ---------- Public access ---------- */
  if (!me.authenticated || !me.user) {
    return (
      <TabPanel>
        <div className="space-y-4">
          <GlassCard elevation={3} hover={false} className="p-6 sm:p-8">
            <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
              {/* 3D solid-surface avatar (anonymous) */}
              <div className="solid-surface flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl">
                <Globe className="h-9 w-9 text-muted-foreground" />
              </div>
              <div className="flex-1 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone="default">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-white/40" />
                    Public access
                  </Pill>
                </div>
                <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  You&apos;re exploring AmolOS in public mode
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Sign in with GitHub or Google to unlock team management, multi-organization
                  switching, role-based access control, and advanced capabilities. The full Phase 2
                  identity architecture is visible below in read-only mode.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <TooltipProvider delayDuration={150}>
                    <UiTooltip>
                      <TooltipTrigger asChild>
                        <span tabIndex={0} aria-label="GitHub sign-in coming soon">
                          <GlassButton variant="default" disabled className="opacity-60">
                            <Github className="h-3.5 w-3.5" /> Continue with GitHub
                            <Pill tone="default" className="ml-1 !py-0.5">
                              Soon
                            </Pill>
                          </GlassButton>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="text-xs">
                        OAuth sign-in coming soon
                      </TooltipContent>
                    </UiTooltip>
                  </TooltipProvider>
                  <TooltipProvider delayDuration={150}>
                    <UiTooltip>
                      <TooltipTrigger asChild>
                        <span tabIndex={0} aria-label="Google sign-in coming soon">
                          <GlassButton variant="default" disabled className="opacity-60">
                            <Chrome className="h-3.5 w-3.5" /> Continue with Google
                            <Pill tone="default" className="ml-1 !py-0.5">
                              Soon
                            </Pill>
                          </GlassButton>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" className="text-xs">
                        OAuth sign-in coming soon
                      </TooltipContent>
                    </UiTooltip>
                  </TooltipProvider>
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Architecture overview — read-only */}
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile
              label="Permissions"
              value={43}
              icon={Shield}
              accent="blue"
              sub="Action-based, 6 categories"
            />
            <StatTile
              label="System roles"
              value={7}
              icon={UserCog}
              accent="purple"
              sub="Seeded hierarchy"
            />
            <StatTile
              label="Tenant isolation"
              value="On"
              icon={Building2}
              accent="mint"
              sub="Per-org scoping"
            />
          </div>
        </div>
      </TabPanel>
    );
  }

  /* ---------- Authenticated ---------- */
  const user = me.user!;
  const roleSlug = me.membership?.roleSlug;
  const role = roles.find((r) => r.slug === roleSlug) || null;
  const roleColor = role?.color || null;

  return (
    <TabPanel>
      <div className="space-y-4">
        <GlassCard elevation={3} hover={false} className="p-6 sm:p-8" orbs="trust">
          <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            {/* 3D solid-surface avatar */}
            <div className="solid-surface flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl text-xl font-semibold tracking-tight">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name || user.email}
                  className="h-full w-full rounded-2xl object-cover"
                />
              ) : (
                <span>{initials(user.name || user.email)}</span>
              )}
            </div>

            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="mint">
                  <Check className="h-3 w-3" /> Authenticated
                </Pill>
                {me.isPlatformAdmin && (
                  <Pill tone="red">
                    <Crown className="h-3 w-3" /> Platform admin
                  </Pill>
                )}
                {me.membership && (
                  <RolePill
                    name={role?.name || me.membership.roleSlug}
                    color={roleColor}
                    slug={me.membership.roleSlug}
                  />
                )}
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  {user.name || user.email.split("@")[0]}
                </h2>
                <p className="text-sm text-muted-foreground">{user.email}</p>
              </div>
              {me.organization ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm font-medium">{me.organization.name}</span>
                  <Pill tone={PLAN_TONE[me.organization.plan] || "default"}>
                    {me.organization.plan}
                  </Pill>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {me.organization.slug}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
                  <Globe className="h-3.5 w-3.5" /> No active organization — platform-level context
                </div>
              )}
            </div>

            <div className="grid w-full grid-cols-3 gap-3 border-t border-white/[0.06] pt-4 sm:w-auto sm:flex-col sm:gap-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
              <div className="space-y-1 sm:space-y-0.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Permissions
                </p>
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">
                  {me.permissions.length}
                </p>
              </div>
              <div className="space-y-1 sm:space-y-0.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Role weight
                </p>
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">
                  {me.membership?.roleWeight ?? "—"}
                </p>
              </div>
              <div className="space-y-1 sm:space-y-0.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  Platform
                </p>
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">
                  {me.isPlatformAdmin ? "Yes" : "No"}
                </p>
              </div>
            </div>
          </div>
        </GlassCard>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Granted permissions"
            value={me.permissions.length}
            icon={Shield}
            accent="blue"
            sub="From your active role"
          />
          <StatTile
            label="System roles"
            value={roles.length || 7}
            icon={UserCog}
            accent="purple"
            sub="In the hierarchy"
          />
          <StatTile
            label="Active organization"
            value={me.organization?.name || "—"}
            icon={Building2}
            accent="mint"
            sub={me.organization?.plan || "platform-level"}
          />
        </div>
      </div>
    </TabPanel>
  );
}

/* ============================================================
   2. Organizations — fetch /api/identity/organizations
   ============================================================ */
function OrganizationsTab({ me }: { me: MeResponse | null }) {
  const [orgs, setOrgs] = useState<OrgRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: "",
    plan: "team",
    region: "us-east-1",
    seats: "10",
  });

  const fetchOrgs = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/identity/organizations", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOrgs(Array.isArray(data.organizations) ? (data.organizations as OrgRow[]) : []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load organizations");
      setOrgs([]);
    }
  }, []);

  useEffect(() => {
    void fetchOrgs();
  }, [fetchOrgs]);

  const isAuthed = !!me?.authenticated;

  const submitCreate = async () => {
    if (!form.name.trim()) {
      toast.error("Organization name is required");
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
          ownerId: me?.user?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.organization) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      toast.success("Organization created", {
        description: `${data.organization.name} provisioned in ${data.organization.region}.`,
      });
      setForm({ name: "", plan: "team", region: "us-east-1", seats: "10" });
      setCreateOpen(false);
      await fetchOrgs();
    } catch (e) {
      toast.error("Failed to create organization", {
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <TabPanel>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {orgs ? orgs.length : "—"} organizations
          </p>
          {isAuthed ? (
            <GlassButton
              variant="primary"
              onClick={() => setCreateOpen(true)}
              className="px-3.5 py-2 text-[13px]"
            >
              <Plus className="h-3.5 w-3.5" /> New organization
            </GlassButton>
          ) : (
            <TooltipProvider delayDuration={150}>
              <UiTooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} aria-label="New organization requires sign-in">
                    <GlassButton variant="default" disabled className="opacity-60">
                      <Plus className="h-3.5 w-3.5" /> New organization
                    </GlassButton>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[240px] text-xs">
                  Requires organization owner permissions — sign in to create
                </TooltipContent>
              </UiTooltip>
            </TooltipProvider>
          )}
        </div>

        <Dialog
          open={createOpen}
          onOpenChange={(o) => {
            setCreateOpen(o);
            if (!o) setForm({ name: "", plan: "team", region: "us-east-1", seats: "10" });
          }}
        >
          <DialogContent className="glass-strong rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                <span className="rounded-lg bg-white/[0.06] p-1.5 ring-1 ring-white/[0.08]">
                  <Building2 className="h-4 w-4 text-accent-blue" />
                </span>
                Provision new organization
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed">
                Creates an isolated tenant with its own RBAC scope, API keys, and seat pool. This
                action is recorded in the audit log.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="org-name">Organization name</Label>
                <Input
                  id="org-name"
                  placeholder="Acme Security"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && submitCreate()}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="org-plan">Plan</Label>
                  <Select
                    value={form.plan}
                    onValueChange={(v) => setForm((f) => ({ ...f, plan: v }))}
                  >
                    <SelectTrigger id="org-plan" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="free">Free — 1 project, 3 seats</SelectItem>
                      <SelectItem value="team">Team — 10 projects, 10 seats</SelectItem>
                      <SelectItem value="business">Business — unlimited, 50 seats</SelectItem>
                      <SelectItem value="enterprise">Enterprise — custom, SSO+SCIM</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="org-seats">Seats</Label>
                  <Input
                    id="org-seats"
                    type="number"
                    min={1}
                    max={10000}
                    value={form.seats}
                    onChange={(e) => setForm((f) => ({ ...f, seats: e.target.value }))}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="org-region">Region</Label>
                <Select
                  value={form.region}
                  onValueChange={(v) => setForm((f) => ({ ...f, region: v }))}
                >
                  <SelectTrigger id="org-region" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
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
              <GlassButton
                variant="ghost"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
                className="px-3.5 py-2 text-[13px]"
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                onClick={submitCreate}
                disabled={creating}
                className="px-3.5 py-2 text-[13px]"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                {creating ? "Provisioning…" : "Provision organization"}
              </GlassButton>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {orgs === null && !loadError && <LoadingState label="Loading organizations…" />}
        {loadError && orgs !== null && (
          <ErrorState message={`Failed to load organizations: ${loadError}`} onRetry={fetchOrgs} />
        )}
        {orgs !== null && !loadError && orgs.length === 0 && (
          <EmptyState
            icon={Inbox}
            title="No organizations yet"
            description="Provision your first organization to start isolating projects, members, and security policies."
          />
        )}
        {orgs !== null && orgs.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {orgs.map((o, i) => (
              <motion.div
                key={o.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: Math.min(i * 0.04, 0.3), ease: EASE }}
              >
                <GlassCard
                  elevation={2}
                  shadow={o.isMember ? "blue" : undefined}
                  orbs="aurora"
                  className="h-full p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    {/* 3D solid-surface-blue icon tile */}
                    <div className="solid-surface-blue flex h-12 w-12 items-center justify-center rounded-2xl">
                      <Building2 className="h-5 w-5 text-accent-blue" />
                    </div>
                    {o.isMember && (
                      <Pill tone="blue">
                        <Check className="h-3 w-3" /> Active
                      </Pill>
                    )}
                  </div>
                  <div className="mt-4 space-y-1">
                    <h3 className="text-base font-semibold tracking-tight">{o.name}</h3>
                    <p className="text-[11px] tabular-nums text-muted-foreground">{o.slug}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Pill tone={PLAN_TONE[o.plan] || "default"}>{o.plan}</Pill>
                    <span className="text-muted-foreground/40">·</span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Globe className="h-3 w-3" /> {o.region || "—"}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4">
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Members
                      </p>
                      <p className="text-sm font-semibold tabular-nums">{o.members}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Seats
                      </p>
                      <p className="text-sm font-semibold tabular-nums">{o.seats}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Projects
                      </p>
                      <p className="text-sm font-semibold tabular-nums">{o.projects}</p>
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </TabPanel>
  );
}

/* ============================================================
   3. Roles & Permissions — fetch /api/identity/roles + /api/identity/permissions
   The centerpiece of Phase 2.
   ============================================================ */
function RolesTab({ me }: { me: MeResponse | null }) {
  const [roles, setRoles] = useState<RoleRow[] | null>(null);
  const [catalog, setCatalog] = useState<PermissionDef[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const fetchRoles = useCallback(async () => {
    setLoadError(null);
    try {
      const [rolesRes, permRes] = await Promise.all([
        fetch("/api/identity/roles", { cache: "no-store" }),
        fetch("/api/identity/permissions", { cache: "no-store" }),
      ]);
      if (!rolesRes.ok) throw new Error(`HTTP ${rolesRes.status}`);
      const rolesData = await rolesRes.json();
      const permData = permRes.ok ? await permRes.json() : { permissions: [] };
      setRoles(Array.isArray(rolesData.roles) ? (rolesData.roles as RoleRow[]) : []);
      setCatalog(Array.isArray(permData.permissions) ? (permData.permissions as PermissionDef[]) : []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load roles");
      setRoles([]);
      setCatalog([]);
    }
  }, []);

  useEffect(() => {
    void fetchRoles();
  }, [fetchRoles]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const categoryCounts = useMemo(() => {
    const out: Record<Category, number> = {
      security: 0, org: 0, billing: 0, agents: 0, reports: 0, platform: 0,
    };
    for (const p of catalog ?? []) {
      out[p.category] = (out[p.category] || 0) + 1;
    }
    return out;
  }, [catalog]);

  const totalPerms = catalog?.length ?? 0;
  const currentUserRoleSlug = me?.membership?.roleSlug;

  /** Elevation scales with authority. */
  const roleElevation = (weight: number): 1 | 2 | 3 =>
    weight >= 90 ? 3 : weight >= 50 ? 2 : 1;
  /** Wider cards for higher-weight roles — subtle pyramid feel. */
  const roleWidth = (weight: number) =>
    weight >= 90
      ? "w-full"
      : weight >= 50
      ? "w-full max-w-5xl mx-auto"
      : "w-full max-w-4xl mx-auto";

  return (
    <TabPanel>
      <div className="space-y-8">
        {/* ---------- Role hierarchy ---------- */}
        <div className="space-y-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold tracking-tight">Role hierarchy</h3>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {roles ? roles.length : "—"} system roles · authority top → bottom · click to expand
            </p>
          </div>

          {roles === null && !loadError && <LoadingState label="Loading roles…" />}
          {loadError && roles !== null && (
            <ErrorState message={`Failed to load roles: ${loadError}`} onRetry={fetchRoles} />
          )}
          {roles !== null && roles.length === 0 && (
            <EmptyState
              icon={Inbox}
              title="No roles found"
              description="System roles are seeded on first boot. Run the seed script to provision them."
            />
          )}

          {roles !== null && roles.length > 0 && (
            <div className="space-y-3">
              {roles.map((r, i) => {
                const isExpanded = expanded.has(r.id);
                const color = r.color || "#8e8e93";
                const isCurrentUser = r.slug === currentUserRoleSlug;
                const grouped = groupByCategory(r.permissions);
                const dangerousCount = r.permissions.filter((p) => p.isDangerous).length;

                return (
                  <motion.div
                    key={r.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.42, delay: Math.min(i * 0.05, 0.3), ease: EASE }}
                    className={roleWidth(r.weight)}
                  >
                    <GlassCard
                      elevation={roleElevation(r.weight)}
                      hover={false}
                      orbs={
                        r.weight >= 90
                          ? "sunset"
                          : r.weight >= 60
                            ? "aurora"
                            : r.weight >= 40
                              ? "cool"
                              : "mint"
                      }
                      className="overflow-hidden p-0"
                    >
                      <button
                        type="button"
                        onClick={() => toggleExpand(r.id)}
                        className="flex w-full items-center gap-4 p-5 text-left transition-colors hover:bg-white/[0.02]"
                        aria-expanded={isExpanded}
                        aria-controls={`role-${r.id}-perms`}
                      >
                        {/* 3D solid-surface icon tile tinted with the role's color */}
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                          style={{
                            background: `linear-gradient(135deg, ${hexToRgba(color, 0.22)}, ${hexToRgba(color, 0.08)})`,
                            border: `0.5px solid ${hexToRgba(color, 0.3)}`,
                            boxShadow: `inset 0 1px 0 0 rgba(255,255,255,0.15), inset 0 -1px 0 0 rgba(0,0,0,0.15), 0 2px 8px 0 ${hexToRgba(color, 0.18)}`,
                          }}
                        >
                          <RoleIcon slug={r.slug} className="h-5 w-5" style={{ color }} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold tracking-tight">{r.name}</h3>
                            {r.isDefault && <Pill tone="default">default</Pill>}
                            {isCurrentUser && (
                              <Pill tone="blue">
                                <Check className="h-3 w-3" /> you
                              </Pill>
                            )}
                            {r.slug === "super-admin" && (
                              <Pill tone="red">
                                <Crown className="h-3 w-3" /> platform
                              </Pill>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-sm text-muted-foreground">
                            {r.description || "—"}
                          </p>
                          {/* Authority bar — width proportional to weight */}
                          <div className="mt-2.5 hidden h-0.5 w-40 overflow-hidden rounded-full bg-white/[0.06] sm:block">
                            <motion.div
                              className="h-full rounded-full"
                              style={{ backgroundColor: color }}
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(100, r.weight)}%` }}
                              transition={{ duration: 0.9, delay: 0.2 + i * 0.04, ease: EASE }}
                            />
                          </div>
                        </div>

                        <div className="hidden shrink-0 items-center gap-4 sm:flex">
                          <div className="text-right">
                            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                              Weight
                            </p>
                            <p className="text-sm font-semibold tabular-nums" style={{ color }}>
                              {r.weight}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                              Perms
                            </p>
                            <p className="text-sm font-semibold tabular-nums">
                              {r.permissions.length}
                            </p>
                          </div>
                          {dangerousCount > 0 && (
                            <div className="text-right">
                              <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                                Danger
                              </p>
                              <p className="text-sm font-semibold tabular-nums text-accent-red">
                                {dangerousCount}
                              </p>
                            </div>
                          )}
                        </div>

                        <motion.div
                          animate={{ rotate: isExpanded ? 180 : 0 }}
                          transition={{ duration: 0.3, ease: EASE }}
                          className="shrink-0"
                        >
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        </motion.div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            id={`role-${r.id}-perms`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.4, ease: EASE }}
                            className="overflow-hidden border-t border-white/[0.06]"
                          >
                            <div className="space-y-4 p-5">
                              {CATEGORIES_ORDER.map((cat) => {
                                const perms = grouped[cat] || [];
                                if (perms.length === 0) return null;
                                const meta = CATEGORY_META[cat];
                                return (
                                  <div key={cat} className="space-y-2">
                                    <div className="flex items-center gap-2">
                                      <meta.icon
                                        className={cn("h-3.5 w-3.5", ACCENT_TEXT[meta.tone])}
                                      />
                                      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                                        {meta.label}
                                      </span>
                                      <Pill tone="default" className="!py-0.5">
                                        {perms.length}
                                      </Pill>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {perms.map((p) => (
                                        <span
                                          key={p.action}
                                          className={cn(
                                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",
                                            p.isDangerous
                                              ? "bg-red-500/[0.06] text-red-300 ring-red-500/20 shadow-red"
                                              : "bg-white/[0.04] text-foreground/80 ring-white/[0.08]"
                                          )}
                                        >
                                          {p.isDangerous && (
                                            <AlertTriangle className="h-3 w-3 text-accent-red" />
                                          )}
                                          <span className="font-mono">{p.action}</span>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </GlassCard>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* ---------- Permission catalog summary ---------- */}
        <div className="space-y-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold tracking-tight">Permission catalog</h3>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {totalPerms} actions across{" "}
              {Object.values(categoryCounts).filter((c) => c > 0).length} categories
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES_ORDER.map((cat, i) => {
              const meta = CATEGORY_META[cat];
              const count = categoryCounts[cat] || 0;
              return (
                <motion.div
                  key={cat}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: Math.min(i * 0.05, 0.3), ease: EASE }}
                >
                  <GlassCard elevation={1} orbs="cool" className="h-full p-5">
                    <div className="flex items-start justify-between">
                      <div className="space-y-2">
                        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                          {meta.label}
                        </p>
                        <p className="text-2xl font-semibold tabular-nums">{count}</p>
                      </div>
                      <div
                        className={cn(
                          "rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.06]",
                          ACCENT_TEXT[meta.tone]
                        )}
                      >
                        <meta.icon className="h-[18px] w-[18px]" />
                      </div>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                      {meta.blurb}
                    </p>
                  </GlassCard>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </TabPanel>
  );
}

/* ============================================================
   4. Team — fetch /api/enterprise/team (real memberships)
   ============================================================ */
function TeamTab({ me }: { me: MeResponse | null }) {
  const [members, setMembers] = useState<MembershipRow[] | null>(null);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [roleSlug, setRoleSlug] = useState("developer");

  const fetchTeam = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch("/api/enterprise/team", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setMembers(Array.isArray(data.team) ? (data.team as MembershipRow[]) : []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load team");
      setMembers([]);
    }
  }, []);

  useEffect(() => {
    void fetchTeam();
    fetch("/api/identity/roles", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { roles: [] }))
      .then((d) => setRoles(Array.isArray(d.roles) ? (d.roles as RoleRow[]) : []))
      .catch(() => setRoles([]));
  }, [fetchTeam]);

  const isAuthed = !!me?.authenticated;
  const activeOrgId = me?.organization?.id || null;
  const canInvite = isAuthed && !!activeOrgId;

  const sendInvite = async () => {
    if (!email.includes("@") || email.length < 5) {
      toast.error("Enter a valid email address");
      return;
    }
    if (!activeOrgId) {
      toast.error("No active organization");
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
          organizationId: activeOrgId,
          roleSlug,
          invitedBy: me?.user?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.membership) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      toast.success("Invitation sent", {
        description: `${email} added as ${roleSlug}. They appear in the team list with status "invited".`,
      });
      setEmail("");
      setName("");
      setRoleSlug("developer");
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
        <GlassCard hover={false} elevation={2} className="p-0">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold tracking-tight">Team members</h3>
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {members ? members.length : "—"} on the roster
              </p>
            </div>
            {canInvite ? (
              <GlassButton
                variant="primary"
                onClick={() => setInviteOpen(true)}
                className="px-3.5 py-2 text-[13px]"
              >
                <UserPlus className="h-3.5 w-3.5" /> Invite member
              </GlassButton>
            ) : (
              <TooltipProvider delayDuration={150}>
                <UiTooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={0}
                      aria-label={
                        isAuthed
                          ? "Invite member requires an active organization"
                          : "Invite member requires sign-in"
                      }
                    >
                      <GlassButton variant="default" disabled className="opacity-60">
                        <UserPlus className="h-3.5 w-3.5" /> Invite member
                      </GlassButton>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[240px] text-xs">
                    {isAuthed
                      ? "No active organization — switch to an org you belong to"
                      : "Sign in to invite members"}
                  </TooltipContent>
                </UiTooltip>
              </TooltipProvider>
            )}
          </div>

          <Dialog
            open={inviteOpen}
            onOpenChange={(o) => {
              setInviteOpen(o);
              if (!o) {
                setEmail("");
                setName("");
                setRoleSlug("developer");
              }
            }}
          >
            <DialogContent className="glass-strong rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                  <span className="rounded-lg bg-white/[0.06] p-1.5 ring-1 ring-white/[0.08]">
                    <UserPlus className="h-4 w-4 text-accent-blue" />
                  </span>
                  Invite team member
                </DialogTitle>
                <DialogDescription className="text-sm leading-relaxed">
                  Creates a membership record with status &quot;invited&quot; in your active
                  organization and the role you pick. The invite is recorded in the audit log.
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
                  <Select value={roleSlug} onValueChange={setRoleSlug}>
                    <SelectTrigger id="invite-role" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.length === 0 && (
                        <SelectItem value="developer" disabled>
                          Loading roles…
                        </SelectItem>
                      )}
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={r.slug}>
                          {r.name} — {r.permissions.length} permissions
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <GlassButton
                  variant="ghost"
                  onClick={() => setInviteOpen(false)}
                  disabled={inviting}
                  className="px-3.5 py-2 text-[13px]"
                >
                  Cancel
                </GlassButton>
                <GlassButton
                  variant="primary"
                  onClick={sendInvite}
                  disabled={inviting}
                  className="px-3.5 py-2 text-[13px]"
                >
                  {inviting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  {inviting ? "Inviting…" : "Send invite"}
                </GlassButton>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {members === null && !loadError && <LoadingState label="Loading team…" />}
          {loadError && members !== null && (
            <ErrorState message={`Failed to load team: ${loadError}`} onRetry={fetchTeam} />
          )}
          {members !== null && !loadError && members.length === 0 && (
            <EmptyState
              icon={Inbox}
              title="No team members yet"
              description="Invite your first teammate. They'll appear here with the role you choose."
              action={
                canInvite ? (
                  <GlassButton
                    variant="primary"
                    onClick={() => setInviteOpen(true)}
                    className="px-3.5 py-2 text-[13px]"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Invite member
                  </GlassButton>
                ) : undefined
              }
            />
          )}
          {members !== null && members.length > 0 && (
            <div className="overflow-x-auto scrollbar-thin">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/[0.06] hover:bg-transparent">
                    <TableHead className="pl-5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Member
                    </TableHead>
                    <TableHead className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Role
                    </TableHead>
                    <TableHead className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Status
                    </TableHead>
                    <TableHead className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Joined
                    </TableHead>
                    <TableHead className="pr-5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                      Last active
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m) => (
                    <TableRow key={m.id} className="border-white/[0.06]">
                      <TableCell className="pl-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {/* 3D solid-surface avatar with initials */}
                          <div className="solid-surface flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold">
                            {m.user.avatarUrl ? (
                              <img
                                src={m.user.avatarUrl}
                                alt={m.user.name || m.user.email}
                                className="h-full w-full rounded-full object-cover"
                              />
                            ) : (
                              <span>{initials(m.user.name || m.user.email)}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-sm font-medium tracking-tight">
                              <span className="truncate">
                                {m.user.name || m.user.email.split("@")[0]}
                              </span>
                              {m.role.slug === "org-owner" && (
                                <Crown className="h-3 w-3 shrink-0 text-accent-orange" />
                              )}
                              {m.role.slug === "super-admin" && (
                                <Shield className="h-3 w-3 shrink-0 text-accent-red" />
                              )}
                              {m.user.mfa && (
                                <Fingerprint className="h-3 w-3 shrink-0 text-accent-mint" />
                              )}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {m.user.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <RolePill name={m.role.name} color={m.role.color} slug={m.role.slug} />
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span
                            className={cn(
                              "inline-block h-1.5 w-1.5 rounded-full",
                              m.status === "active" && "bg-emerald-400",
                              m.status === "invited" && "bg-orange-400",
                              m.status === "suspended" && "bg-red-400",
                              !["active", "invited", "suspended"].includes(m.status) &&
                                "bg-white/30"
                            )}
                          />
                          <span className="text-muted-foreground">{m.status}</span>
                        </span>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums text-muted-foreground">
                        {fmtDate(m.joinedAt)}
                      </TableCell>
                      <TableCell className="pr-5 text-xs tabular-nums text-muted-foreground">
                        {fmtRelative(m.user.lastActive)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </GlassCard>
      </div>
    </TabPanel>
  );
}

/* ============================================================
   5. Audit — fetch /api/enterprise/audit (real searchable logs)
   ============================================================ */
function AuditTab() {
  const [logs, setLogs] = useState<AuditLogRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [resultFilter, setResultFilter] = useState<"all" | "success" | "denied" | "error">(
    "all"
  );
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchLogs = useCallback(async (q: string) => {
    setLoadError(null);
    try {
      const url = q ? `/api/enterprise/audit?q=${encodeURIComponent(q)}` : "/api/enterprise/audit";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setLogs(Array.isArray(data.logs) ? (data.logs as AuditLogRow[]) : []);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load audit logs");
      setLogs([]);
    }
  }, []);

  useEffect(() => {
    void fetchLogs("");
  }, [fetchLogs]);

  const onSearchChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void fetchLogs(value.trim());
    }, 300);
  };

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    []
  );

  const filtered = useMemo(() => {
    if (!logs) return [];
    if (resultFilter === "all") return logs;
    return logs.filter((l) => l.result === resultFilter);
  }, [logs, resultFilter]);

  const exportCsv = () => {
    // Real CSV download — the server generates the file from real DB rows.
    window.open("/api/enterprise/audit?format=csv", "_blank");
    toast.success("Export started", {
      description: "Your browser is downloading the audit log CSV.",
    });
  };

  return (
    <TabPanel>
      <GlassCard hover={false} elevation={2} className="p-0">
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold tracking-tight">Audit log</h3>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {filtered.length}
              {logs ? ` / ${logs.length}` : ""} events
            </p>
          </div>
          <div className="relative ml-auto w-full sm:w-auto sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search actor, action, resource…"
              className="h-9 pl-8 text-sm"
              aria-label="Search audit logs"
            />
          </div>
          <Select
            value={resultFilter}
            onValueChange={(v) => setResultFilter(v as typeof resultFilter)}
          >
            <SelectTrigger size="sm" className="h-9 w-28 text-xs" aria-label="Filter by result">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">all</SelectItem>
              <SelectItem value="success">success</SelectItem>
              <SelectItem value="denied">denied</SelectItem>
              <SelectItem value="error">error</SelectItem>
            </SelectContent>
          </Select>
          <GlassButton variant="default" onClick={exportCsv} className="h-9 px-3 text-xs">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </GlassButton>
        </div>

        <div className="max-h-[520px] overflow-y-auto scrollbar-thin">
          {logs === null && !loadError && <LoadingState label="Loading audit logs…" />}
          {loadError && logs !== null && (
            <ErrorState
              message={`Failed to load audit logs: ${loadError}`}
              onRetry={() => fetchLogs(query.trim())}
            />
          )}
          {logs !== null && !loadError && filtered.length === 0 && (
            <EmptyState
              icon={Inbox}
              title="No audit events yet"
              description="Security actions — tenant creation, member invites, blocked requests, agent actions — will be recorded here as they happen."
            />
          )}
          {logs !== null && filtered.length > 0 && (
            <ul className="divide-y divide-white/[0.05]">
              {filtered.map((l) => {
                const actorStr = l.actorLabel || "system";
                const isAgent = l.actorType === "agent" || /agent|aegis|forge|sonar|veritas|sentinel/i.test(actorStr);
                const isSystem = l.actorType === "system" || actorStr === "system" || actorStr === "unknown";
                const tone = RESULT_TONE[l.result] || "default";
                return (
                  <li
                    key={l.id}
                    className="flex flex-col gap-2 px-5 py-3 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center"
                  >
                    <span className="w-44 shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {fmtTime(l.timestamp)}
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className={cn(
                          "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ring-1",
                          isAgent
                            ? "bg-purple-500/[0.08] text-purple-300 ring-purple-500/20"
                            : isSystem
                            ? "bg-white/[0.04] text-muted-foreground ring-white/10"
                            : "bg-white/[0.06] text-foreground ring-white/10"
                        )}
                      >
                        {actorStr}
                      </span>
                      <span className="truncate text-sm">
                        <span className="font-medium text-foreground">{l.action}</span>
                        <span className="text-muted-foreground"> → </span>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {l.resource || "—"}
                        </span>
                      </span>
                    </div>
                    <span className="w-28 shrink-0 text-[11px] tabular-nums text-muted-foreground sm:text-right">
                      {l.ip || "—"}
                    </span>
                    <span className="w-20 shrink-0">
                      <Pill tone={tone}>{l.result}</Pill>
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
