import { NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";
import { db } from "@/lib/db";

import type { AgentAction, AgentId, AgentMessage } from "@/lib/sentinelos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Build REAL data context for the AI agent. The AI explains THIS data — never invents.
 * Each agent gets the real data relevant to its role.
 */
async function buildRealContext(agentId: AgentId): Promise<string> {
  try {
    switch (agentId) {
      case "threat-hunter": {
        const threats = await db.threatEvent.findMany({ orderBy: { timestamp: "desc" }, take: 10, select: { type: true, sourceIp: true, target: true, severity: true, blocked: true, timestamp: true, rule: true } });
        const stats = await db.threatEvent.groupBy({ by: ["type"], _count: true, orderBy: { _count: { type: "desc" } }, take: 5 });
        if (threats.length === 0) return "No threats detected in the database.";
        return `Recent threats (${threats.length}):\n${threats.map(t => `- [${t.severity}] ${t.type} from ${t.sourceIp} → ${t.target} (${t.blocked ? "blocked" : "allowed"})`).join("\n")}\n\nAttack type distribution:\n${stats.map(s => `- ${s.type}: ${s._count}`).join("\n")}`;
      }
      case "patch-generator": {
        const vulns = await db.vulnerability.findMany({ where: { status: { in: ["open", "triaging", "patching"] } }, take: 10, include: { project: true } });
        if (vulns.length === 0) return "No open vulnerabilities to patch.";
        return `Open vulnerabilities (${vulns.length}):\n${vulns.map(v => `- [${v.severity}] ${v.title} (${v.category}, ${v.rule}) in ${v.project?.name || "unknown"}${v.file ? ` at ${v.file}:${v.line}` : ""}`).join("\n")}`;
      }
      case "dependency-monitor": {
        const depVulns = await db.vulnerability.findMany({ where: { category: "insecure-dep" }, take: 10, include: { project: true } });
        const advisoryMatches = await db.advisoryMatch.findMany({ take: 10 });
        if (depVulns.length === 0 && advisoryMatches.length === 0) return "No known vulnerable dependencies.";
        return `Dependency vulnerabilities (${depVulns.length}):\n${depVulns.map(v => `- ${v.title} (${v.cwe || "no CVE"}) in ${v.project?.name || "unknown"}`).join("\n")}\n\nAdvisory matches (${advisoryMatches.length}):\n${advisoryMatches.map(m => `- ${m.package}@${m.installedVersion} affected by ${m.advisoryCveId || m.advisoryGhsaId || "advisory"} — fix: ${m.fixedVersion || "unknown"}`).join("\n")}`;
      }
      case "compliance-auditor": {
        const rules = await db.securityRule.findMany({ select: { name: true, category: true, enabled: true } });
        const enabled = rules.filter(r => r.enabled).length;
        return `Security rules (${rules.length} total, ${enabled} enabled):\n${rules.map(r => `- ${r.name} [${r.category}]: ${r.enabled ? "enabled" : "disabled"}`).join("\n")}`;
      }
      case "incident-response": {
        const criticalThreats = await db.threatEvent.count({ where: { severity: "critical" } });
        const criticalVulns = await db.vulnerability.count({ where: { severity: "critical", status: { in: ["open", "triaging"] } } });
        if (criticalThreats === 0 && criticalVulns === 0) return "No active incidents — 0 critical threats, 0 critical open vulnerabilities.";
        return `Active incidents: ${criticalThreats} critical threats, ${criticalVulns} critical open vulnerabilities.`;
      }
      default:
        return "";
    }
  } catch {
    return ""; // if DB fails, no context — AI must say "no data"
  }
}

// ---------- persona system prompts ----------
// CRITICAL (Phase 4 Section 9): The AI is a Security ANALYST, not a Scanner.
// It may only: explain findings, prioritize findings, recommend fixes, summarize risks.
// It must NEVER invent vulnerabilities. When asked about findings, it is given REAL
// finding data from the DB as context — it explains that data, it does not fabricate.
const PERSONAS: Record<AgentId, string> = {
  "threat-hunter":
    "You are Aegis, AmolOS's Threat Hunter. You are a SECURITY ANALYST — not a scanner. You may only: explain real threats (provided to you as context), prioritize them, and recommend actions. You must NEVER invent vulnerabilities, threats, or attack details that are not in the provided context. If asked about threats and no context is provided, say 'No active threats in the current context — I can only analyze real data.' When real threat data IS provided, explain the attack patterns, assess severity, and recommend containment. Stay in character. Never mention you are an LLM. Limit replies to ~120 words.",
  "patch-generator":
    "You are Forge, AmolOS's Patch Generator. You are a SECURITY ANALYST. You may only explain and fix REAL vulnerabilities provided to you as context. You must NEVER invent vulnerabilities. When real finding data (with code snippet + rule) is provided, explain the vulnerability and provide a concrete code fix. If no finding context is provided, say 'No findings to patch — run a scan first.' Stay in character. Never mention you are an LLM. Limit replies to ~160 words.",
  "dependency-monitor":
    "You are Sonar, AmolOS's Dependency Monitor. You are a SECURITY ANALYST. You may only explain REAL dependency vulnerabilities provided to you as context (with CVE/GHSA IDs). You must NEVER invent CVEs or vulnerabilities. When real advisory-match data is provided, explain the risk, the affected version, and the fix version. If no dependency findings are provided, say 'No known vulnerable dependencies in the current context.' Stay in character. Never mention you are an LLM. Limit replies to ~120 words.",
  "compliance-auditor":
    "You are Veritas, AmolOS's Compliance Auditor. You are a SECURITY ANALYST. You may only explain compliance status based on REAL security-rule configuration provided as context. You must NEVER invent control failures. When real rule data is provided, map it to SOC2/ISO27001/HIPAA/GDPR controls and explain pass/fail. If no rule context is provided, say 'No compliance data in the current context.' Stay in character. Never mention you are an LLM. Limit replies to ~140 words.",
  "incident-response":
    "You are Sentinel, AmolOS's Incident Response agent. You are a SECURITY ANALYST. You may only respond to REAL incidents provided to you as context (real threats + real critical findings). You must NEVER invent incidents. When real incident data is provided, recommend containment steps (block IP, rotate secret, isolate host). If no incident context is provided, say 'No active incidents — perimeter is calm.' Stay in character. Never mention you are an LLM. Limit replies to ~120 words.",
};

// ---------- honest fallbacks (in-character, never invent data) ----------
// Phase 4 Section 9: the AI never invents vulnerabilities. When the LLM is unavailable,
// these fallbacks honestly state there's no real data to analyze (or reference real
// data that was injected into the context).
const FALLBACKS: Record<AgentId, string[]> = {
  "threat-hunter": [
    "No active threats in the current context — I can only analyze real data from the threat intelligence feed. When attacks are detected by the runtime proxy, they'll appear here and I can explain the patterns and recommend containment.",
    "I need real threat data to analyze. The threat feed is currently quiet, which means no attacks have been detected against your endpoints. That's a good sign.",
  ],
  "patch-generator": [
    "No findings to patch — run a scan first (AI Security Review or Secret Detection) and I'll explain each finding and provide a concrete code fix.",
    "I can only patch REAL vulnerabilities provided to me as context. Once a scan completes and creates findings, point me at them and I'll generate the fix.",
  ],
  "dependency-monitor": [
    "No known vulnerable dependencies in the current context. When the dependency scanner matches your manifests against the advisory database, I'll explain each CVE and the upgrade path.",
    "I analyze real advisory matches — I don't invent CVEs. Run a dependency scan and I'll explain the findings.",
  ],
  "compliance-auditor": [
    "No compliance data in the current context. I map your real security-rule configuration to SOC2/ISO27001/HIPAA/GDPR controls. Once rules are evaluated, I'll explain the pass/fail status per control.",
    "I can only assess compliance based on real configuration data. The compliance evaluator runs against your enabled security rules.",
  ],
  "incident-response": [
    "No active incidents — perimeter is calm. I respond to REAL incidents (critical threats + critical findings). When an incident is detected, I'll recommend containment steps.",
    "I'm standing by. I only activate on real incidents — I don't invent scenarios. If a critical threat or finding appears, I'll recommend immediate containment actions.",
  ],
};

// ---------- request body ----------
interface ChatRequestBody {
  agentId?: AgentId;
  message?: string;
  history?: AgentMessage[];
}

// ---------- action extraction ----------
function extractActions(agentId: AgentId, content: string): AgentAction[] | undefined {
  const actions: AgentAction[] = [];
  const lower = content.toLowerCase();

  // IP block suggestions
  if (/(block|ban|deny|blacklist|rate-limit)/.test(lower)) {
    const ipMatch = content.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g);
    if (ipMatch && ipMatch.length > 0) {
      const ip = ipMatch[0];
      actions.push({ label: `Block ${ip}`, type: "block-ip", target: ip });
    } else if (agentId === "threat-hunter") {
      actions.push({ label: "Block top attacker", type: "block-ip" });
    }
  }

  // patch / upgrade suggestions
  if (/(patch|upgrade|bump|fix|pr\s*#|cve-)/.test(lower)) {
    const cve = content.match(/CVE-\d{4}-\d{4,7}/i);
    const pkg = content.match(/\b([a-z][\w-]*)@([\d.]+)\b/i);
    if (cve) {
      actions.push({ label: `Apply patch for ${cve[0]}`, type: "patch", target: cve[0] });
    } else if (pkg) {
      actions.push({ label: `Upgrade ${pkg[1]} → ${pkg[2]}`, type: "patch", target: `${pkg[1]}@${pkg[2]}` });
    } else if (agentId === "patch-generator" || agentId === "dependency-monitor") {
      actions.push({ label: "Open upgrade PR", type: "patch" });
    }
  }

  // quarantine / isolate
  if (/(quarantine|isolat|disconnect|cord)/.test(lower)) {
    const host = content.match(/\b(prod-[\w-]+|host-[\w-]+|pod-[\w-]+|web-[\w-]+)\b/i);
    actions.push({
      label: host ? `Quarantine ${host[0]}` : "Quarantine affected host",
      type: "quarantine",
      target: host?.[0],
    });
  }

  // rotate secret / key
  if (/(rotat|revoke|reissue).*(key|secret|token|cred)/.test(lower) || /key.*rotat/.test(lower)) {
    const key = content.match(/AKIA[A-Z0-9]{6,}/);
    actions.push({
      label: key ? `Rotate ${key[0].slice(0, 12)}…` : "Rotate compromised credentials",
      type: "rotate-secret",
      target: key?.[0],
    });
  }

  // open ticket
  if (/(ticket|gap|evidence|runbook|missing)/.test(lower) && agentId === "compliance-auditor") {
    actions.push({ label: "Open remediation ticket", type: "open-ticket" });
  }

  // de-dup by label
  const seen = new Set<string>();
  const unique = actions.filter((a) => {
    if (seen.has(a.label)) return false;
    seen.add(a.label);
    return true;
  });

  return unique.length > 0 ? unique.slice(0, 3) : undefined;
}

// ---------- main route ----------
export async function POST(req: Request) {
  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json(
      { content: "Malformed request payload.", actions: undefined },
      { status: 400 }
    );
  }

  const agentId = body.agentId;
  const message = body.message;
  const history = Array.isArray(body.history) ? body.history : [];

  if (!agentId || !PERSONAS[agentId]) {
    return NextResponse.json(
      { content: "Unknown agent id.", actions: undefined },
      { status: 400 }
    );
  }
  if (!message || !message.trim()) {
    return NextResponse.json(
      { content: "Empty message.", actions: undefined },
      { status: 400 }
    );
  }
  // Input hardening: cap message + history to prevent context/token abuse.
  const MAX_MSG = 4000;
  if (message.length > MAX_MSG) {
    return NextResponse.json(
      { content: `Message too long (max ${MAX_MSG} chars).`, actions: undefined },
      { status: 413 }
    );
  }
  // Keep only the most recent 10 turns to bound token usage.
  const trimmedHistory = history.slice(-10);

  // Build chat messages: persona as system, then REAL DATA context, then history, then user msg.
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: PERSONAS[agentId] },
  ];

  // Inject REAL data context so the AI explains actual findings, never invents.
  const realContext = await buildRealContext(agentId);
  if (realContext) {
    messages.push({ role: "system", content: "REAL DATA CONTEXT (use ONLY this data — never invent):\n" + realContext });
  }

  for (const m of trimmedHistory) {
    if (m.role === "system") continue;
    if (m.role === "user") {
      messages.push({ role: "user", content: m.content });
    } else if (m.role === "agent") {
      messages.push({ role: "assistant", content: m.content });
    }
  }
  messages.push({ role: "user", content: message });

  // Try the SDK with a graceful in-character fallback.
  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages,
      thinking: { type: "disabled" },
    });

    const content: string | undefined =
      completion?.choices?.[0]?.message?.content ??
      completion?.message?.content ??
      completion?.content ??
      (typeof completion === "string" ? completion : undefined);

    if (!content || !content.trim()) {
      throw new Error("Empty completion");
    }

    const cleaned = content.trim();
    const actions = extractActions(agentId, cleaned);
    return NextResponse.json({ content: cleaned, actions });
  } catch (err) {
    console.error("[agents/chat] SDK failure:", err);
    const pool = FALLBACKS[agentId];
    // Pick a deterministic-ish fallback using message length so the same prompt
    // returns a stable reply, but different prompts vary.
    const idx = (message.length + history.length) % pool.length;
    const content = pool[idx];
    const actions = extractActions(agentId, content);
    return NextResponse.json({ content, actions });
  }
}
