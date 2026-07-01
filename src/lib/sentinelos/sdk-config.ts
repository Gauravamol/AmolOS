import type { SdkFeature } from "./types";

/**
 * SentinelOS SDK config generator.
 *
 * Shared by the `/api/sdk/config` route (default export) and the live
 * Security SDK module (toggle-driven). Keeping it here guarantees the
 * exported config string stays in sync with the toggle UI.
 */

export const SDK_VERSION = "2.4.0";

interface ConfigItem {
  featureId: string;
  key: string;
  value: string;
  comment: string;
}

interface ConfigGroup {
  group: string;
  items: ConfigItem[];
}

const GROUPS: ConfigGroup[] = [
  {
    group: "headers",
    items: [
      { featureId: "csp", key: "csp", value: "'strict'", comment: "nonce-based Content-Security Policy" },
      { featureId: "hsts", key: "hsts", value: "{ preload: true, subdomains: true }", comment: "force HTTPS + preload" },
      { featureId: "headers-extra", key: "extra", value: "true", comment: "X-Frame, Referrer, Permissions" },
    ],
  },
  {
    group: "injection",
    items: [
      { featureId: "xss", key: "xss", value: "'sanitize'", comment: "context-aware output sanitization" },
      { featureId: "sqli", key: "sqli", value: "'block'", comment: "AST-aware SQLi detection" },
      { featureId: "sanitization", key: "sanitization", value: "'schema'", comment: "schema-validated inputs" },
    ],
  },
  {
    group: "auth",
    items: [
      { featureId: "csrf", key: "csrf", value: "'double-submit'", comment: "double-submit + signed cookies" },
      { featureId: "auth-hardening", key: "hardening", value: "{ mfa: 'enforce', stuffing: 'block' }", comment: "MFA + credential stuffing defense" },
    ],
  },
  {
    group: "session",
    items: [
      { featureId: "session", key: "rotation", value: "true", comment: "rotating session IDs + timeouts" },
      { featureId: "cookies", key: "cookies", value: "{ secure: true, httpOnly: true, sameSite: 'strict' }", comment: "secure cookie defaults" },
    ],
  },
  {
    group: "rateLimit",
    items: [
      { featureId: "ratelimit", key: "strategy", value: "'token-bucket'", comment: "per IP / user / route" },
    ],
  },
  {
    group: "bot",
    items: [
      { featureId: "bot", key: "bot", value: "{ fingerprint: true, heuristic: true }", comment: "fingerprint + behavior blocking" },
    ],
  },
];

/**
 * Build a `sentinel.config({...})` string from the supplied feature list.
 * Disabled features are rendered as commented lines so the developer can see
 * exactly what they're opting out of.
 */
export function generateSdkConfig(features: SdkFeature[]): string {
  const enabledMap = new Map(features.map((f) => [f.id, f.enabled]));

  const body = GROUPS.map((g) => {
    const lines = g.items.map((it) => {
      const on = enabledMap.get(it.featureId) ?? false;
      const code = `    ${it.key}: ${it.value},`;
      return on ? `${code} // ${it.comment}` : `    // ${it.key}: ${it.value}, // ${it.comment}`;
    });
    return `  ${g.group}: {\n${lines.join("\n")}\n  },`;
  }).join("\n");

  return `import { sentinel } from 'sentinelos'\n\nsentinel.config({\n${body}\n})\n`;
}

/** Framework integration snippets (one-liner per framework). */
export const FRAMEWORK_SNIPPETS: Record<string, string> = {
  "Next.js": `// app/layout.tsx (or middleware.ts)\nimport { sentinel } from 'sentinelos'\nimport config from './sentinel.config'\n\nexport default sentinel(config).wrap((req) => {\n  // your Next.js root layout / middleware\n})`,
  Express: `// server.ts\nimport express from 'express'\nimport { sentinel } from 'sentinelos'\nimport config from './sentinel.config'\n\nconst app = express()\nsentinel(app, config)\n\napp.listen(3000)`,
  Fastify: `// server.ts\nimport Fastify from 'fastify'\nimport { sentinel } from 'sentinelos'\nimport config from './sentinel.config'\n\nconst app = Fastify()\nawait sentinel(app, config).ready()\nawait app.listen({ port: 3000 })`,
  Hono: `// index.ts\nimport { Hono } from 'hono'\nimport { sentinel } from 'sentinelos'\nimport config from './sentinel.config'\n\nconst app = new Hono()\nsentinel(app, config)\n\nexport default app`,
};

/** Radar coverage scores per protection category (0-100). */
export const PROTECTION_RADAR: { category: string; score: number }[] = [
  { category: "CSP", score: 98 },
  { category: "HSTS", score: 99 },
  { category: "CSRF", score: 96 },
  { category: "XSS", score: 95 },
  { category: "SQLi", score: 97 },
  { category: "Rate Limit", score: 93 },
  { category: "Bot Defense", score: 92 },
  { category: "Session", score: 96 },
  { category: "Cookies", score: 99 },
  { category: "Sanitize", score: 94 },
  { category: "Auth Hard.", score: 91 },
  { category: "Headers", score: 98 },
];
