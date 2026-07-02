"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { Severity } from "@/lib/sentinelos/types";
import {
  ShieldCheck, AlertTriangle, ShieldAlert, ShieldX, Info, Activity,
} from "lucide-react";
import { useRef, useCallback } from "react";

/**
 * LiquidGlass card — the core surface of the AmolOS design system.
 * Real translucency, edge highlight, pointer-reactive sheen, spring hover lift.
 */
export function GlassCard({
  className,
  children,
  hover = true,
  delay = 0,
  reactive = true,
  elevation,
  shadow,
  orbs,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  hover?: boolean;
  delay?: number;
  reactive?: boolean;
  elevation?: 1 | 2 | 3 | 4;
  shadow?: "blue" | "purple" | "mint" | "orange" | "red";
  orbs?: "aurora" | "mint" | "warm" | "cool" | "sunset" | "trust";
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Pointer-reactive sheen: track mouse position for the radial highlight
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }, []);

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
      onMouseMove={reactive ? onMouseMove : undefined}
      className={cn(
        "rounded-2xl",
        hover ? "glass-float" : "glass",
        reactive && "glass-reactive",
        elevation && `solid-${elevation}`,
        shadow && `shadow-${shadow}`,
        orbs && `container-orbs orbs-${orbs}`,
        className
      )}
      {...(props as any)}
    >
      {children}
    </motion.div>
  );
}

/**
 * Section header — editorial, spacious, premium.
 */
export function SectionHeader({
  kicker,
  title,
  description,
  icon: Icon,
  action,
}: {
  kicker?: string;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        {kicker && (
          <div className="flex items-center gap-2">
            {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground" />}
            <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              {kicker}
            </span>
          </div>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground text-pretty">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Stat tile — minimal, monochrome with a single accent.
 */
export function StatTile({
  label,
  value,
  delta,
  icon: Icon,
  accent = "default",
  sub,
  orbs,
}: {
  label: string;
  value: React.ReactNode;
  delta?: { value: string; positive?: boolean };
  icon: React.ComponentType<{ className?: string }>;
  accent?: "default" | "blue" | "purple" | "mint" | "orange" | "red";
  sub?: string;
  orbs?: "aurora" | "mint" | "warm" | "cool" | "sunset" | "trust";
}) {
  const accentClass = {
    default: "text-foreground",
    blue: "text-accent-blue",
    purple: "text-accent-purple",
    mint: "text-accent-mint",
    orange: "text-accent-orange",
    red: "text-accent-red",
  }[accent];

  return (
    <GlassCard className="p-5" orbs={orbs}>
      <div className="flex items-start justify-between">
        <div className="space-y-2.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </p>
          <p className="text-[28px] font-semibold tracking-tight tabular-nums leading-none">
            {value}
          </p>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className={cn("rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.06]", accentClass)}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </div>
      {delta && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          <span className={delta.positive ? "text-accent-mint" : "text-accent-red"}>
            {delta.positive ? "↑" : "↓"} {delta.value}
          </span>
          <span className="text-muted-foreground">vs last week</span>
        </div>
      )}
    </GlassCard>
  );
}

/**
 * Severity badge — monochrome-first, accent-tinted, no neon.
 */
const sevConfig: Record<Severity, { icon: React.ComponentType<{ className?: string }>; classes: string; label: string }> = {
  critical: { icon: ShieldX, classes: "bg-red-500/[0.08] text-red-300 ring-red-500/20", label: "Critical" },
  high: { icon: ShieldAlert, classes: "bg-orange-500/[0.08] text-orange-300 ring-orange-500/20", label: "High" },
  medium: { icon: AlertTriangle, classes: "bg-yellow-500/[0.08] text-yellow-200 ring-yellow-500/15", label: "Medium" },
  low: { icon: ShieldCheck, classes: "bg-blue-500/[0.06] text-blue-300 ring-blue-500/15", label: "Low" },
  info: { icon: Info, classes: "bg-white/[0.04] text-muted-foreground ring-white/10", label: "Info" },
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const cfg = sevConfig[severity];
  const Icon = cfg.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1",
        cfg.classes,
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}

/**
 * Status dot — soft pulse, no neon glow.
 */
export function StatusDot({ status = "active" }: { status?: "active" | "idle" | "investigating" | "blocked" }) {
  const color = {
    active: "bg-mint-400",
    investigating: "bg-orange-400",
    idle: "bg-white/30",
    blocked: "bg-red-400",
  }[status];
  const cssColor = {
    active: "#30d158",
    investigating: "#ff9f0a",
    idle: "rgba(255,255,255,0.3)",
    blocked: "#ff453a",
  }[status];
  return (
    <span
      className="status-dot inline-block h-1.5 w-1.5 rounded-full"
      style={{ backgroundColor: cssColor }}
    >
      <span className="sr-only">{status}</span>
    </span>
  );
}

/**
 * Score gauge — smooth, minimal ring with gradient.
 */
export function ScoreGauge({ score, size = 140, label = "Security Score" }: { score: number; size?: number; label?: string }) {
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  const offset = c - (score / 100) * c;
  const color = score >= 85 ? "#30d158" : score >= 70 ? "#ff9f0a" : score >= 50 ? "#ff453a" : "#ff453a";

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={5} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          style={{ filter: `drop-shadow(0 0 3px ${color}40)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold tabular-nums tracking-tight" style={{ color }}>
          {score}
        </span>
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </span>
      </div>
    </div>
  );
}

/**
 * Pill — soft, monochrome, optional accent tint.
 */
export function Pill({
  children,
  tone = "default",
  className,
}: {
  children: React.ReactNode;
  tone?: "default" | "blue" | "purple" | "mint" | "orange" | "red";
  className?: string;
}) {
  const tones = {
    default: "bg-white/[0.05] text-foreground ring-white/10",
    blue: "bg-blue-500/[0.08] text-blue-300 ring-blue-500/20",
    purple: "bg-purple-500/[0.08] text-purple-300 ring-purple-500/20",
    mint: "bg-emerald-500/[0.08] text-emerald-300 ring-emerald-500/20",
    orange: "bg-orange-500/[0.08] text-orange-300 ring-orange-500/20",
    red: "bg-red-500/[0.08] text-red-300 ring-red-500/20",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * Primary button — uses solid glass tiers so text/icons read clearly above orbs.
 *  - primary: solid white (highest contrast CTA)
 *  - default: glass-solid (opaque enough for clear labels)
 *  - ghost: transparent (subtle secondary actions)
 */
export function GlassButton({
  children,
  className,
  variant = "default",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "ghost";
}) {
  const variants = {
    default: "glass-solid text-foreground font-medium",
    primary: "bg-white text-black hover:bg-white/90 font-semibold shadow-blue",
    ghost: "text-muted-foreground hover:text-foreground hover:bg-white/[0.06]",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm transition-all duration-300 spring-sm",
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
