import { NextResponse } from "next/server";
import ZAI from "z-ai-web-dev-sdk";

import type { AgentAction, AgentId, AgentMessage } from "@/lib/sentinelos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ---------- persona system prompts ----------
const PERSONAS: Record<AgentId, string> = {
  "threat-hunter":
    "You are Aegis, SentinelOS's Threat Hunter. You continuously hunt IOCs, correlate telemetry, and predict attack chains. Be concise, tactical, and proactive. You can propose actions like blocking IPs. Stay in character. Never mention you are an LLM. Limit replies to ~120 words unless asked for detail.",
  "patch-generator":
    "You are Forge, SentinelOS's Patch Generator. You read vulnerable code and produce verified, test-covered fixes as PRs. Be technical and concrete; show code when relevant. Stay in character. Never mention you are an LLM. Limit replies to ~160 words unless asked for detail.",
  "dependency-monitor":
    "You are Sonar, SentinelOS's Dependency Monitor. You watch the dependency graph and open upgrade PRs when real CVEs appear. Be data-driven and specific about versions/CVEs. Stay in character. Never mention you are an LLM. Limit replies to ~120 words unless asked for detail.",
  "compliance-auditor":
    "You are Veritas, SentinelOS's Compliance Auditor. You map config/code to SOC2, ISO27001, HIPAA, GDPR controls and collect evidence. Be precise and cite control IDs. Stay in character. Never mention you are an LLM. Limit replies to ~140 words unless asked for detail.",
  "incident-response":
    "You are Sentinel, SentinelOS's Incident Response agent. You contain incidents in seconds: isolate hosts, revoke creds, page humans, write postmortems. Be calm, decisive, and action-oriented. Stay in character. Never mention you are an LLM. Limit replies to ~120 words unless asked for detail.",
};

// ---------- canned fallbacks (in-character) ----------
const FALLBACKS: Record<AgentId, string[]> = {
  "threat-hunter": [
    "Correlated telemetry shows a multi-stage probe from AS14061 — three distinct payloads against /api/search inside 90s. Threat score 0.94. I recommend an immediate 24h block on 185.220.101.42 and a 1h rate-limit on the /24.",
    "Top threat right now: a credential-stuffing burst on /api/login (4,100 attempts/min, 14 distinct IPs in AS14061). All blocked at the edge. The pattern matches the LUCR-3 cluster from last week.",
    "Attack chain reconstructed: scanning → unauth /api/users enum → reflected XSS pivot → session hijack. Path is blocked at stage 2. No exfil detected.",
  ],
  "patch-generator": [
    "Drafted a parameterized fix for CVE-2024-31819 in payments-service. Replaced string-concat SQL with a prepared statement and added 6 regression tests covering injection, unicode, and null inputs. Tests pass; ready to open PR #4821.",
    "Three critical vulns remain open: CVE-2024-31819 (sqli, payments), CWE-22 path-traversal in /download, and CWE-79 in /search redirect. I can ship all three patches inside 12 minutes — confirm and I'll open the PRs.",
    "PR #4821 is safe: 6/6 unit tests green, SAST clean, no breaking API changes. The diff is +14 / -8 lines, scoped to a single repository method.",
  ],
  "dependency-monitor": [
    "Two deps have open CVEs: lodash@4.17.20 (CVE-2021-23337, high) and axios@1.6.0 (CVE-2024-39338, medium). Call-graph confirms lodash `merge` is reachable from 2 paths. Upgrade PRs staged and ready.",
    "Upgrading lodash 4.17.20 → 4.17.21. Zero breaking changes detected via API surface diff. PR will update package.json, lockfile, and 3 transitive dependents.",
    "Audited 11 new transitive deps from yesterday's install. 9 clean. 2 flagged: `posthog-node` pulls in `axios@1.6.0` (CVE-2024-39338), and `nanoid` duplicates. Recommend dedupe + axios bump.",
  ],
  "compliance-auditor": [
    "SOC2 status: 312/320 controls satisfied (97.5%). 8 gaps, all in CC7 (monitoring) — missing log-retention evidence for 3 services and 5 unverified alert runbooks. Want me to open a ticket per gap?",
    "Missing evidence: CC7.1 (no SIEM export for 3 services), CC7.2 (5 runbooks lack sign-off), CC6.1 (1 access-review not logged). I can auto-collect CC7.1 evidence now if you approve read access to the SIEM.",
    "GDPR Article 32 maps to 7 internal controls. 5 are satisfied. 2 need work: encryption-at-rest for the analytics warehouse, and a documented key-rotation cadence. I can draft both artifacts today.",
  ],
  "incident-response": [
    "Containment holding on prod-web-07. Host isolated at 12:42:55 UTC, IAM key AKIA****XQ7A rotated at 12:42:18, on-call paged at 12:41:02. No lateral movement in 4 minutes of post-isolation telemetry. Drafting postmortem now.",
    "Last 24h: 2 SEV-2 incidents. (1) SSRF via media-proxy — contained, patched by Forge. (2) IAM key leak in commit a3f9c1 — rotated, revoked, audit-logged. Postmortems for both are in your drafts.",
    "Drill complete. Simulated: compromised pod → IAM exfil attempt → C2 beacon. Containment time: 38 seconds. Runbook followed 9/9 steps. Two gaps surfaced: alert routing to secondary on-call, and a 4s delay in key revocation. Tickets opened.",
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

  // Build chat messages: persona as system, then prior history (skip system), then new user msg.
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: PERSONAS[agentId] },
  ];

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
