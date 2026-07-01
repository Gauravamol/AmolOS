"use client";

import { useSentinel } from "@/lib/sentinelos/store";
import type { ModuleId } from "@/lib/sentinelos/types";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, Code2, ScanSearch, Globe2, Bug, KeyRound, Bot, Building2,
  Search, Bell, ShieldCheck, Menu, X, Terminal, ChevronRight, Activity, Zap,
} from "lucide-react";
import { useEffect, useState } from "react";

const NAV: { id: ModuleId; label: string; icon: any; kicker: string; accent: string }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, kicker: "SEC//DASH", accent: "accent-cyan" },
  { id: "sdk", label: "Security SDK", icon: Code2, kicker: "SDK//CORE", accent: "accent-cyan" },
  { id: "reviewer", label: "AI Security Review", icon: ScanSearch, kicker: "AI//SCAN", accent: "accent-magenta" },
  { id: "threats", label: "Threat Intelligence", icon: Globe2, kicker: "THREAT//INTEL", accent: "accent-red" },
  { id: "pentest", label: "AI Pen Testing", icon: Bug, kicker: "PENTEST//AUTO", accent: "accent-amber" },
  { id: "secrets", label: "Secret Detection", icon: KeyRound, kicker: "SECRETS//SCAN", accent: "accent-violet" },
  { id: "agents", label: "AI Security Agents", icon: Bot, kicker: "AGENTS//AUTO", accent: "accent-magenta" },
  { id: "enterprise", label: "Enterprise", icon: Building2, kicker: "ORG//CTRL", accent: "accent-emerald" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { activeModule, setModule, sidebarOpen, setSidebarOpen, securityScore, activeThreats } = useSentinel();

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Top ticker bar */}
      <ThreatTicker />

      <div className="flex flex-1 min-h-0">
        {/* Sidebar — desktop */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-white/5 glass-strong">
          <SidebarContent active={activeModule} onSelect={setModule} />
        </aside>

        {/* Sidebar — mobile drawer */}
        <AnimatePresence>
          {sidebarOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
                onClick={() => setSidebarOpen(false)}
              />
              <motion.aside
                initial={{ x: -320 }} animate={{ x: 0 }} exit={{ x: -320 }}
                transition={{ type: "spring", damping: 28, stiffness: 260 }}
                className="fixed left-0 top-0 z-50 h-full w-72 glass-strong border-r border-white/10 lg:hidden"
              >
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground hover:bg-white/5"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
                <SidebarContent active={activeModule} onSelect={(m) => { setModule(m); setSidebarOpen(false); }} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
          <Footer />
        </div>
      </div>
    </div>
  );
}

function SidebarContent({ active, onSelect }: { active: ModuleId; onSelect: (m: ModuleId) => void }) {
  const { securityScore } = useSentinel();
  return (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/5">
        <LogoMark />
        <div className="leading-tight">
          <p className="font-mono text-sm font-bold tracking-tight">Sentinel<span className="accent-cyan">OS</span></p>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">AppSec OS</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-4 space-y-1">
        <p className="px-3 pb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Modules</p>
        {NAV.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={cn(
                "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-all",
                isActive ? "bg-white/5 text-foreground" : "text-muted-foreground hover:bg-white/[0.03] hover:text-foreground"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute left-0 top-1/2 h-6 w-0.5 -translate-y-1/2 rounded-full bg-cyan-400"
                  style={{ boxShadow: "0 0 10px rgba(34,227,255,0.8)" }}
                />
              )}
              <item.icon className={cn("h-4 w-4 shrink-0 transition-colors", isActive ? item.accent : "group-hover:" + item.accent)} />
              <span className="flex-1 truncate">{item.label}</span>
              <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground/60">{item.kicker}</span>
            </button>
          );
        })}
      </nav>

      {/* Score panel */}
      <div className="border-t border-white/5 p-4">
        <div className="glass rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Posture</span>
            <span className={cn("font-mono text-xs font-bold", securityScore >= 85 ? "accent-emerald" : "accent-amber")}>
              {securityScore >= 85 ? "A+" : securityScore >= 70 ? "B" : "C"}
            </span>
          </div>
          <div className="mt-2 flex items-end gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums">{securityScore}</span>
            <span className="mb-1 text-xs text-muted-foreground">/ 100</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full"
              style={{
                width: `${securityScore}%`,
                background: "linear-gradient(90deg, #22e3ff, #00ffa3)",
                boxShadow: "0 0 8px rgba(0,255,163,0.5)",
              }}
            />
          </div>
          <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <ShieldCheck className="h-3 w-3 accent-emerald" /> 12 agents protecting
          </p>
        </div>
      </div>
    </div>
  );
}

function TopBar() {
  const { setSidebarOpen, setPaletteOpen, activeThreats } = useSentinel();
  const [now, setNow] = useState("");
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString("en-US", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/5 glass-strong px-4 sm:px-6">
      <button
        onClick={() => setSidebarOpen(true)}
        className="rounded-md p-1.5 text-muted-foreground hover:bg-white/5 lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <button
        onClick={() => setPaletteOpen(true)}
        className="group flex h-9 max-w-md flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-sm text-muted-foreground transition-colors hover:border-cyan-500/40 hover:text-foreground"
      >
        <Search className="h-4 w-4" />
        <span className="hidden sm:inline">Search threats, vulns, agents…</span>
        <span className="sm:hidden">Search…</span>
        <kbd className="ml-auto hidden rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] sm:inline">⌘K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="hidden items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/5 px-2.5 py-1 sm:flex">
          <Activity className="h-3.5 w-3.5 accent-red" />
          <span className="font-mono text-xs"><span className="accent-red font-bold">{activeThreats}</span> active</span>
        </div>
        <div className="hidden items-center gap-1.5 font-mono text-xs text-muted-foreground md:flex">
          <Zap className="h-3.5 w-3.5 accent-amber" />
          <span className="tabular-nums">{now}</span> UTC
        </div>
        <button className="relative rounded-md p-1.5 text-muted-foreground hover:bg-white/5 hover:text-foreground" aria-label="Notifications">
          <Bell className="h-4.5 w-4.5" />
          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-red-500 ring-2 ring-background" />
        </button>
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-fuchsia-500 font-mono text-[10px] font-bold text-black">
            DS
          </div>
          <div className="hidden leading-tight sm:block">
            <p className="text-xs font-medium">Dana Scully</p>
            <p className="font-mono text-[10px] text-muted-foreground">Owner · acme.io</p>
          </div>
        </div>
      </div>
    </header>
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
        const events = (data.items || []).slice(0, 12);
        const labels: Record<string, string> = {
          sqli: "SQLi", xss: "XSS", bruteforce: "BRUTE-FORCE", ddos: "DDoS",
          "path-traversal": "PATH-TRAVERSAL", bot: "BOT", csrf: "CSRF", rce: "RCE",
          scanning: "SCANNING", "rate-limit": "RATE-LIMIT",
        };
        const lines = events.map((e: any) =>
          `${e.blocked ? "BLOCKED" : "ALLOWED"} ${labels[e.type] || e.type} from ${e.sourceIp} → ${e.target}`
        );
        setItems(lines);
      } catch {
        // leave previous items
      }
    };
    load();
    const id = setInterval(load, 8000);
    return () => { active = false; clearInterval(id); };
  }, []);

  return (
    <div className="relative z-20 flex h-7 items-center gap-3 overflow-hidden border-b border-white/5 bg-black/40 px-4 backdrop-blur">
      <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider accent-emerald">
        <span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-current" /> LIVE
      </span>
      <div className="relative flex-1 overflow-hidden">
        {items.length === 0 ? (
          <span className="font-mono text-[11px] text-muted-foreground">
            <Terminal className="mr-1.5 inline h-3 w-3 accent-cyan" />
            No attacks detected — perimeter quiet
          </span>
        ) : (
          <div className="marquee font-mono text-[11px] text-muted-foreground">
            {[...items, ...items].map((it, i) => (
              <span key={i} className="flex items-center gap-2">
                <Terminal className="h-3 w-3 accent-cyan" />
                {it}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-auto border-t border-white/5 glass-strong">
      <div className="flex flex-col items-center justify-between gap-3 px-4 py-4 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <LogoMark small />
          <span className="font-mono">SentinelOS</span>
          <span className="text-muted-foreground/50">·</span>
          <span>The Operating System for Application Security</span>
        </div>
        <div className="flex items-center gap-4 font-mono text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" /> All systems operational</span>
          <span className="hidden sm:inline">v2.4.0</span>
          <span className="hidden sm:inline">SOC2 · ISO27001</span>
        </div>
      </div>
    </footer>
  );
}

export function LogoMark({ small = false }: { small?: boolean }) {
  const sz = small ? "h-5 w-5" : "h-8 w-8";
  return (
    <div className={cn("relative flex items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 via-cyan-500 to-fuchsia-500", sz)}
      style={{ boxShadow: "0 0 14px rgba(34,227,255,0.45)" }}>
      <ShieldCheck className="h-1/2 w-1/2 text-black/80" strokeWidth={2.5} />
    </div>
  );
}
