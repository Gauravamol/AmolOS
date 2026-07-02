"use client";

import { motion } from "framer-motion";
import { useSentinel } from "@/lib/sentinelos/store";
import { LogoMark } from "./app-shell";
import {
  ArrowRight, Terminal, ShieldCheck, Sparkles, Code2, ScanSearch, Globe2,
  Bug, KeyRound, Bot, Building2, ChevronRight,
} from "lucide-react";
import { GlassCard, Pill } from "./shared";
import { useEffect, useState } from "react";

const MODULES = [
  { id: "sdk", icon: Code2, title: "Security SDK", desc: "One SDK. CSP, HSTS, CSRF, XSS, SQLi, rate limiting & bot protection.", accent: "text-accent-blue" },
  { id: "reviewer", icon: ScanSearch, title: "AI Security Review", desc: "Analyze repos for SQLi, XSS, SSRF, RCE & secret leaks. Auto-fix PRs.", accent: "text-accent-purple" },
  { id: "threats", icon: Globe2, title: "Threat Intelligence", desc: "Live attack monitoring, global threat map, IP & attack analytics.", accent: "text-accent-orange" },
  { id: "pentest", icon: Bug, title: "AI Penetration Testing", desc: "Auto-simulate XSS, SQLi, CSRF, path traversal, brute force & API abuse.", accent: "text-accent-red" },
  { id: "secrets", icon: KeyRound, title: "Secret Detection", desc: "Catch API keys, tokens & cloud secrets across GitHub, GitLab, Bitbucket.", accent: "text-accent-purple" },
  { id: "agents", icon: Bot, title: "AI Security Agents", desc: "Threat Hunter, Patch Generator, Dependency Monitor, Compliance & IR.", accent: "text-accent-blue" },
  { id: "enterprise", icon: Building2, title: "Enterprise Plane", desc: "Multi-tenancy, RBAC, SSO, audit logs, SOC dashboards & compliance.", accent: "text-accent-mint" },
  { id: "overview", icon: ShieldCheck, title: "Security Dashboard", desc: "Security score, active threats, risk trends, compliance & dependency health.", accent: "text-accent-mint" },
] as const;

export function LandingHero() {
  const { enterConsole } = useSentinel();

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Nav */}
      <header className="relative z-20 flex items-center justify-between px-5 py-4 sm:px-10">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <div className="leading-tight">
            <p className="text-[15px] font-semibold tracking-tight">
              Amol<span className="text-accent-blue">OS</span>
            </p>
            <p className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
              AppSec Operating System
            </p>
          </div>
        </div>
        <nav className="hidden items-center gap-7 text-[13px] text-muted-foreground md:flex">
          <a href="#modules" className="transition-colors hover:text-foreground">Platform</a>
          <a href="#sdk" className="transition-colors hover:text-foreground">SDK</a>
          <a href="#agents" className="transition-colors hover:text-foreground">Agents</a>
          <a href="#enterprise" className="transition-colors hover:text-foreground">Enterprise</a>
        </nav>
        <button
          onClick={() => enterConsole("overview")}
          className="group flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-[13px] font-medium text-black transition-all duration-300 hover:bg-white/90 hover:scale-[1.02] spring-sm"
        >
          Launch Console
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 py-12 text-center sm:px-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center gap-7"
        >
          <Pill tone="default" className="glass">
            <Sparkles className="h-3 w-3 text-accent-blue" /> The Operating System for Application Security
          </Pill>

          <h1 className="max-w-4xl text-5xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl lg:text-[68px]">
            Security that feels
            <br />
            like it was always
            <br />
            <span className="text-muted-foreground">part of the system.</span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
            AmolOS ships a single developer SDK for security headers, CSP, CSRF, XSS, SQL
            injection, rate limiting and bot protection — backed by an enterprise-grade
            infrastructure of AI reviewers, threat intelligence, and always-on security agents.
          </p>

          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <button
              onClick={() => enterConsole("overview")}
              className="group flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-[14px] font-medium text-black transition-all duration-300 hover:bg-white/90 hover:scale-[1.02] spring-sm"
            >
              <Terminal className="h-4 w-4" />
              Enter the Console
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <a
              href="#sdk"
              className="flex items-center gap-2 rounded-xl glass-float px-6 py-3 text-[14px] font-medium text-foreground transition-all duration-300"
            >
              <Code2 className="h-4 w-4 text-accent-blue" />
              npm install amolos
            </a>
          </div>

          {/* Trust line */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-accent-mint" /> SOC 2 Type II</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-accent-mint" /> ISO 27001</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-accent-mint" /> HIPAA</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-accent-mint" /> GDPR</span>
          </div>
        </motion.div>

        {/* Terminal demo */}
        <motion.div
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="mt-14 w-full max-w-2xl"
        >
          <TerminalDemo onEnter={() => enterConsole("overview")} />
        </motion.div>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="mt-14 grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {[
            { v: <LiveBlocked />, l: "Threats blocked (live)", c: "text-accent-blue" },
            { v: "5", l: "Autonomous AI agents", c: "text-accent-purple" },
            { v: "13", l: "Active security rules", c: "text-accent-mint" },
            { v: "8", l: "Detection engines", c: "text-accent-orange" },
          ].map((s) => (
            <GlassCard key={s.l} hover={false} reactive={false} className="p-4 text-center">
              <p className={`text-2xl font-semibold tabular-nums tracking-tight ${s.c}`}>{s.v}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{s.l}</p>
            </GlassCard>
          ))}
        </motion.div>
      </section>

      {/* Modules grid */}
      <section id="modules" className="relative z-10 mx-auto w-full max-w-5xl px-5 py-16 sm:px-10">
        <div className="mb-10 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">The Platform</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            One platform. Eight modules. Total coverage.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
            From the SDK in your codebase to autonomous agents hunting threats at the edge.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((m, i) => (
            <motion.button
              key={m.id}
              onClick={() => enterConsole(m.id as any)}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="glass-float glass-reactive group rounded-2xl p-5 text-left"
            >
              <div className={`mb-3 inline-flex rounded-xl bg-white/[0.04] p-2.5 ring-1 ring-white/[0.06] ${m.accent}`}>
                <m.icon className="h-[18px] w-[18px]" />
              </div>
              <h3 className="text-[14px] font-semibold tracking-tight">{m.title}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{m.desc}</p>
              <span className={`mt-3 flex items-center gap-1 text-[11px] font-medium ${m.accent} opacity-0 transition-opacity group-hover:opacity-100`}>
                Open module <ChevronRight className="h-3 w-3" />
              </span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.04] px-5 py-6 sm:px-10">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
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
          </div>
        </div>
      </footer>
    </div>
  );
}

function TerminalDemo({ onEnter }: { onEnter: () => void }) {
  const lines = [
    { p: "$ ", c: "npm install amolos", t: "cmd" },
    { p: "", c: "added 1 package in 1.2s", t: "out" },
    { p: "$ ", c: "import { sentinel } from 'amolos'", t: "cmd" },
    { p: "", c: "", t: "out" },
    { p: "", c: "sentinel.config({", t: "code" },
    { p: "", c: "  csp: 'strict',          // Content-Security Policy", t: "code" },
    { p: "", c: "  hsts: true,             // HSTS + preload", t: "code" },
    { p: "", c: "  csrf: 'origin-check',   // CSRF protection", t: "code" },
    { p: "", c: "  rateLimit: { ip: 100 }, // Rate limiting", t: "code" },
    { p: "", c: "  botProtection: true,    // Bot defense", t: "code" },
    { p: "", c: "  sqlInjection: 'block',  // SQLi detection", t: "code" },
    { p: "", c: "  xss: 'sanitize',        // XSS filtering", t: "code" },
    { p: "", c: "})", t: "code" },
    { p: "", c: "", t: "out" },
    { p: "✓ ", c: "AmolOS active — 5 agents deployed, edge firewall online", t: "ok" },
  ];
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= lines.length) return;
    const id = setTimeout(() => setShown((s) => s + 1), shown === 0 ? 400 : 200);
    return () => clearTimeout(id);
  }, [shown, lines.length]);

  return (
    <div className="glass-strong overflow-hidden rounded-2xl text-left">
      <div className="flex items-center gap-2 border-b border-white/[0.04] px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
        <span className="ml-2 text-[11px] text-muted-foreground">amolos — console</span>
        <button
          onClick={onEnter}
          className="ml-auto flex items-center gap-1 rounded-lg bg-white/[0.05] px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-white/[0.1] hover:text-foreground"
        >
          enter <ArrowRight className="h-2.5 w-2.5" />
        </button>
      </div>
      <div className="p-4 text-[12px] leading-relaxed sm:text-[13px]">
        {lines.slice(0, shown).map((l, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className={
              l.t === "cmd" ? "text-foreground" :
              l.t === "ok" ? "text-accent-mint" :
              l.t === "code" ? "text-white/70" :
              "text-muted-foreground"
            }
          >
            <span className="text-accent-blue">{l.p}</span>
            {l.c}
          </motion.div>
        ))}
        {shown < lines.length && (
          <span className="inline-block h-3.5 w-1.5 animate-pulse bg-accent-blue" />
        )}
        {shown >= lines.length && (
          <motion.button
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            onClick={onEnter}
            className="mt-3 flex items-center gap-2 border-t border-white/[0.04] pt-3 text-[13px] text-accent-blue hover:text-accent-blue/80"
          >
            → Continue to the Console <ArrowRight className="h-4 w-4" />
          </motion.button>
        )}
      </div>
    </div>
  );
}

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
