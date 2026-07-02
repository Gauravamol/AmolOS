"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Crosshair, Wrench, Package, ShieldCheck, Siren, Send, Bot, Zap,
  Ban, KeyRound, FileText, AlertTriangle, Activity, Cpu, Clock, Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useSentinel } from "@/lib/sentinelos/store";
import { AGENTS } from "@/lib/sentinelos/data";
import type {
  AgentId, AgentAction, AgentMessage, SecurityAgent,
} from "@/lib/sentinelos/types";
import {
  GlassCard, Pill, SectionHeader, StatusDot, GlassButton,
} from "@/components/sentinelos/shared";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

// ---------- icon registry ----------
const AGENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Crosshair, Wrench, Package, ShieldCheck, Siren,
};

const ACTION_ICONS: Record<AgentAction["type"], React.ComponentType<{ className?: string }>> = {
  "block-ip": Ban,
  patch: Wrench,
  quarantine: Package,
  alert: AlertTriangle,
  "rotate-secret": KeyRound,
  "open-ticket": FileText,
};

// Per-action accent dot color — sparingly colored.
const ACTION_DOT: Record<AgentAction["type"], string> = {
  "block-ip": "#ff453a",
  patch: "#ff9f0a",
  quarantine: "#ff453a",
  alert: "#ff9f0a",
  "rotate-secret": "#ff9f0a",
  "open-ticket": "#0a84ff",
};

// Per-agent avatar accent — used for the tiny dot/ring around the soft white avatar.
const AVATAR_ACCENT: Record<AgentId, { hex: string }> = {
  "threat-hunter": { hex: "#0a84ff" },
  "patch-generator": { hex: "#bf5af2" },
  "dependency-monitor": { hex: "#30d158" },
  "compliance-auditor": { hex: "#ff9f0a" },
  "incident-response": { hex: "#ff453a" },
};

// ---------- per-agent metadata ----------
const SUGGESTED_PROMPTS: Record<AgentId, string[]> = {
  "threat-hunter": [
    "What's the top threat right now?",
    "Block the latest attacker",
    "Show the attack chain",
  ],
  "patch-generator": [
    "Draft a patch for CVE-2024-31819",
    "Which vulns are unpatched?",
    "Review PR #4821 for safety",
  ],
  "dependency-monitor": [
    "Which deps have open CVEs?",
    "Upgrade lodash to 4.17.21",
    "Audit new transitive deps",
  ],
  "compliance-auditor": [
    "Are we SOC2 compliant?",
    "What evidence is missing?",
    "Map GDPR Article 32 controls",
  ],
  "incident-response": [
    "Run an incident drill",
    "Show the last 24h incidents",
    "Quarantine prod-web-07",
  ],
};

const RECENT_ACTIONS: Record<AgentId, { ts: string; text: string }[]> = {
  "threat-hunter": [
    { ts: "12:41:08", text: "Correlated 3 anomalous requests → AS14061" },
    { ts: "12:38:52", text: "Auto-blocked 185.220.101.42 (94% threat score)" },
    { ts: "12:33:10", text: "Predicted chain: sqli → rce → lateral move" },
    { ts: "12:27:44", text: "Synced IOC feed (4,210 new entries)" },
  ],
  "patch-generator": [
    { ts: "12:39:21", text: "Drafted patch for CVE-2024-31819" },
    { ts: "12:31:55", text: "Opened PR #4821 — payments-service" },
    { ts: "12:18:09", text: "Ran 28 unit tests on hotfix branch" },
    { ts: "11:57:30", text: "Closed vuln v-4 via auto-fix commit" },
  ],
  "dependency-monitor": [
    { ts: "12:40:11", text: "4 transitive deps pulling lodash@4.17.20" },
    { ts: "12:35:40", text: "Advisory GHSA-xx9j matched usage in src/utils" },
    { ts: "12:22:08", text: "Scheduled upgrade PR for axios → 1.7.9" },
    { ts: "12:04:55", text: "Validated license compatibility (MIT)" },
  ],
  "compliance-auditor": [
    { ts: "12:30:02", text: "SOC2 evidence collection: 312/320" },
    { ts: "12:14:48", text: "Mapped new control CC7.2 → audit log" },
    { ts: "11:58:31", text: "Flagged 8 missing GDPR Art. 32 artifacts" },
    { ts: "11:42:09", text: "Verified HIPAA §164.312(a)(2)(iii)" },
  ],
  "incident-response": [
    { ts: "12:42:55", text: "Isolated host prod-web-07" },
    { ts: "12:42:18", text: "Rotated compromised IAM key AKIA****XQ7A" },
    { ts: "12:41:02", text: "Paged on-call: dana@acme.io" },
    { ts: "12:38:40", text: "Started postmortem draft (auto)" },
  ],
};

const AGENT_GREETINGS: Record<AgentId, { content: string; actions?: AgentAction[] }> = {
  "threat-hunter": {
    content:
      "Aegis online. I've correlated 3 IOCs in the last 60 seconds — one looks like a coordinated probe from AS14061 against /api/search. I can walk you through the attack chain or block the source now.",
    actions: [
      { label: "Block 185.220.101.42", type: "block-ip", target: "185.220.101.42" },
      { label: "Show attack chain", type: "alert" },
    ],
  },
  "patch-generator": {
    content:
      "Forge here. CVE-2024-31819 is still open in payments-service — I've drafted a parameterized query fix with 6 unit tests. Want me to open the PR or show you the diff first?",
    actions: [
      { label: "Apply patch", type: "patch", target: "CVE-2024-31819" },
      { label: "Show diff", type: "alert" },
    ],
  },
  "dependency-monitor": {
    content:
      "Sonar reporting. Four transitive dependencies still pull lodash@4.17.20 (CVE-2021-23337). The call graph confirms 2 paths actually reach `merge` — I can open upgrade PRs to 4.17.21 right now.",
    actions: [
      { label: "Upgrade lodash", type: "patch", target: "lodash@4.17.21" },
    ],
  },
  "compliance-auditor": {
    content:
      "Veritas online. SOC 2 evidence collection is at 312/320 controls — 8 gaps remain, all in CC7 (monitoring). I can open tickets for each or show you the precise missing artifacts.",
    actions: [
      { label: "Open 8 gap tickets", type: "open-ticket" },
    ],
  },
  "incident-response": {
    content:
      "Sentinel standing by. Last action: isolated prod-web-07, rotated compromised IAM keys, paged on-call. Containment is holding — no lateral movement detected in the last 4 minutes.",
    actions: [
      { label: "Quarantine prod-web-07", type: "quarantine", target: "prod-web-07" },
      { label: "Rotate IAM keys", type: "rotate-secret", target: "AKIA****XQ7A" },
    ],
  },
};

// ---------- helpers ----------
let _idCounter = 0;
function nextId(prefix = "m"): string {
  _idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${_idCounter}`;
}

function seedConversation(agent: SecurityAgent): AgentMessage[] {
  const greeting = AGENT_GREETINGS[agent.id];
  return [
    {
      id: nextId("sys"),
      role: "system",
      content: `Secure channel established with ${agent.name} · ${agent.role}. Persona locked. Telemetry live.`,
      timestamp: Date.now() - 4_000,
    },
    {
      id: nextId("ag"),
      role: "agent",
      agentId: agent.id,
      content: greeting.content,
      actions: greeting.actions,
      timestamp: Date.now() - 2_000,
    },
  ];
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// ============================================================
// Main module
// ============================================================
export function SecurityAgents() {
  const { activeAgent, setActiveAgent } = useSentinel();
  const agent = useMemo(
    () => AGENTS.find((a) => a.id === activeAgent) ?? AGENTS[0],
    [activeAgent]
  );

  // Per-agent conversation history, lazily seeded.
  const [conversations, setConversations] = useState<Record<AgentId, AgentMessage[]>>(() => {
    const init = {} as Record<AgentId, AgentMessage[]>;
    for (const a of AGENTS) init[a.id] = seedConversation(a);
    return init;
  });

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [autopilot, setAutopilot] = useState<Record<AgentId, boolean>>({
    "threat-hunter": true,
    "patch-generator": true,
    "dependency-monitor": true,
    "compliance-auditor": false,
    "incident-response": true,
  });

  const consoleRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Auto-scroll to bottom on new messages or typing.
  const currentMessages = conversations[agent.id];
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [currentMessages, sending, agent.id]);

  const handleSelectAgent = useCallback(
    (id: AgentId) => {
      setActiveAgent(id);
      // Focus the console + input after the layout settles.
      requestAnimationFrame(() => {
        consoleRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        inputRef.current?.focus();
      });
    },
    [setActiveAgent]
  );

  const appendMessage = useCallback(
    (agentId: AgentId, msg: AgentMessage) => {
      setConversations((prev) => ({
        ...prev,
        [agentId]: [...prev[agentId], msg],
      }));
    },
    []
  );

  const handleAction = useCallback(
    async (action: AgentAction, sourceAgent: SecurityAgent) => {
      // Dispatch the action to the REAL agent action endpoint.
      try {
        const res = await fetch("/api/agents/action", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            agentId: sourceAgent.id,
            action: action.type,
            target: action.target,
          }),
        });
        const data = await res.json();
        if (res.ok && data.ok) {
          toast.success(`Action executed: ${action.label}`, {
            description: data.detail || `${sourceAgent.name} completed the action.`,
          });
          appendMessage(sourceAgent.id, {
            id: nextId("sys"),
            role: "system",
            content: `Executed → ${action.label}${action.target ? ` (target: ${action.target})` : ""}. ${data.detail || ""}`,
            timestamp: Date.now(),
          });
        } else {
          toast.error(`Action failed: ${action.label}`, { description: data.error || "Unknown error" });
          appendMessage(sourceAgent.id, {
            id: nextId("sys"),
            role: "system",
            content: `Failed → ${action.label}: ${data.error || "unknown error"}`,
            timestamp: Date.now(),
          });
        }
      } catch (e) {
        toast.error(`Action failed: ${action.label}`, { description: String(e) });
      }
    },
    [appendMessage]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;

      const userMsg: AgentMessage = {
        id: nextId("u"),
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
      };
      const history = conversations[agent.id];
      appendMessage(agent.id, userMsg);
      setInput("");
      setSending(true);

      try {
        const res = await fetch("/api/agents/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            agentId: agent.id,
            message: trimmed,
            history,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { content?: string; actions?: AgentAction[] };

        if (!data.content || !data.content.trim()) {
          throw new Error("Empty reply");
        }

        appendMessage(agent.id, {
          id: nextId("ag"),
          role: "agent",
          agentId: agent.id,
          content: data.content,
          actions: data.actions,
          timestamp: Date.now(),
        });
      } catch (err) {
        toast.error("Agent channel degraded", {
          description:
            err instanceof Error ? `${err.message} — fallback reply injected.` : undefined,
        });
        appendMessage(agent.id, {
          id: nextId("ag"),
          role: "agent",
          agentId: agent.id,
          content:
            "Channel degraded — operating in cached-persona mode. I'm still here, but my upstream model link is flaky. Re-send your last message and I'll retry with full context.",
          timestamp: Date.now(),
        });
      } finally {
        setSending(false);
        inputRef.current?.focus();
      }
    },
    [agent, conversations, sending, appendMessage]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <section className="space-y-6">
      <SectionHeader
        kicker="AI Agents"
        title="AI Security Agents"
        icon={Bot}
        description="A 24/7 autonomous security team that hunts threats, ships patches, watches your dependency graph, audits compliance, and contains incidents in seconds — without a human in the loop."
        action={
          <Pill tone="mint">
            <span className="status-dot inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#30d158" }} />
            5 agents online
          </Pill>
        }
      />

      {/* ---------- Agent fleet ---------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {AGENTS.map((a, i) => (
          <AgentCard
            key={a.id}
            agent={a}
            active={a.id === activeAgent}
            delay={i * 0.05}
            onClick={() => handleSelectAgent(a.id)}
          />
        ))}
      </div>

      {/* ---------- Agent console ---------- */}
      <div
        ref={consoleRef}
        className="grid scroll-mt-20 gap-4 lg:grid-cols-[340px_1fr]"
      >
        {/* LEFT — active agent detail */}
        <AgentDetailPanel
          agent={agent}
          autopilot={autopilot[agent.id]}
          onToggleAutopilot={(v) =>
            setAutopilot((prev) => ({ ...prev, [agent.id]: v }))
          }
        />

        {/* RIGHT — chat console */}
        <GlassCard className="flex min-h-[560px] flex-col p-0" hover={false}>
          {/* console header */}
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-3">
              <AvatarBubble agent={agent} size="sm" />
              <div className="leading-tight">
                <p className="text-sm font-semibold tracking-tight">
                  {agent.name}
                </p>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <StatusDot status={agent.status} />
                  <span className="capitalize">{agent.status}</span>
                  <span className="text-muted-foreground/40">·</span>
                  <span>encrypted channel</span>
                </p>
              </div>
            </div>
            <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
              <Cpu className="h-3 w-3 text-accent-blue" />
              <span className="tabular-nums">ctx 128k</span>
              <span className="text-muted-foreground/40">·</span>
              <Zap className="h-3 w-3 text-accent-orange" />
              <span>autopilot</span>
            </div>
          </div>

          {/* messages */}
          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-label={`Conversation with ${agent.name}`}
            className="flex-1 space-y-4 overflow-y-auto scrollbar-thin px-4 py-4 max-h-[480px]"
          >
            {currentMessages.map((m) => (
              <MessageRow
                key={m.id}
                message={m}
                agent={agent}
                onAction={(act) => handleAction(act, agent)}
              />
            ))}

            <AnimatePresence>
              {sending && <TypingIndicator agent={agent} />}
            </AnimatePresence>
          </div>

          {/* suggested prompts */}
          <div className="border-t border-white/[0.06] px-4 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Suggested
              </span>
              {SUGGESTED_PROMPTS[agent.id].map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(p)}
                  className={cn(
                    "rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground ring-1 ring-white/[0.06] transition-all",
                    "hover:bg-white/[0.08] hover:text-foreground hover:ring-white/[0.12]",
                    "disabled:cursor-not-allowed disabled:opacity-40"
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* input */}
          <div className="flex items-center gap-2 p-3">
            <label htmlFor="agent-chat-input" className="sr-only">
              Message {agent.name}
            </label>
            <Input
              id="agent-chat-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Message ${agent.name}…`}
              disabled={sending}
              autoComplete="off"
              className="border-white/[0.08] bg-white/[0.03] text-sm placeholder:text-muted-foreground/60"
            />
            <GlassButton
              type="button"
              variant="primary"
              onClick={() => void sendMessage(input)}
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="shrink-0 h-10 px-3"
            >
              <Send className="h-4 w-4" />
            </GlassButton>
          </div>
        </GlassCard>
      </div>
    </section>
  );
}

// ============================================================
// Sub-components
// ============================================================

/** Soft white avatar bubble with a per-agent accent dot. NOT neon. */
function AvatarBubble({
  agent,
  size = "md",
}: {
  agent: SecurityAgent;
  size?: "sm" | "md" | "lg";
}) {
  const sz =
    size === "lg" ? "h-16 w-16" : size === "sm" ? "h-9 w-9" : "h-12 w-12";
  const accent = AVATAR_ACCENT[agent.id];
  const Icon = AGENT_ICONS[agent.icon] ?? Bot;
  const dotSize = size === "lg" ? "h-3.5 w-3.5" : "h-2.5 w-2.5";
  return (
    <div className={cn("relative flex shrink-0 items-center justify-center rounded-full", sz)}>
      <div
        className="absolute inset-0 rounded-full ring-1 ring-white/10"
        style={{
          background: "linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,255,255,0.55))",
          boxShadow: "inset 0 0.5px 0 0 rgba(255,255,255,0.5), 0 2px 8px rgba(0,0,0,0.25)",
        }}
        aria-hidden
      />
      <span className="relative flex h-full w-full items-center justify-center">
        <Icon className="h-1/2 w-1/2 text-black/70" />
      </span>
      {/* accent identity dot */}
      <span
        className={cn("absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-[#0d0d10]", dotSize)}
        style={{ backgroundColor: accent.hex }}
        aria-hidden
      />
    </div>
  );
}

function AgentCard({
  agent,
  active,
  delay,
  onClick,
}: {
  agent: SecurityAgent;
  active: boolean;
  delay: number;
  onClick: () => void;
}) {
  // Vary orb color preset by agent id so the fleet feels alive, not monotonous.
  const orbsByAgent: Record<string, "sunset" | "aurora" | "mint" | "warm"> = {
    "threat-hunter": "sunset",
    "patch-generator": "aurora",
    "dependency-monitor": "mint",
    "compliance-auditor": "warm",
    "incident-response": "sunset",
  };
  return (
    <GlassCard
      delay={delay}
      hover
      orbs={orbsByAgent[agent.id] ?? "aurora"}
      className={cn("p-4 h-full", active && "glass-active")}
    >
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        aria-label={`Select agent ${agent.name}, ${agent.role}`}
        className="group flex h-full w-full flex-col items-start gap-3 text-left"
      >
        <div className="flex w-full items-center justify-between">
          <AvatarBubble agent={agent} size="sm" />
          {active && (
            <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-accent-blue">
              <span className="status-dot inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#0a84ff" }} />
              active
            </span>
          )}
        </div>

        <div className="space-y-0.5">
          <p className="text-sm font-semibold tracking-tight leading-tight">{agent.name}</p>
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {agent.role}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[10px]">
          <StatusDot status={agent.status} />
          <span className="uppercase tracking-[0.14em] text-muted-foreground capitalize">{agent.status}</span>
        </div>

        <p className="line-clamp-2 w-full text-[11px] leading-relaxed text-muted-foreground">
          {agent.lastAction || `Standing by — ready to act on your signal.`}
        </p>

        <div className="mt-auto flex w-full items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
          <span className="flex items-center gap-1 text-muted-foreground">
            <Activity className="h-3 w-3 text-accent-blue" />
            <span className="tabular-nums">{agent.tasksToday}</span> tasks
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <ShieldCheck className="h-3 w-3 text-accent-mint" />
            <span className="tabular-nums">{agent.threatsMitigated}</span> mitigated
          </span>
        </div>
      </button>
    </GlassCard>
  );
}

function AgentDetailPanel({
  agent,
  autopilot,
  onToggleAutopilot,
}: {
  agent: SecurityAgent;
  autopilot: boolean;
  onToggleAutopilot: (v: boolean) => void;
}) {
  const stats = [
    { label: "Tasks today", value: agent.tasksToday, icon: Activity, accent: "text-accent-blue" },
    { label: "Threats mitigated", value: agent.threatsMitigated, icon: ShieldCheck, accent: "text-accent-mint" },
    { label: "Uptime", value: "99.98%", icon: Clock, accent: "text-accent-purple" },
  ];

  return (
    <GlassCard className="flex flex-col gap-4 p-5" hover={false} orbs="aurora">
      {/* hero */}
      <div className="flex items-center gap-4">
        <AvatarBubble agent={agent} size="lg" />
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-lg font-semibold tracking-tight">{agent.name}</h3>
            <StatusDot status={agent.status} />
          </div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {agent.role}
          </p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">{agent.description}</p>

      {/* stats */}
      <div className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-xl bg-white/[0.03] p-2.5 text-center ring-1 ring-white/[0.05]"
          >
            <s.icon className={cn("mx-auto mb-1 h-3.5 w-3.5", s.accent)} />
            <p className="text-sm font-semibold tabular-nums">{s.value}</p>
            <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {s.label}
            </p>
          </div>
        ))}
      </div>

      {/* recent actions */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Recent actions
          </p>
          <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.14em] text-accent-mint">
            <span className="status-dot inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#30d158" }} />
            live
          </span>
        </div>
        <ul className="max-h-44 space-y-1.5 overflow-y-auto scrollbar-thin pr-1">
          {RECENT_ACTIONS[agent.id].map((a, i) => (
            <li key={i} className="flex items-start gap-2 text-xs">
              <span className="text-[10px] tabular-nums text-muted-foreground/60">
                {a.ts}
              </span>
              <span className="text-muted-foreground leading-relaxed">{a.text}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* autopilot */}
      <div className="mt-auto flex items-center justify-between rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/[0.05]">
        <div className="flex items-center gap-2">
          <Sparkles className={cn("h-4 w-4", autopilot ? "text-accent-purple" : "text-muted-foreground")} />
          <div className="leading-tight">
            <p className="text-xs font-medium">Autopilot</p>
            <p className="text-[10px] text-muted-foreground">
              {autopilot ? "auto-execute approved actions" : "human approval required"}
            </p>
          </div>
        </div>
        <Switch
          checked={autopilot}
          onCheckedChange={onToggleAutopilot}
          aria-label={`Toggle autopilot for ${agent.name}`}
        />
      </div>
    </GlassCard>
  );
}

function MessageRow({
  message,
  agent,
  onAction,
}: {
  message: AgentMessage;
  agent: SecurityAgent;
  onAction: (a: AgentAction) => void;
}) {
  if (message.role === "system") {
    return (
      <div className="flex justify-center">
        <p className="max-w-[90%] rounded-full bg-white/[0.03] px-3 py-1 text-center text-[11px] text-muted-foreground ring-1 ring-white/[0.05]">
          {message.content}
        </p>
      </div>
    );
  }

  if (message.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="flex justify-end gap-2"
      >
        <div className="max-w-[80%] rounded-2xl rounded-br-md glass-active px-3.5 py-2 text-sm">
          <p className="whitespace-pre-wrap break-words leading-relaxed text-foreground">{message.content}</p>
          <p className="mt-1 text-right text-[10px] tabular-nums text-muted-foreground">
            {formatTime(message.timestamp)}
          </p>
        </div>
        <div
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-black ring-1 ring-white/10"
          style={{ background: "linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,255,255,0.55))" }}
          aria-hidden
        >
          You
        </div>
      </motion.div>
    );
  }

  // agent
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="flex gap-2"
    >
      <AvatarBubble agent={agent} size="sm" />
      <div className="max-w-[82%] space-y-2">
        <div className="rounded-2xl rounded-bl-md bg-white/[0.04] px-3.5 py-2 text-sm ring-1 ring-white/[0.06]">
          <p className="whitespace-pre-wrap break-words leading-relaxed text-foreground">{message.content}</p>
          <p className="mt-1 text-[10px] tabular-nums text-muted-foreground/70">
            {agent.name} · {formatTime(message.timestamp)}
          </p>
        </div>

        {message.actions && message.actions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {message.actions.map((act, i) => {
              const Icon = ACTION_ICONS[act.type] ?? Zap;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onAction(act)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-foreground ring-1 ring-white/[0.06] transition-all hover:bg-white/[0.08] hover:ring-white/[0.12]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: ACTION_DOT[act.type] }}
                    aria-hidden
                  />
                  <Icon className="h-3 w-3 text-muted-foreground" />
                  {act.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function TypingIndicator({ agent }: { agent: SecurityAgent }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="flex gap-2"
    >
      <AvatarBubble agent={agent} size="sm" />
      <div className="flex flex-col gap-1">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {agent.name} is thinking
        </span>
        <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-white/[0.04] px-3.5 py-2.5 ring-1 ring-white/[0.06]">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-white/60"
              animate={{ opacity: [0.3, 0.9, 0.3], y: [0, -2, 0] }}
              transition={{
                duration: 1.1,
                repeat: Infinity,
                delay: i * 0.15,
                ease: [0.16, 1, 0.3, 1],
              }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}
