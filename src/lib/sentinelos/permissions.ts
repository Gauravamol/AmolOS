// AmolOS Permission Catalog — the canonical action-based permission system.
//
// Permissions describe ACTIONS, never pages/routes/UI.
// Format: <resource>.<action>
//
// This is the single source of truth. The DB Permission table is seeded from this.
// Roles are configurable in the DB; these are the default system roles + their grants.

export type PermissionAction =
  // Scanning & analysis
  | "scan.create"
  | "scan.view"
  | "scan.delete"
  // Vulnerabilities
  | "vulnerability.view"
  | "vulnerability.update"
  | "vulnerability.delete"
  // Threat intelligence
  | "threat.view"
  | "threat.block_ip"
  | "threat.unblock_ip"
  // Secrets
  | "secret.view"
  | "secret.rotate"
  | "secret.scan"
  // Agents
  | "agent.view"
  | "agent.invoke"
  | "agent.configure"
  // Reports
  | "report.generate"
  | "report.view"
  | "report.export"
  // Organization & team
  | "team.view"
  | "team.invite"
  | "team.remove"
  | "team.update_role"
  // Roles & permissions (admin)
  | "role.create"
  | "role.update"
  | "role.delete"
  | "role.view"
  // Tenant / org management
  | "tenant.manage"
  | "tenant.billing"
  | "tenant.delete"
  | "tenant.settings"
  // Workspaces & projects
  | "workspace.create"
  | "workspace.manage"
  | "project.create"
  | "project.manage"
  | "project.delete"
  // API keys & integrations
  | "apikey.create"
  | "apikey.revoke"
  | "integration.manage"
  // Audit
  | "audit.view"
  | "audit.export"
  // Billing
  | "billing.manage"
  | "billing.view"
  // Super-admin (platform-level)
  | "platform.admin";

export interface PermissionDef {
  action: PermissionAction;
  resource: string;
  description: string;
  category: "security" | "org" | "billing" | "agents" | "reports" | "platform";
  isDangerous?: boolean;
}

export const PERMISSION_CATALOG: PermissionDef[] = [
  // Scanning
  { action: "scan.create", resource: "scan", description: "Run security scans (code review, pentest, secret, dependency)", category: "security" },
  { action: "scan.view", resource: "scan", description: "View scan results and history", category: "security" },
  { action: "scan.delete", resource: "scan", description: "Delete scan records", category: "security", isDangerous: true },
  // Vulnerabilities
  { action: "vulnerability.view", resource: "vulnerability", description: "View vulnerabilities", category: "security" },
  { action: "vulnerability.update", resource: "vulnerability", description: "Update vulnerability status (patch/resolve/accept)", category: "security" },
  { action: "vulnerability.delete", resource: "vulnerability", description: "Delete vulnerabilities", category: "security", isDangerous: true },
  // Threats
  { action: "threat.view", resource: "threat", description: "View threat intelligence feed", category: "security" },
  { action: "threat.block_ip", resource: "threat", description: "Block an IP address", category: "security", isDangerous: true },
  { action: "threat.unblock_ip", resource: "threat", description: "Remove an IP from the blocklist", category: "security", isDangerous: true },
  // Secrets
  { action: "secret.view", resource: "secret", description: "View detected secrets", category: "security" },
  { action: "secret.rotate", resource: "secret", description: "Mark a secret as rotated / revoke", category: "security", isDangerous: true },
  { action: "secret.scan", resource: "secret", description: "Run secret detection scans", category: "security" },
  // Agents
  { action: "agent.view", resource: "agent", description: "View AI security agents", category: "agents" },
  { action: "agent.invoke", resource: "agent", description: "Send messages / trigger agent actions", category: "agents" },
  { action: "agent.configure", resource: "agent", description: "Configure agent settings & autopilot", category: "agents", isDangerous: true },
  // Reports
  { action: "report.generate", resource: "report", description: "Generate security reports", category: "reports" },
  { action: "report.view", resource: "report", description: "View generated reports", category: "reports" },
  { action: "report.export", resource: "report", description: "Export reports (PDF, CSV, JSON)", category: "reports" },
  // Team
  { action: "team.view", resource: "team", description: "View organization members", category: "org" },
  { action: "team.invite", resource: "team", description: "Invite new members to the organization", category: "org" },
  { action: "team.remove", resource: "team", description: "Remove members from the organization", category: "org", isDangerous: true },
  { action: "team.update_role", resource: "team", description: "Change a member's role", category: "org", isDangerous: true },
  // Roles
  { action: "role.create", resource: "role", description: "Create custom roles", category: "org", isDangerous: true },
  { action: "role.update", resource: "role", description: "Modify role permissions", category: "org", isDangerous: true },
  { action: "role.delete", resource: "role", description: "Delete custom roles", category: "org", isDangerous: true },
  { action: "role.view", resource: "role", description: "View roles and permissions", category: "org" },
  // Tenant
  { action: "tenant.manage", resource: "tenant", description: "Manage organization settings", category: "org", isDangerous: true },
  { action: "tenant.billing", resource: "tenant", description: "Manage billing & subscription", category: "billing" },
  { action: "tenant.delete", resource: "tenant", description: "Delete the organization", category: "org", isDangerous: true },
  { action: "tenant.settings", resource: "tenant", description: "Update organization settings", category: "org" },
  // Workspaces & projects
  { action: "workspace.create", resource: "workspace", description: "Create workspaces", category: "org" },
  { action: "workspace.manage", resource: "workspace", description: "Manage workspace settings", category: "org" },
  { action: "project.create", resource: "project", description: "Create projects", category: "org" },
  { action: "project.manage", resource: "project", description: "Manage project settings", category: "org" },
  { action: "project.delete", resource: "project", description: "Delete projects", category: "org", isDangerous: true },
  // API keys & integrations
  { action: "apikey.create", resource: "apikey", description: "Create API keys", category: "org", isDangerous: true },
  { action: "apikey.revoke", resource: "apikey", description: "Revoke API keys", category: "org", isDangerous: true },
  { action: "integration.manage", resource: "integration", description: "Manage Git/SIEM integrations", category: "org", isDangerous: true },
  // Audit
  { action: "audit.view", resource: "audit", description: "View audit logs", category: "org" },
  { action: "audit.export", resource: "audit", description: "Export audit logs", category: "org" },
  // Billing
  { action: "billing.manage", resource: "billing", description: "Manage billing, plans, payment methods", category: "billing", isDangerous: true },
  { action: "billing.view", resource: "billing", description: "View billing history & invoices", category: "billing" },
  // Platform
  { action: "platform.admin", resource: "platform", description: "Super-admin: manage all orgs, platform settings", category: "platform", isDangerous: true },
];

// ============================================================
// System Roles — seeded defaults (configurable afterwards)
// ============================================================

export interface SystemRoleDef {
  slug: string;
  name: string;
  description: string;
  color: string;
  weight: number;
  isDefault?: boolean;
  permissions: PermissionAction[];
}

export const SYSTEM_ROLES: SystemRoleDef[] = [
  {
    slug: "super-admin",
    name: "Super Admin",
    description: "Controls the entire AmolOS platform. Can access all organizations.",
    color: "#ff453a",
    weight: 100,
    permissions: ["platform.admin"],
  },
  {
    slug: "org-owner",
    name: "Organization Owner",
    description: "Full control of the organization, including billing and deletion.",
    color: "#0a84ff",
    weight: 90,
    permissions: [
      "scan.create", "scan.view", "scan.delete",
      "vulnerability.view", "vulnerability.update", "vulnerability.delete",
      "threat.view", "threat.block_ip", "threat.unblock_ip",
      "secret.view", "secret.rotate", "secret.scan",
      "agent.view", "agent.invoke", "agent.configure",
      "report.generate", "report.view", "report.export",
      "team.view", "team.invite", "team.remove", "team.update_role",
      "role.create", "role.update", "role.delete", "role.view",
      "tenant.manage", "tenant.billing", "tenant.delete", "tenant.settings",
      "workspace.create", "workspace.manage",
      "project.create", "project.manage", "project.delete",
      "apikey.create", "apikey.revoke", "integration.manage",
      "audit.view", "audit.export",
      "billing.manage", "billing.view",
    ],
  },
  {
    slug: "security-lead",
    name: "Security Lead",
    description: "Leads security operations. Manages agents, blocks threats, reviews findings.",
    color: "#bf5af2",
    weight: 70,
    permissions: [
      "scan.create", "scan.view",
      "vulnerability.view", "vulnerability.update",
      "threat.view", "threat.block_ip", "threat.unblock_ip",
      "secret.view", "secret.rotate", "secret.scan",
      "agent.view", "agent.invoke", "agent.configure",
      "report.generate", "report.view", "report.export",
      "team.view",
      "role.view",
      "workspace.create", "workspace.manage",
      "project.create", "project.manage",
      "audit.view", "audit.export",
    ],
  },
  {
    slug: "security-analyst",
    name: "Security Analyst",
    description: "Reviews findings, triages threats, generates reports. No destructive actions.",
    color: "#30d158",
    weight: 50,
    permissions: [
      "scan.view",
      "vulnerability.view", "vulnerability.update",
      "threat.view", "threat.block_ip",
      "secret.view",
      "agent.view", "agent.invoke",
      "report.generate", "report.view", "report.export",
      "team.view",
      "role.view",
      "audit.view",
    ],
  },
  {
    slug: "developer",
    name: "Developer",
    description: "Runs scans on their projects, reviews results, reads findings.",
    color: "#0a84ff",
    weight: 30,
    isDefault: true,
    permissions: [
      "scan.create", "scan.view",
      "vulnerability.view",
      "secret.scan",
      "agent.view", "agent.invoke",
      "report.view",
      "team.view",
    ],
  },
  {
    slug: "auditor",
    name: "Auditor",
    description: "Read-only access to findings, reports, and audit logs for compliance review.",
    color: "#8e8e93",
    weight: 20,
    permissions: [
      "scan.view",
      "vulnerability.view",
      "threat.view",
      "secret.view",
      "agent.view",
      "report.view", "report.export",
      "team.view",
      "role.view",
      "audit.view", "audit.export",
      "billing.view",
    ],
  },
  {
    slug: "billing-manager",
    name: "Billing Manager",
    description: "Manages billing and subscription only. No access to security data.",
    color: "#ff9f0a",
    weight: 25,
    permissions: [
      "billing.manage", "billing.view",
      "tenant.billing",
      "team.view",
    ],
  },
];

// Permission → role slug resolution helper (for seeding)
export function rolePermissions(slug: string): PermissionAction[] {
  return SYSTEM_ROLES.find((r) => r.slug === slug)?.permissions || [];
}
