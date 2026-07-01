"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  FileLock2, Lock, KeyRound, ShieldAlert, Database, Gauge, Bot, Clock,
  Cookie, Filter, Fingerprint, Heading, Copy, Check, Terminal, Package,
  ShieldCheck, Code2, Zap, Layers,
} from "lucide-react";
import {
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { GlassCard, SectionHeader, Pill } from "@/components/sentinelos/shared";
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

const CATEGORY_TONE: Record<SdkFeatureCategory, "cyan" | "magenta" | "emerald" | "amber" | "red" | "violet"> = {
  headers: "cyan",
  injection: "red",
  auth: "magenta",
  session: "violet",
  "rate-limit": "amber",
  bot: "emerald",
};

const CATEGORY_LABEL: Record<SdkFeatureCategory, string> = {
  headers: "HEADERS",
  injection: "INJECTION",
  auth: "AUTH",
  session: "SESSION",
  "rate-limit": "RATE LIMIT",
  bot: "BOT",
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
    if (str) out.push(<span key={i} className="accent-emerald">{str}</span>);
    else if (bool) out.push(<span key={i} className="accent-amber">{bool}</span>);
    else if (key) out.push(<span key={i} className="accent-cyan">{key}</span>);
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

function CodeBlock({ code, animate }: { code: string; animate?: boolean }) {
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
      await navigator.clipboard.writeText("npm install sentinelos");
    } catch { /* clipboard blocked — still toast */ }
    setCopiedInstall(true);
    toast.success("Install command copied", { description: "npm install sentinelos" });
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
        kicker="SDK // CORE"
        title="Security SDK"
        description="One SDK for all application security — CSP, HSTS, CSRF, XSS, SQLi, auth hardening, sessions, cookies, sanitization, rate limiting & bot protection. Drop it in, ship secure."
        icon={Code2}
        action={
          <Button onClick={copyInstall} variant="outline" size="sm" className="font-mono">
            {copiedInstall ? <Check className="h-4 w-4 accent-emerald" /> : <Copy className="h-4 w-4" />}
            Copy install
          </Button>
        }
      />

      {/* ===== Install hero ===== */}
      <GlassCard hover={false} className="overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
          <span className="ml-2 font-mono text-[11px] text-muted-foreground">bash — install sentinelos</span>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] ring-1 ring-emerald-500/30 accent-emerald">
            <Package className="h-3 w-3" /> v{SDK_VERSION}
          </span>
        </div>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Terminal className="h-5 w-5 accent-cyan" />
            <code className="font-mono text-base sm:text-lg">
              <span className="accent-cyan">$</span>{" "}
              <span className="text-foreground">npm install sentinelos</span>
              <span className="cursor-blink" />
            </code>
          </div>
          <div className="flex items-center gap-2">
            <Pill tone="cyan"><Zap className="h-3 w-3" /> Zero-config secure defaults</Pill>
            <Button onClick={copyInstall} size="sm" variant="secondary" className="font-mono">
              {copiedInstall ? <Check className="h-4 w-4 accent-emerald" /> : <Copy className="h-4 w-4" />}
              Copy
            </Button>
          </div>
        </div>
      </GlassCard>

      {/* ===== Feature toggles grid ===== */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Protection Modules</h2>
            <p className="text-sm text-muted-foreground">
              Toggle features to regenerate the config below in real time.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">
              <span className="accent-emerald font-bold">{enabledCount}</span> / {features.length} enabled
            </span>
            <Button size="sm" variant="ghost" className="font-mono text-xs" onClick={() => setAll(true)}>Enable all</Button>
            <Button size="sm" variant="ghost" className="font-mono text-xs" onClick={() => setAll(false)}>Disable all</Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => {
            const Icon = ICON_MAP[f.icon] ?? ShieldCheck;
            const tone = CATEGORY_TONE[f.category];
            return (
              <motion.div
                key={f.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.03, 0.3) }}
              >
                <GlassCard className={cn("p-4 h-full", f.enabled ? "glass-hover" : "opacity-70")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className={cn("rounded-lg bg-white/5 p-2 ring-1 ring-white/10", `accent-${tone}`)}>
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <Switch
                      checked={f.enabled}
                      onCheckedChange={() => toggle(f.id)}
                      aria-label={`Toggle ${f.name}`}
                    />
                  </div>
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold tracking-tight">{f.name}</h3>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{f.description}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <Pill tone={tone}>{CATEGORY_LABEL[f.category]}</Pill>
                    <span className={cn("font-mono text-[10px]", f.enabled ? "accent-emerald" : "text-muted-foreground")}>
                      {f.enabled ? "● ACTIVE" : "○ OFF"}
                    </span>
                  </div>
                </GlassCard>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* ===== Live config generator ===== */}
      <GlassCard hover={false} className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/5 px-4 py-2.5">
          <Layers className="h-3.5 w-3.5 accent-cyan" />
          <span className="font-mono text-[11px] text-muted-foreground">sentinel.config.ts</span>
          <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <span className="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" /> live
          </span>
          <Button onClick={copyConfig} size="sm" variant="secondary" className="ml-2 h-7 font-mono text-xs">
            {copiedConfig ? <Check className="h-3.5 w-3.5 accent-emerald" /> : <Copy className="h-3.5 w-3.5" />}
            Copy config
          </Button>
        </div>
        <div className="bg-black/40 p-4 sm:p-5">
          <motion.div
            key={config}
            initial={{ opacity: 0.35 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <CodeBlock code={config} />
          </motion.div>
        </div>
      </GlassCard>

      {/* ===== Framework tabs ===== */}
      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Framework Integration</h2>
          <p className="text-sm text-muted-foreground">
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
                transition={{ duration: 0.25 }}
              >
                <GlassCard hover={false} className="overflow-hidden p-0">
                  <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5">
                    <Code2 className="h-3.5 w-3.5 accent-magenta" />
                    <span className="font-mono text-[11px] text-muted-foreground">{fw.toLowerCase()}.ts</span>
                    <Button
                      onClick={() => copySnippet(fw)}
                      size="sm"
                      variant="ghost"
                      className="ml-auto h-7 font-mono text-xs"
                      aria-label={`Copy ${fw} snippet`}
                    >
                      {copiedTab === fw ? <Check className="h-3.5 w-3.5 accent-emerald" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedTab === fw ? "Copied" : "Copy"}
                    </Button>
                  </div>
                  <div className="bg-black/40 p-4 sm:p-5">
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
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Protection Coverage</h2>
            <p className="text-sm text-muted-foreground">
              12 categories of defense, all enforced from a single SDK call.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Pill tone="emerald"><ShieldCheck className="h-3 w-3" /> Avg 96 / 100</Pill>
          </div>
        </div>
        <div className="mt-4 h-[320px] w-full sm:h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={PROTECTION_RADAR} outerRadius="72%">
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis
                dataKey="category"
                tick={{ fill: "rgba(255,255,255,0.65)", fontSize: 10, fontFamily: "var(--font-geist-mono), monospace" }}
              />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Radar
                dataKey="score"
                stroke="#22e3ff"
                fill="#22e3ff"
                fillOpacity={0.22}
                strokeWidth={2}
                dot={{ r: 2.5, fill: "#22e3ff", stroke: "rgba(0,0,0,0.4)" }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>
    </section>
  );
}
