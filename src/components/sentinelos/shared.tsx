"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { Severity } from "@/lib/sentinelos/types";
import { SEVERITY_META } from "@/lib/sentinelos/data";
import { ShieldAlert, ShieldX, ShieldCheck, Shield, Info } from "lucide-react";

/* Glass card with optional hover glow + animated entrance */
export function GlassCard({
  className,
  children,
  hover = true,
  delay = 0,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn("glass rounded-xl", hover && "glass-hover", className)}
      {...(props as any)}
    >
      {children}
    </motion.div>
  );
}

/* Section header: mono kicker + heading + description */
export function SectionHeader({
  kicker,
  title,
  description,
  icon: Icon,
  action,
}: {
  kicker: string;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 accent-cyan" />}
          <span className="font-mono text-xs uppercase tracking-[0.25em] accent-cyan">{kicker}</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm text-muted-foreground text-pretty">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* Stat tile */
export function StatTile({
  label,
  value,
  delta,
  icon: Icon,
  accent = "cyan",
  sub,
}: {
  label: string;
  value: React.ReactNode;
  delta?: { value: string; positive?: boolean };
  icon: React.ComponentType<{ className?: string }>;
  accent?: "cyan" | "magenta" | "emerald" | "amber" | "red" | "violet";
  sub?: string;
}) {
  const accentMap: Record<string, string> = {
    cyan: "accent-cyan",
    magenta: "accent-magenta",
    emerald: "accent-emerald",
    amber: "accent-amber",
    red: "accent-red",
    violet: "accent-violet",
  };
  return (
    <GlassCard className="p-5">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="font-mono text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className={cn("rounded-lg bg-white/5 p-2 ring-1 ring-white/10", accentMap[accent])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {delta && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          <span className={delta.positive ? "accent-emerald" : "accent-red"}>
            {delta.positive ? "▲" : "▼"} {delta.value}
          </span>
          <span className="text-muted-foreground">vs last week</span>
        </div>
      )}
    </GlassCard>
  );
}

const sevIcon: Record<Severity, React.ComponentType<{ className?: string }>> = {
  critical: ShieldX,
  high: ShieldAlert,
  medium: ShieldAlert,
  low: Shield,
  info: Info,
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const meta = SEVERITY_META[severity];
  const Icon = sevIcon[severity];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide ring-1",
        severity === "critical" && "bg-red-500/10 text-red-300 ring-red-500/30",
        severity === "high" && "bg-orange-500/10 text-orange-300 ring-orange-500/30",
        severity === "medium" && "bg-amber-500/10 text-amber-300 ring-amber-500/30",
        severity === "low" && "bg-cyan-500/10 text-cyan-300 ring-cyan-500/30",
        severity === "info" && "bg-violet-500/10 text-violet-300 ring-violet-500/30",
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

export function StatusDot({ status = "active" }: { status?: "active" | "idle" | "investigating" | "blocked" }) {
  const map = {
    active: "accent-emerald",
    investigating: "accent-amber",
    idle: "text-muted-foreground",
    blocked: "accent-red",
  } as const;
  return (
    <span className={cn("pulse-dot inline-block h-2 w-2 rounded-full bg-current", map[status])}>
      <span className="sr-only">{status}</span>
    </span>
  );
}

/* Animated circular score gauge */
export function ScoreGauge({ score, size = 140, label = "Security Score" }: { score: number; size?: number; label?: string }) {
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  const offset = c - (score / 100) * c;
  const color = score >= 85 ? "#00ffa3" : score >= 70 ? "#ffb020" : "#ff3860";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={8} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-3xl font-bold tabular-nums" style={{ color }}>
          {score}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

export function Pill({ children, tone = "cyan", className }: { children: React.ReactNode; tone?: "cyan" | "magenta" | "emerald" | "amber" | "red" | "violet" | "muted"; className?: string }) {
  const map: Record<string, string> = {
    cyan: "bg-cyan-500/10 text-cyan-300 ring-cyan-500/30",
    magenta: "bg-fuchsia-500/10 text-fuchsia-300 ring-fuchsia-500/30",
    emerald: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30",
    amber: "bg-amber-500/10 text-amber-300 ring-amber-500/30",
    red: "bg-red-500/10 text-red-300 ring-red-500/30",
    violet: "bg-violet-500/10 text-violet-300 ring-violet-500/30",
    muted: "bg-white/5 text-muted-foreground ring-white/10",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11px] ring-1", map[tone], className)}>
      {children}
    </span>
  );
}
