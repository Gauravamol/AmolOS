// AmolOS shared types — the contract used across all modules & APIs

export type ModuleId =
  | "overview"
  | "sdk"
  | "reviewer"
  | "threats"
  | "pentest"
  | "secrets"
  | "agents"
  | "enterprise"
  | "soc";

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type RiskScore = number; // 0-100

export interface SecurityScore {
  overall: number;
  posture: "A+" | "A" | "B" | "C" | "D" | "F";
  trend: number; // delta vs last week
  breakdown: {
    label: string;
    score: number;
    weight: number;
  }[];
}

export interface Vulnerability {
  id: string;
  title: string;
  category: VulnerabilityCategory;
  severity: Severity;
  cvss: number;
  status: "open" | "patching" | "resolved" | "accepted";
  file?: string;
  line?: number;
  cwe?: string;
  detectedAt: string;
  projectId: string;
}

export type VulnerabilityCategory =
  | "sqli"
  | "xss"
  | "ssrf"
  | "csrf"
  | "rce"
  | "secret-leak"
  | "insecure-dep"
  | "misconfig"
  | "auth"
  | "crypto";

export interface ThreatEvent {
  id: string;
  type: "sqli" | "xss" | "bruteforce" | "ddos" | "path-traversal" | "bot" | "csrf" | "rce" | "scanning";
  sourceIp: string;
  sourceCountry: string;
  countryCode: string;
  target: string;
  severity: Severity;
  blocked: boolean;
  timestamp: number;
  payload?: string;
  lat: number;
  lng: number;
}

export interface GeoNode {
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
  attacks: number;
  topType: ThreatEvent["type"];
}

export interface AttackTrend {
  t: string; // ISO time bucket
  blocked: number;
  allowed: number;
  critical: number;
}

export interface Finding {
  id: string;
  rule: string;
  category: VulnerabilityCategory;
  severity: Severity;
  line: number;
  message: string;
  snippet?: string;
  autofix?: string;
  confidence: number;
}

export interface CodeReviewResult {
  riskScore: number;
  language: string;
  summary: string;
  findings: Finding[];
  fixesApplied: number;
  securedCode?: string;
}

export interface SecretFinding {
  id: string;
  type: "aws" | "gcp" | "azure" | "github" | "stripe" | "private-key" | "jwt" | "database-url" | "api-key" | "token";
  value: string; // masked
  file: string;
  line: number;
  severity: Severity;
  provider: string;
  rotated: boolean;
}

export interface PentestRun {
  id: string;
  target: string;
  vectors: PentestVector[];
  status: "running" | "complete" | "queued" | "failed";
  startedAt: string;
  score: number;
  report?: PentestReport;
}

export interface PentestVector {
  id: string;
  name: string;
  category: "xss" | "sqli" | "csrf" | "path-traversal" | "bruteforce" | "api-abuse";
  status: "pass" | "fail" | "blocked" | "running";
  detail: string;
  payload?: string;
}

export interface PentestReport {
  executive: string;
  coverage: number;
  criticalFindings: number;
  remediation: string[];
}

export type AgentId = "threat-hunter" | "patch-generator" | "dependency-monitor" | "compliance-auditor" | "incident-response";

export interface SecurityAgent {
  id: AgentId;
  name: string;
  role: string;
  status: "active" | "idle" | "investigating" | "blocked";
  lastAction: string;
  tasksToday: number;
  threatsMitigated: number;
  avatar: string; // gradient class
  icon: string; // lucide name
  description: string;
}

export interface AgentMessage {
  id: string;
  role: "agent" | "user" | "system";
  agentId?: AgentId;
  content: string;
  timestamp: number;
  actions?: AgentAction[];
}

export interface AgentAction {
  label: string;
  type: "block-ip" | "patch" | "quarantine" | "alert" | "rotate-secret" | "open-ticket";
  target?: string;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  resource: string;
  ip: string;
  timestamp: number;
  result: "success" | "denied" | "error";
}

export interface Tenant {
  id: string;
  name: string;
  plan: "free" | "team" | "business" | "enterprise";
  seats: number;
  usedSeats: number;
  projects: number;
  score: number;
  region: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "analyst" | "developer" | "viewer";
  status: "active" | "invited" | "suspended";
  lastActive: string;
  mfa: boolean;
}

export interface ComplianceFramework {
  id: string;
  name: string;
  short: string;
  controls: number;
  passed: number;
  status: "compliant" | "warning" | "non-compliant";
  nextAudit: string;
}

export interface Dependency {
  name: string;
  version: string;
  latest: string;
  vulns: number;
  severity: Severity;
  license: string;
  outdated: boolean;
}

export type SdkFeatureCategory =
  | "headers"
  | "injection"
  | "auth"
  | "session"
  | "rate-limit"
  | "bot";

export interface SdkFeature {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  category: SdkFeatureCategory;
  icon: string; // lucide icon name
}
