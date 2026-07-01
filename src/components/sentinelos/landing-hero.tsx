"use client";

import { motion } from "framer-motion";
import { useSentinel } from "@/lib/sentinelos/store";
import { LogoMark } from "./app-shell";
import {
  ArrowRight, Terminal, ShieldCheck, Sparkles, Code2, ScanSearch, Globe2,
  Bug, KeyRound, Bot, Building2, Lock, Zap, Globe, CheckCircle2, ChevronRight,
} from "lucide-react";
import { GlassCard, Pill } from "./shared";
import { useEffect, useState } from "react";

/** Real blocked-today count from the live API — not a fabricated marketing number. */
function LiveBlocked() {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const r = await fetch("/api/dashboard/metrics");
        const d = await r.json();
        if (active && typeof d.blockedToday === "number") setN(d.blockedToday);
      } catch { /* ignore */ }
    };
    load();
    const id = setInterval(load, 10000);
    return () => { active = false; clearInterval(id); };
  }, []);
  return <>{n === null ? "—" : n.toLocaleString()}</>;
}

const MODULES = [
  { id: "sdk", icon: Code2, title: "Security SDK", desc: "One SDK. CSP, HSTS, CSRF, XSS, SQLi, rate limiting & bot protection.", accent: "accent-cyan" },
  { id: "reviewer", icon: ScanSearch, title: "AI Security Review", desc: "Analyze repos for SQLi, XSS, SSRF, RCE & secret leaks. Auto-fix PRs.", accent: "accent-magenta" },
  { id: "threats", icon: Globe2, title: "Threat Intelligence", desc: "Live attack monitoring, global threat map, IP & attack analytics.", accent: "accent-red" },
  { id: "pentest", icon: Bug, title: "AI Penetration Testing", desc: "Auto-simulate XSS, SQLi, CSRF, path traversal, brute force & API abuse.", accent: "accent-amber" },
  { id: "secrets", icon: KeyRound, title: "Secret Detection", desc: "Catch API keys, tokens & cloud secrets across GitHub, GitLab, Bitbucket.", accent: "accent-violet" },
  { id: "agents", icon: Bot, title: "AI Security Agents", desc: "Threat Hunter, Patch Generator, Dependency Monitor, Compliance & IR.", accent: "accent-magenta" },
  { id: "enterprise", icon: Building2, title: "Enterprise Plane", desc: "Multi-tenancy, RBAC, SSO, audit logs, SOC dashboards & compliance.", accent: "accent-emerald" },
  { id: "overview", icon: ShieldCheck, title: "Security Dashboard", desc: "Security score, active threats, risk trends, compliance & dependency health.", accent: "accent-cyan" },
] as const;

export function LandingHero() {
  const { enterConsole } = useSentinel();

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Nav */}
      <header className="relative z-20 flex items-center justify-between px-4 py-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <div className="leading-tight">
            <p className="font-mono text-sm font-bold tracking-tight">Sentinel<span className="accent-cyan">OS</span></p>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">AppSec Operating System</p>
          </div>
        </div>
        <nav className="hidden items-center gap-7 font-mono text-xs text-muted-foreground md:flex">
          <a href="#modules" className="transition-colors hover:text-foreground">Platform</a>
          <a href="#sdk" className="transition-colors hover:text-foreground">SDK</a>
          <a href="#agents" className="transition-colors hover:text-foreground">Agents</a>
          <a href="#enterprise" className="transition-colors hover:text-foreground">Enterprise</a>
        </nav>
        <button
          onClick={() => enterConsole("overview")}
          className="group flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-4 py-2 font-mono text-xs font-bold text-black transition-transform hover:scale-105"
          style={{ boxShadow: "0 0 20px rgba(34,227,255,0.4)" }}
        >
          Launch Console
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-12 text-center sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}
          className="flex flex-col items-center gap-6"
        >
          <Pill tone="cyan" className="backdrop-blur">
            <Sparkles className="h-3 w-3" /> The Bootstrap of Cybersecurity
          </Pill>

          <h1 className="max-w-4xl text-4xl font-bold leading-[1.05] tracking-tight text-balance sm:text-6xl lg:text-7xl">
            Secure any app with
            <br />
            <span className="text-gradient-cyber text-glow-cyan">one SDK.</span> Defend it with
            <br />
            an <span className="text-gradient-cyber">AI security team.</span>
          </h1>

          <p className="max-w-2xl text-base text-muted-foreground text-pretty sm:text-lg">
            SentinelOS ships a single developer SDK for security headers, CSP, CSRF, XSS, SQL
            injection, rate limiting and bot protection — backed by an enterprise-grade
            infrastructure of AI reviewers, threat intelligence, autonomous pentesting and
            always-on security agents.
          </p>

          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <button
              onClick={() => enterConsole("overview")}
              className="cyber-frame group flex items-center gap-2 bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-6 py-3 font-mono text-sm font-bold text-black transition-transform hover:scale-[1.03]"
            >
              <Terminal className="h-4 w-4" />
              Enter the Security Console
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>
            <a
              href="#sdk"
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-6 py-3 font-mono text-sm text-muted-foreground backdrop-blur transition-colors hover:border-cyan-500/40 hover:text-foreground"
            >
              <Code2 className="h-4 w-4" />
              npm install sentinelos
            </a>
          </div>

          {/* trust line */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 accent-emerald" /> SOC 2 Type II</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 accent-emerald" /> ISO 27001</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 accent-emerald" /> HIPAA</span>
            <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 accent-emerald" /> GDPR</span>
            <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 accent-cyan" /> Zero-trust by default</span>
          </div>
        </motion.div>

        {/* Terminal demo */}
        <motion.div
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.3 }}
          className="mt-14 w-full max-w-3xl"
        >
          <TerminalDemo onEnter={() => enterConsole("overview")} />
        </motion.div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          className="mt-14 grid w-full max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4"
        >
          {[
            { v: <LiveBlocked />, l: "Threats blocked (live)", icon: Zap, c: "accent-cyan" },
            { v: "5", l: "Autonomous AI agents", icon: Bot, c: "accent-magenta" },
            { v: "13", l: "Active security rules", icon: ShieldCheck, c: "accent-emerald" },
            { v: "8", l: "Detection engines", icon: Globe, c: "accent-amber" },
          ].map((s) => (
            <GlassCard key={s.l} hover={false} className="p-4 text-center">
              <s.icon className={`mx-auto h-5 w-5 ${s.c}`} />
              <p className="mt-2 font-mono text-2xl font-bold tabular-nums">{s.v}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{s.l}</p>
            </GlassCard>
          ))}
        </motion.div>
      </section>

      {/* Modules grid */}
      <section id="modules" className="relative z-10 mx-auto w-full max-w-6xl px-4 py-16 sm:px-8">
        <div className="mb-8 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.25em] accent-cyan">The Platform</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">One platform. Eight modules. Total coverage.</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground">
            From the SDK in your codebase to autonomous agents hunting threats at the edge —
            SentinelOS is the operating system for application security.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((m, i) => (
            <motion.button
              key={m.id}
              onClick={() => enterConsole(m.id as any)}
              initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ duration: 0.4, delay: i * 0.05 }}
              className="glass glass-hover group rounded-xl p-5 text-left"
            >
              <div className={`mb-3 inline-flex rounded-lg bg-white/5 p-2.5 ring-1 ring-white/10 ${m.accent}`}>
                <m.icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold tracking-tight">{m.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{m.desc}</p>
              <span className={`mt-3 flex items-center gap-1 font-mono text-[11px] ${m.accent} opacity-0 transition-opacity group-hover:opacity-100`}>
                Open module <ChevronRight className="h-3 w-3" />
              </span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/5 glass-strong">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-5 sm:flex-row sm:px-8">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <LogoMark small />
            <span className="font-mono">SentinelOS</span>
            <span className="text-muted-foreground/50">·</span>
            <span>The Operating System for Application Security</span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" /> All systems operational</span>
            <span className="hidden sm:inline">v2.4.0</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function TerminalDemo({ onEnter }: { onEnter: () => void }) {
  const lines = [
    { p: "$ ", c: "npm install sentinelos", t: "cmd" },
    { p: "", c: "added 1 package in 1.2s", t: "out" },
    { p: "$ ", c: "import { sentinel } from 'sentinelos'", t: "cmd" },
    { p: "", c: "", t: "out" },
    { p: "", c: "sentinel.config({", t: "code" },
    { p: "", c: "  csp: 'strict',          // ✅ Content-Security Policy", t: "code" },
    { p: "", c: "  hsts: true,             // ✅ HSTS + preload", t: "code" },
    { p: "", c: "  csrf: 'double-submit',  // ✅ CSRF tokens", t: "code" },
    { p: "", c: "  rateLimit: { ip: 100 }, // ✅ Rate limiting", t: "code" },
    { p: "", c: "  botProtection: true,    // ✅ Bot defense", t: "code" },
    { p: "", c: "  sqlInjection: 'block',  // ✅ SQLi detection", t: "code" },
    { p: "", c: "  xss: 'sanitize',        // ✅ XSS filtering", t: "code" },
    { p: "", c: "})", t: "code" },
    { p: "", c: "", t: "out" },
    { p: "✓ ", c: "SentinelOS active — 12 agents deployed, edge firewall online", t: "ok" },
  ];
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= lines.length) return;
    const id = setTimeout(() => setShown((s) => s + 1), shown === 0 ? 400 : 220);
    return () => clearTimeout(id);
  }, [shown, lines.length]);

  return (
    <div className="glass-strong overflow-hidden rounded-xl text-left">
      <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
        <span className="ml-2 font-mono text-[11px] text-muted-foreground">sentinelos — console</span>
        <button
          onClick={onEnter}
          className="ml-auto flex items-center gap-1 rounded bg-white/5 px-2 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
        >
          enter <ArrowRight className="h-2.5 w-2.5" />
        </button>
      </div>
      <div className="bg-black/40 p-4 font-mono text-[12px] leading-relaxed sm:text-[13px]">
        {lines.slice(0, shown).map((l, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className={
              l.t === "cmd" ? "text-foreground" :
              l.t === "ok" ? "accent-emerald text-glow-emerald" :
              l.t === "code" ? "text-cyan-200/90" :
              "text-muted-foreground"
            }
          >
            <span className="accent-cyan">{l.p}</span>
            {l.c}
          </motion.div>
        ))}
        {shown < lines.length && <span className="cursor-blink" />}
        {shown >= lines.length && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="mt-3 border-t border-white/5 pt-3"
          >
            <button
              onClick={onEnter}
              className="flex items-center gap-2 text-sm accent-cyan hover:underline"
            >
              → Continue to the Security Console <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
