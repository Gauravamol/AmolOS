// SentinelOS reference data — REAL static reference data only.
// No fabricated findings, threats, metrics, tenants, team members, or audit logs.
// Those all come from the database (populated by real runtime activity + scans).

import type { SecurityAgent, SdkFeature, ThreatEvent } from "./types";

// ---------- Security Agent persona metadata (real product definition) ----------
// tasksToday / threatsMitigated / lastAction are NOT here — they're computed from
// the AgentRun table at runtime (see /api/agents/status).
export const AGENTS: SecurityAgent[] = [
  {
    id: "threat-hunter",
    name: "Aegis",
    role: "Threat Hunter",
    status: "active",
    lastAction: "",
    tasksToday: 0,
    threatsMitigated: 0,
    avatar: "from-cyan-400 to-blue-500",
    icon: "Crosshair",
    description:
      "Continuously hunts for indicators of compromise, correlates telemetry across logs, and predicts attack chains before they fire.",
  },
  {
    id: "patch-generator",
    name: "Forge",
    role: "Patch Generator",
    status: "idle",
    lastAction: "",
    tasksToday: 0,
    threatsMitigated: 0,
    avatar: "from-fuchsia-400 to-purple-500",
    icon: "Wrench",
    description:
      "Reads vulnerable code, understands intent, and opens pull requests with verified, test-covered fixes — no copy-paste band-aids.",
  },
  {
    id: "dependency-monitor",
    name: "Sonar",
    role: "Dependency Monitor",
    status: "active",
    lastAction: "",
    tasksToday: 0,
    threatsMitigated: 0,
    avatar: "from-emerald-400 to-teal-500",
    icon: "Package",
    description:
      "Watches your dependency graph 24/7, evaluates advisories against your actual usage, and opens upgrade PRs the moment a real risk appears.",
  },
  {
    id: "compliance-auditor",
    name: "Veritas",
    role: "Compliance Auditor",
    status: "idle",
    lastAction: "",
    tasksToday: 0,
    threatsMitigated: 0,
    avatar: "from-amber-400 to-orange-500",
    icon: "ShieldCheck",
    description:
      "Maps your configuration and code to SOC 2, ISO 27001, HIPAA and GDPR controls, collecting evidence continuously so audits are a non-event.",
  },
  {
    id: "incident-response",
    name: "Sentinel",
    role: "Incident Response",
    status: "active",
    lastAction: "",
    tasksToday: 0,
    threatsMitigated: 0,
    avatar: "from-red-400 to-rose-500",
    icon: "Siren",
    description:
      "When an incident is confirmed, takes containment in seconds: isolate hosts, revoke credentials, page humans, and write the postmortem draft.",
  },
];

// ---------- SDK feature catalog (real product definition) ----------
export const SDK_FEATURES: SdkFeature[] = [
  { id: "csp", name: "Content-Security Policy", description: "Strict, nonce-based CSP with report-only rollout.", enabled: true, category: "headers", icon: "FileLock2" },
  { id: "hsts", name: "HSTS", description: "Force HTTPS with preload & subdomains.", enabled: true, category: "headers", icon: "Lock" },
  { id: "csrf", name: "CSRF Protection", description: "Origin validation on state-changing requests.", enabled: true, category: "auth", icon: "KeyRound" },
  { id: "xss", name: "XSS Filtering", description: "Context-aware payload detection & blocking.", enabled: true, category: "injection", icon: "ShieldAlert" },
  { id: "sqli", name: "SQL Injection Detection", description: "Pattern-based SQLi detection in request inputs.", enabled: true, category: "injection", icon: "Database" },
  { id: "ratelimit", name: "Rate Limiting", description: "Token bucket per IP / route-class.", enabled: true, category: "rate-limit", icon: "Gauge" },
  { id: "bot", name: "Bot Protection", description: "Known-tool user-agent blocking.", enabled: true, category: "bot", icon: "Bot" },
  { id: "session", name: "Session Security", description: "Rotating IDs, absolute + idle timeout.", enabled: true, category: "session", icon: "Clock" },
  { id: "cookies", name: "Cookie Security", description: "Secure, HttpOnly, SameSite=strict by default.", enabled: true, category: "session", icon: "Cookie" },
  { id: "sanitization", name: "Input Sanitization", description: "Schema-validated, type-coerced inputs.", enabled: true, category: "injection", icon: "Filter" },
  { id: "auth-hardening", name: "Auth Hardening", description: "MFA enforcement, credential stuffing defense.", enabled: false, category: "auth", icon: "Fingerprint" },
  { id: "headers-extra", name: "Security Headers", description: "X-Frame, Referrer-Policy, Permissions-Policy.", enabled: true, category: "headers", icon: "Heading" },
];

// ---------- Reference enum maps (real) ----------
export const THREAT_TYPE_LABEL: Record<ThreatEvent["type"], string> = {
  sqli: "SQL Injection",
  xss: "Cross-Site Scripting",
  bruteforce: "Brute Force",
  ddos: "DDoS",
  "path-traversal": "Path Traversal",
  bot: "Bot Traffic",
  csrf: "CSRF",
  rce: "Remote Code Exec",
  scanning: "Port Scanning",
  "rate-limit": "Rate Limit",
};

export const SEVERITY_META: Record<string, { color: string; label: string }> = {
  critical: { color: "accent-red", label: "Critical" },
  high: { color: "accent-amber", label: "High" },
  medium: { color: "accent-amber", label: "Medium" },
  low: { color: "accent-cyan", label: "Low" },
  info: { color: "accent-violet", label: "Info" },
};

// ---------- Compliance framework definitions (real control mapping) ----------
// These are the REAL control mappings used by the compliance evaluator.
// Pass/fail is computed at runtime from enabled SecurityRule rows.
export const COMPLIANCE_FRAMEWORKS = [
  { id: "soc2", name: "SOC 2 Type II", short: "SOC2", controls: ["csp", "hsts", "x-frame-options", "x-content-type-options", "rate-limiting", "sqli-detection", "xss-detection"], nextAudit: "2025-09-14" },
  { id: "iso27001", name: "ISO 27001:2022", short: "ISO", controls: ["csp", "hsts", "x-content-type-options", "bot-detection", "rate-limiting"], nextAudit: "2025-11-02" },
  { id: "hipaa", name: "HIPAA Security Rule", short: "HIPAA", controls: ["rate-limiting", "sqli-detection", "xss-detection", "csrf-protection"], nextAudit: "2026-01-20" },
  { id: "gdpr", name: "GDPR", short: "GDPR", controls: ["csp", "referrer-policy", "x-content-type-options"], nextAudit: "2025-10-30" },
  { id: "pci", name: "PCI DSS v4.0", short: "PCI", controls: ["csp", "hsts", "rate-limiting", "sqli-detection", "xss-detection", "path-traversal-detection", "csrf-protection"], nextAudit: "2025-08-05" },
] as const;

// NOTE: The following have been REMOVED because they were fabricated:
//   VULNERABILITIES, DEPENDENCIES, COMPLIANCE (counts), TENANTS, TEAM, AUDIT_LOGS,
//   GEO_NODES, PENTEST_VECTORS, makeThreat(), seedThreats(), ATTACK_PAYLOADS.
// All of these now come from the database via the repo layer + real APIs.
