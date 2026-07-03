"use client";

import { useSentinel } from "@/lib/sentinelos/store";
import type { ModuleId } from "@/lib/sentinelos/types";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, Code2, ScanSearch, Globe2, Bug, KeyRound, Bot, Building2,
  Search, Bell, Menu, X, ChevronRight, Activity, Shield, Command, LogIn, LogOut,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const NAV: { id: ModuleId; label: string; icon: any; short: string }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, short: "Home" },
  { id: "sdk", label: "Security SDK", icon: Code2, short: "SDK" },
  { id: "reviewer", label: "AI Review", icon: ScanSearch, short: "Review" },
  { id: "threats", label: "Threat Intel", icon: Globe2, short: "Threats" },
  { id: "pentest", label: "Pen Testing", icon: Bug, short: "Pentest" },
  { id: "secrets", label: "Secrets", icon: KeyRound, short: "Secrets" },
  { id: "agents", label: "AI Agents", icon: Bot, short: "Agents" },
  { id: "enterprise", label: "Enterprise", icon: Building2, short: "Org" },
  { id: "soc", label: "SOC", icon: Activity, short: "SOC" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeModule, setModule, sidebarOpen, setSidebarOpen } = useSentinel();

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Floating top bar */}
      <TopBar />

      <div className="flex flex-1 min-h-0 pt-20">
        {/* Sidebar — desktop (floating glass) */}
        <aside className="hidden lg:block w-60 shrink-0 pl-4 pr-2">
          <div className="sticky top-24">
            <SidebarContent active={activeModule} onSelect={setModule} />
          </div>
        </aside>

        {/* Sidebar — mobile drawer */}
        <AnimatePresence>
          {sidebarOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-black/50 backdrop-blur-md lg:hidden"
                onClick={() => setSidebarOpen(false)}
              />
              <motion.aside
                initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }}
                transition={{ type: "spring", damping: 30, stiffness: 300 }}
                className="fixed left-3 top-20 bottom-3 z-50 w-64 lg:hidden"
              >
                <SidebarContent active={activeModule} onSelect={(m) => { setModule(m); setSidebarOpen(false); }} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col px-3 sm:px-5 lg:px-6 pb-24">
          <main className="flex-1 py-2">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
          <Footer />
        </div>
      </div>

      {/* Floating Dock — bottom navigation for quick access */}
      <Dock active={activeModule} onSelect={setModule} />
    </div>
  );
}

function SidebarContent({ active, onSelect }: { active: ModuleId; onSelect: (m: ModuleId) => void }) {
  const { securityScore } = useSentinel();
  return (
    <div className="glass-strong rounded-2xl p-3 space-y-1">
      {/* Nav */}
      <p className="px-3 pb-2 pt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        Modules
      </p>
      {NAV.map((item) => {
        const isActive = active === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onSelect(item.id)}
            className={cn(
              "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition-all duration-300 spring-sm",
              isActive
                ? "glass-active text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]"
            )}
          >
            <item.icon className={cn("h-[17px] w-[17px] shrink-0 transition-colors", isActive ? "text-accent-blue" : "")} />
            <span className="flex-1 truncate font-medium">{item.label}</span>
            {isActive && (
              <motion.div
                layoutId="sidebar-active-dot"
                className="h-1 w-1 rounded-full bg-accent-blue"
              />
            )}
          </button>
        );
      })}

      {/* Score panel */}
      <div className="glass rounded-xl p-3.5 mt-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Posture
          </span>
          <span
            className="text-xs font-semibold"
            style={{ color: securityScore >= 85 ? "#30d158" : securityScore >= 70 ? "#ff9f0a" : "#ff453a" }}
          >
            {securityScore >= 85 ? "Excellent" : securityScore >= 70 ? "Good" : "At Risk"}
          </span>
        </div>
        <div className="mt-2.5 flex items-end gap-1.5">
          <span className="text-2xl font-semibold tabular-nums tracking-tight">{securityScore || "—"}</span>
          <span className="mb-1 text-xs text-muted-foreground">/ 100</span>
        </div>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <motion.div
            className="h-full rounded-full"
            style={{
              width: `${securityScore}%`,
              background: securityScore >= 85
                ? "linear-gradient(90deg, #30d158, #30d158aa)"
                : securityScore >= 70
                ? "linear-gradient(90deg, #ff9f0a, #ff9f0aaa)"
                : "linear-gradient(90deg, #ff453a, #ff453aaa)",
            }}
            initial={{ width: 0 }}
            animate={{ width: `${securityScore}%` }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Shield className="h-3 w-3 text-accent-mint" />
          <span>5 agents protecting</span>
        </div>
      </div>
    </div>
  );
}

function TopBar() {
  const { setSidebarOpen, setPaletteOpen, activeThreats } = useSentinel();
  const [now, setNow] = useState("");
  const [identity, setIdentity] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const tick = () =>
      setNow(new Date().toLocaleTimeString("en-US", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Resolve identity on mount + poll (so login/logout reflects immediately)
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const r = await fetch("/api/identity/me");
        const d = await r.json();
        if (active) { setIdentity(d); setLoading(false); }
      } catch { if (active) setLoading(false); }
    };
    load();
    const id = setInterval(load, 30000);
    return () => { active = false; clearInterval(id); };
  }, []);

  return (
    <header className="fixed top-3 left-3 right-3 z-40">
      <div className="glass-strong flex h-12 items-center gap-3 rounded-2xl px-4 sm:px-5">
        {/* Mobile menu */}
        <button
          onClick={() => setSidebarOpen(true)}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/[0.05] hover:text-foreground lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>

        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <div className="hidden sm:block">
            <p className="text-[13px] font-semibold tracking-tight leading-none">
              Amol<span className="text-accent-blue">OS</span>
            </p>
            <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground mt-0.5">
              AppSec OS
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="glass-divider w-px h-6 hidden sm:block" />

        {/* Search */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="group flex h-8 flex-1 max-w-sm items-center gap-2 rounded-lg bg-white/[0.03] px-3 text-[13px] text-muted-foreground ring-1 ring-white/[0.06] transition-all hover:bg-white/[0.05] hover:text-foreground"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Search…</span>
          <kbd className="ml-auto hidden items-center gap-0.5 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] sm:flex">
            <Command className="h-2.5 w-2.5" />K
          </kbd>
        </button>

        {/* Right cluster */}
        <div className="ml-auto flex items-center gap-2">
          {/* Active threats — subtle */}
          <div className="hidden items-center gap-1.5 rounded-lg bg-white/[0.03] px-2.5 py-1 ring-1 ring-white/[0.06] sm:flex">
            <Activity className="h-3.5 w-3.5 text-accent-orange" />
            <span className="text-[12px] tabular-nums">
              <span className="font-semibold">{activeThreats}</span>{" "}
              <span className="text-muted-foreground">active</span>
            </span>
          </div>

          {/* Clock */}
          <div className="hidden items-center gap-1.5 text-[12px] tabular-nums text-muted-foreground md:flex">
            {now}
          </div>

          {/* Notifications */}
          <button
            className="relative rounded-lg p-1.5 text-muted-foreground hover:bg-white/[0.05] hover:text-foreground transition-colors"
            aria-label="Notifications"
          >
            <Bell className="h-[17px] w-[17px]" />
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent-orange ring-2 ring-[#0d0d10]" />
          </button>

          {/* User / Auth */}
          <UserMenu identity={identity} loading={loading} onAuthChange={() => { setLoading(true); }} />
        </div>
      </div>

      {/* Threat ticker — subtle, below the top bar */}
      <ThreatTicker />
    </header>
  );
}

/** Identity-aware user menu: shows Sign In when public, user avatar + Sign Out when authed. */
function UserMenu({ identity, loading, onAuthChange }: { identity: any; loading: boolean; onAuthChange: () => void }) {
  const [signingIn, setSigningIn] = useState(false);
  const authed = identity?.authenticated;
  const user = identity?.user;
  const initials = user?.name ? user.name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase() : user?.email?.slice(0, 2).toUpperCase() || "PO";

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      const r = await fetch("/api/auth/dev-login", { method: "POST" });
      if (r.ok) {
        onAuthChange();
        window.location.reload();
      } else {
        // Show the error — don't silently fail
        let msg = `Sign in failed (${r.status})`;
        try {
          const body = await r.json();
          if (body.error) msg = body.error;
          else if (body.detail) msg = body.detail;
        } catch { /* response wasn't JSON */ }
        toast.error("Sign in failed", { description: msg });
      }
    } catch (e) {
      toast.error("Sign in failed", { description: String(e) });
    }
    setSigningIn(false);
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    onAuthChange();
    window.location.reload();
  };

  if (loading) {
    return <div className="h-8 w-8 rounded-lg bg-white/[0.03] shimmer" />;
  }

  if (!authed) {
    return (
      <button
        onClick={handleSignIn}
        disabled={signingIn}
        className="glass-solid flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-[12px] font-medium text-foreground transition-all hover:bg-white/[0.34] disabled:opacity-50"
      >
        <LogIn className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{signingIn ? "Signing in…" : "Sign in"}</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-2 rounded-lg glass-solid px-2 py-1">
        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-white/90 to-white/60 text-[10px] font-bold text-black">
          {initials}
        </div>
        <div className="hidden leading-tight sm:block">
          <p className="text-[12px] font-medium">{user?.name || "User"}</p>
          <p className="text-[10px] text-muted-foreground">{user?.email}</p>
        </div>
      </div>
      <button
        onClick={handleSignOut}
        className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/[0.05] hover:text-foreground transition-colors"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}

function ThreatTicker() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/threats/live");
        const data = await res.json();
        if (!active) return;
        const events = (data.items || []).slice(0, 10);
        const labels: Record<string, string> = {
          sqli: "SQLi", xss: "XSS", bruteforce: "Brute Force", ddos: "DDoS",
          "path-traversal": "Path Traversal", bot: "Bot", csrf: "CSRF", rce: "RCE",
          scanning: "Scanning", "rate-limit": "Rate Limit",
        };
        const lines = events.map((e: any) =>
          `${e.blocked ? "Blocked" : "Allowed"} ${labels[e.type] || e.type} · ${e.sourceIp} → ${e.target}`
        );
        setItems(lines);
      } catch {
        /* leave previous */
      }
    };
    load();
    const id = setInterval(load, 8000);
    return () => { active = false; clearInterval(id); };
  }, []);

  return (
    <div className="mt-1.5 flex h-7 items-center gap-3 overflow-hidden rounded-xl glass px-4">
      <span className="flex shrink-0 items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-accent-mint">
        <span className="status-dot inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#30d158" }} />
        Live
      </span>
      <div className="relative flex-1 overflow-hidden">
        {items.length === 0 ? (
          <span className="text-[11px] text-muted-foreground">
            No attacks detected — perimeter quiet
          </span>
        ) : (
          <div className="marquee text-[11px] text-muted-foreground">
            {[...items, ...items].map((it, i) => (
              <span key={i} className="flex items-center gap-2">
                {it}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Floating Dock — bottom-centered glass dock for module switching (macOS-style) */
function Dock({ active, onSelect }: { active: ModuleId; onSelect: (m: ModuleId) => void }) {
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
      <div className="glass-strong flex items-end gap-1 rounded-2xl p-2">
        {NAV.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className="group relative flex flex-col items-center gap-1 rounded-xl px-2.5 py-2 transition-all duration-300 spring-sm hover:bg-white/[0.06]"
              aria-label={item.label}
            >
              <motion.div
                whileHover={{ scale: 1.15, y: -4 }}
                transition={{ type: "spring", damping: 12, stiffness: 400 }}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                  isActive ? "glass-active" : "text-muted-foreground group-hover:text-foreground"
                )}
              >
                <item.icon className={cn("h-[17px] w-[17px]", isActive && "text-accent-blue")} />
              </motion.div>
              {/* Tooltip */}
              <span className="pointer-events-none absolute -top-8 whitespace-nowrap rounded-lg glass-strong px-2 py-1 text-[10px] font-medium opacity-0 transition-opacity group-hover:opacity-100">
                {item.short}
              </span>
              {/* Active indicator */}
              {isActive && (
                <motion.div
                  layoutId="dock-active"
                  className="absolute -bottom-0.5 h-0.5 w-4 rounded-full bg-accent-blue"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-auto py-5">
      <div className="flex flex-col items-center justify-between gap-3 px-1 sm:flex-row">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <LogoMark small />
          <span className="font-medium">AmolOS</span>
          <span className="text-muted-foreground/40">·</span>
          <span>The Operating System for Application Security</span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="status-dot inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#30d158" }} />
            All systems operational
          </span>
          <span className="hidden sm:inline">v2.4.0</span>
        </div>
      </div>
    </footer>
  );
}

export function LogoMark({ small = false }: { small?: boolean }) {
  const sz = small ? "h-5 w-5" : "h-7 w-7";
  return (
    <div
      className={cn("relative flex items-center justify-center rounded-xl", sz)}
      style={{
        background: "linear-gradient(135deg, rgba(255,255,255,0.9), rgba(255,255,255,0.6))",
        boxShadow: "inset 0 0.5px 0 0 rgba(255,255,255,0.5), 0 2px 8px rgba(0,0,0,0.3)",
      }}
    >
      <Shield className="h-1/2 w-1/2 text-black/70" strokeWidth={2.5} />
    </div>
  );
}
