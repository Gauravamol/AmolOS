"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  FileLock2, Lock, KeyRound, ShieldAlert, Database, Gauge, Bot, Clock,
  Cookie, Filter, Fingerprint, Heading, Copy, Check, Package,
  ShieldCheck, Code2, Zap, Layers,
} from "lucide-react";
import {
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { GlassCard, SectionHeader, Pill, GlassButton } from "@/components/sentinelos/shared";
import { SDK_FEATURES } from "@/lib/sentinelos/data";
import type { SdkFeature, SdkFeatureCategory } from "@/lib/sentinelos/types";
import {
  generateSdkConfig, FRAMEWORK_SNIPPETS, PROTECTION_RADAR, SDK_VERSION,
} from "@/lib/sentinelos/sdk-config";
import { cn } from "@/lib/utils";

/* ---------- icon + tone lookups ---------- */
const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  FileLock2, Lock, KeyRound, ShieldAlert, Database, Gauge, Bot, Clock,
  Cookie, Filter, Fingerprint, Heading,
};

// Liquid Glass accent ramp — monochrome-first, sparing accents.
const CATEGORY_ACCENT: Record<SdkFeatureCategory, "blue" | "purple" | "mint" | "orange" | "red" | "default"> = {
  headers: "blue",
  injection: "red",
  auth: "purple",
  session: "mint",
  "rate-limit": "orange",
  bot: "default",
};

const CATEGORY_LABEL: Record<SdkFeatureCategory, string> = {
  headers: "Headers",
  injection: "Injection",
  auth: "Auth",
  session: "Session",
  "rate-limit": "Rate Limit",
  bot: "Bot",
};

const FRAMEWORKS = ["Next.js", "Express", "Fastify", "Hono"] as const;

/* ---------- tiny syntax highlighter for config / snippets ---------- */
function highlightCode(code: string): React.ReactNode {
  const regex = /('[^']*')|(\btrue\b|\bfalse\b|\b\d+\b)|([A-Za-z_$][\w$]*)(?=\s*:)|([{}()[\],:;])|(\s+)|([A-Za-z_$][\w$]*)/g;
  const out: React.ReactNode[] = [];
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = regex.exec(code)) !== null) {
    const [, str, bool, key, punct, ws, word] = m;
    if (str) out.push(<span key={i} className="text-accent-mint">{str}</span>);
    else if (bool) out.push(<span key={i} className="text-accent-orange">{bool}</span>);
    else if (key) out.push(<span key={i} className="text-accent-blue">{key}</span>);
    else if (punct) out.push(<span key={i} className="text-muted-foreground">{punct}</span>);
    else if (ws) out.push(ws);
    else out.push(<span key={i} className="text-foreground/80">{word}</span>);
    i++;
  }
  return out;
}

function CodeLine({ line }: { line: string }) {
  // Disabled feature (indented comment) or top-level comment → dim
  if (/^\s*\/\//.test(line)) {
    return <span className="text-muted-foreground/35">{line || " "}</span>;
  }
  // Split trailing // comment
  const sep = line.indexOf(" // ");
  if (sep === -1) {
    return <span>{highlightCode(line)}</span>;
  }
  return (
    <>
      <span>{highlightCode(line.slice(0, sep))}</span>
      <span className="text-muted-foreground/50">{line.slice(sep)}</span>
    </>
  );
}

function CodeBlock({ code }: { code: string }) {
  const lines = code.split("\n");
  return (
    <pre className="overflow-x-auto scrollbar-thin font-mono text-[12.5px] leading-relaxed">
      <code>
        {lines.map((l, idx) => (
          <div key={idx} className="min-h-[1.25em]">
            <CodeLine line={l} />
          </div>
        ))}
      </code>
    </pre>
  );
}

/* ---------- main component ---------- */
export function SecuritySdk() {
  const [features, setFeatures] = useState<SdkFeature[]>(() =>
    SDK_FEATURES.map((f) => ({ ...f }))
  );
  const [copiedInstall, setCopiedInstall] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedTab, setCopiedTab] = useState<string | null>(null);

  const enabledCount = features.filter((f) => f.enabled).length;
  const config = useMemo(() => generateSdkConfig(features), [features]);

  const toggle = (id: string) =>
    setFeatures((prev) =>
      prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f))
    );

  const setAll = (on: boolean) =>
    setFeatures((prev) => prev.map((f) => ({ ...f, enabled: on })));

  const copyInstall = async () => {
    try {
      await navigator.clipboard.writeText("npm install amolos");
    } catch { /* clipboard blocked — still toast */ }
    setCopiedInstall(true);
    toast.success("Install command copied", { description: "npm install amolos" });
    setTimeout(() => setCopiedInstall(false), 1800);
  };

  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(config);
    } catch { /* noop */ }
    setCopiedConfig(true);
    toast.success("sentinel.config copied", {
      description: `${enabledCount}/12 protections enabled`,
    });
    setTimeout(() => setCopiedConfig(false), 1800);
  };

  const copySnippet = async (fw: string) => {
    try {
      await navigator.clipboard.writeText(FRAMEWORK_SNIPPETS[fw]);
    } catch { /* noop */ }
    setCopiedTab(fw);
    toast.success(`${fw} snippet copied`);
    setTimeout(() => setCopiedTab(null), 1800);
  };

  return (
    <section className="space-y-6">
      <SectionHeader
        kicker="Security SDK"
        title="Security SDK"
        icon={Code2}
        description="One SDK for all application security — CSP, HSTS, CSRF, XSS, SQLi, auth hardening, sessions, cookies, sanitization, rate limiting & bot protection. Drop it in, ship secure."
        action={
          <GlassButton variant="default" onClick={copyInstall}>
            {copiedInstall ? <Check className="h-4 w-4 text-accent-mint" /> : <Copy className="h-4 w-4" />}
            Copy install
          </GlassButton>
        }
      />

      {/* ===== Install hero ===== */}
      <GlassCard hover={false} className="overflow-hidden p-0" orbs="aurora">
        <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Terminal
          </span>
          <span className="font-mono text-[11px] text-muted-foreground/60">install amolos</span>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-muted-foreground ring-1 ring-white/[0.06]">
            <Package className="h-3 w-3 text-accent-mint" /> v{SDK_VERSION}
          </span>
        </div>
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/[0.06]">
              <Code2 className="h-4 w-4 text-accent-blue" />
            </div>
            <code className="font-mono text-base sm:text-lg">
              <span className="text-muted-foreground">$</span>{" "}
              <span className="text-foreground">npm install amolos</span>
            </code>
          </div>
          <div className="flex items-center gap-2">
            <Pill tone="mint"><Zap className="h-3 w-3" /> Zero-config secure defaults</Pill>
            <GlassButton variant="default" onClick={copyInstall}>
              {copiedInstall ? <Check className="h-4 w-4 text-accent-mint" /> : <Copy className="h-4 w-4" />}
              Copy
            </GlassButton>
          </div>
        </div>
      </GlassCard>

      {/* ===== Feature toggles grid ===== */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">Protection Modules</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Toggle features to regenerate the config below in real time.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-muted-foreground">
              <span className="font-semibold text-accent-mint">{enabledCount}</span> / {features.length} enabled
            </span>
            <GlassButton variant="ghost" className="h-8 px-3 text-xs" onClick={() => setAll(true)}>Enable all</GlassButton>
            <GlassButton variant="ghost" className="h-8 px-3 text-xs" onClick={() => setAll(false)}>Disable all</GlassButton>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => {
            const Icon = ICON_MAP[f.icon] ?? ShieldCheck;
            const accent = CATEGORY_ACCENT[f.category];
            const accentText = {
              blue: "text-accent-blue",
              purple: "text-accent-purple",
              mint: "text-accent-mint",
              orange: "text-accent-orange",
              red: "text-accent-red",
              default: "text-foreground",
            }[accent];
            const accentBg = {
              blue: "bg-blue-500/[0.08] ring-blue-500/15",
              purple: "bg-purple-500/[0.08] ring-purple-500/15",
              mint: "bg-emerald-500/[0.08] ring-emerald-500/15",
              orange: "bg-orange-500/[0.08] ring-orange-500/15",
              red: "bg-red-500/[0.08] ring-red-500/15",
              default: "bg-white/[0.04] ring-white/[0.06]",
            }[accent];
            return (
              <GlassCard
                key={f.id}
                delay={Math.min(i * 0.03, 0.3)}
                className={cn("p-4 h-full", !f.enabled && "opacity-75")}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className={cn("rounded-xl p-2 ring-1", accentBg, accentText)}>
                    <Icon className="h-[18px] w-[18px]" />
                  </div>
                  <Switch
                    checked={f.enabled}
                    onCheckedChange={() => toggle(f.id)}
                    aria-label={`Toggle ${f.name}`}
                  />
                </div>
                <div className="mt-3 space-y-1">
                  <h3 className="text-sm font-semibold tracking-tight">{f.name}</h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">{f.description}</p>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <Pill tone={accent === "default" ? "default" : accent}>{CATEGORY_LABEL[f.category]}</Pill>
                  <span className={cn("text-[10px] font-medium uppercase tracking-[0.14em]", f.enabled ? "text-accent-mint" : "text-muted-foreground")}>
                    {f.enabled ? "Active" : "Off"}
                  </span>
                </div>
              </GlassCard>
            );
          })}
        </div>
      </div>

      {/* ===== Live config generator ===== */}
      <GlassCard hover={false} className="overflow-hidden p-0" orbs="cool">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/5 px-4 py-2.5">
          <Layers className="h-3.5 w-3.5 text-accent-blue" />
          <span className="font-mono text-[11px] text-muted-foreground">sentinel.config.ts</span>
          <span className="ml-auto flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <span className="status-dot inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#30d158" }} />
            live
          </span>
          <GlassButton variant="default" onClick={copyConfig} className="ml-2 h-7 px-3 text-xs">
            {copiedConfig ? <Check className="h-3.5 w-3.5 text-accent-mint" /> : <Copy className="h-3.5 w-3.5" />}
            Copy config
          </GlassButton>
        </div>
        <div className="rounded-b-2xl bg-black/40 p-4 sm:p-5">
          <motion.div
            key={config}
            initial={{ opacity: 0.4 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          >
            <CodeBlock code={config} />
          </motion.div>
        </div>
      </GlassCard>

      {/* ===== Framework tabs ===== */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">Framework Integration</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            One import, one line. Works across your stack.
          </p>
        </div>
        <Tabs defaultValue="Next.js" className="w-full">
          <TabsList className="h-9 flex-wrap">
            {FRAMEWORKS.map((fw) => (
              <TabsTrigger key={fw} value={fw} className="font-mono text-xs">{fw}</TabsTrigger>
            ))}
          </TabsList>
          {FRAMEWORKS.map((fw) => (
            <TabsContent key={fw} value={fw}>
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <GlassCard hover={false} className="overflow-hidden p-0">
                  <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
                    <Code2 className="h-3.5 w-3.5 text-accent-purple" />
                    <span className="font-mono text-[11px] text-muted-foreground">{fw.toLowerCase()}.ts</span>
                    <GlassButton
                      variant="ghost"
                      onClick={() => copySnippet(fw)}
                      className="ml-auto h-7 px-3 text-xs"
                      aria-label={`Copy ${fw} snippet`}
                    >
                      {copiedTab === fw ? <Check className="h-3.5 w-3.5 text-accent-mint" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedTab === fw ? "Copied" : "Copy"}
                    </GlassButton>
                  </div>
                  <div className="rounded-b-2xl bg-black/40 p-4 sm:p-5">
                    <CodeBlock code={FRAMEWORK_SNIPPETS[fw]} />
                  </div>
                </GlassCard>
              </motion.div>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {/* ===== Protection breakdown radar ===== */}
      <GlassCard hover={false} className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">Protection Coverage</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              12 categories of defense, all enforced from a single SDK call.
            </p>
          </div>
          <Pill tone="mint"><ShieldCheck className="h-3 w-3" /> Avg 96 / 100</Pill>
        </div>
        <div className="mt-4 h-[320px] w-full sm:h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={PROTECTION_RADAR} outerRadius="72%">
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis
                dataKey="category"
                tick={{ fill: "rgba(255,255,255,0.6)", fontSize: 10, fontFamily: "var(--font-geist-mono), monospace" }}
              />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar
                dataKey="score"
                stroke="rgba(255,255,255,0.7)"
                fill="rgba(255,255,255,0.5)"
                fillOpacity={0.18}
                strokeWidth={1.5}
                dot={{ r: 2.5, fill: "rgba(255,255,255,0.85)", stroke: "rgba(0,0,0,0.4)" }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>
    </section>
  );
}
