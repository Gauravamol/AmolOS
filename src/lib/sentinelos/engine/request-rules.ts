// Runtime request inspection — REAL rules applied to incoming HTTP requests.
// Used by src/middleware.ts to enforce the Security SDK on SentinelOS itself.
// Every detection here writes a real ThreatEvent row to the DB.
import { detectSqliInValue } from "./sqli";
import { detectXssInValue } from "./xss";
import { detectPathTraversalInValue } from "./path-traversal";

export interface RequestThreat {
  type: "sqli" | "xss" | "path-traversal" | "rce" | "scanning" | "bot" | "rate-limit" | "csrf";
  rule: string;
  severity: "critical" | "high" | "medium" | "low";
  payload: string;
  field?: string;
  blocked: boolean;
}

/** Inspect a single request for attack signatures across query + body + path + headers. */
export function inspectRequest(opts: {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  ip: string;
  userAgent: string;
}): RequestThreat[] {
  const threats: RequestThreat[] = [];
  const { url, method, headers, body = "", userAgent } = opts;

  // Collect all string values to inspect: query params, path, body fields, key headers.
  const fields: { field: string; value: string }[] = [];

  try {
    const u = new URL(url, "http://sentinelos.local");
    u.searchParams.forEach((v, k) => fields.push({ field: `query.${k}`, value: v }));
    // path segments
    for (const seg of u.pathname.split("/")) {
      if (seg) fields.push({ field: "path", value: decodeURIComponent(seg) });
    }
  } catch {
    // ignore
  }

  // body fields (form/json best-effort)
  if (body) {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string") fields.push({ field: `body.${k}`, value: v });
        }
      }
    } catch {
      // form-encoded
      for (const pair of body.split("&")) {
        const [k, v] = pair.split("=");
        if (k && v) fields.push({ field: `body.${decodeURIComponent(k)}`, value: decodeURIComponent(v) });
      }
    }
  }

  // suspicious headers
  for (const h of ["x-forwarded-for", "x-real-ip", "referer", "cookie"]) {
    if (headers[h]) fields.push({ field: `header.${h}`, value: headers[h] });
  }

  // Run detectors on each value.
  for (const { field, value } of fields) {
    const sqli = detectSqliInValue(value);
    if (sqli) threats.push({ type: "sqli", rule: sqli.rule, severity: sqli.severity as any, payload: sqli.payload.slice(0, 500), field, blocked: true });

    const xss = detectXssInValue(value);
    if (xss) threats.push({ type: "xss", rule: xss.rule, severity: xss.severity as any, payload: xss.payload.slice(0, 500), field, blocked: true });

    const pt = detectPathTraversalInValue(value);
    if (pt) threats.push({ type: "path-traversal", rule: pt.rule, severity: pt.severity as any, payload: pt.payload.slice(0, 500), field, blocked: true });

    // RCE-ish payloads
    if (/\$\(.*\)|`.*`|;\s*(?:cat|ls|id|whoami|curl|wget)\s/i.test(value)) {
      threats.push({ type: "rce", rule: "RCE-REQ-01", severity: "critical", payload: value.slice(0, 500), field, blocked: true });
    }

    // scanning signatures
    if (/(?:nmap|masscan|nikto|gobuster|dirbuster|sqlmap|wpscan)/i.test(value) || /\/\.(?:git|env|aws|ssh)/i.test(value)) {
      threats.push({ type: "scanning", rule: "SCAN-REQ-01", severity: "medium", payload: value.slice(0, 500), field, blocked: true });
    }
  }

  // Bot detection via user-agent
  const ua = userAgent.toLowerCase();
  if (ua && (/(?:sqlmap|nikto|nmap|masscan|acunetix|nessus|burp|dirbuster|wpscan|hydra|metasploit|nuclei|censys|zgrab)/i.test(ua))) {
    threats.push({ type: "bot", rule: "BOT-REQ-01", severity: "high", payload: userAgent.slice(0, 300), field: "user-agent", blocked: true });
  } else if (ua && (ua === "" || /(?:curl|wget|python-requests|scrapy|go-http-client|httpclient|libwww|python-urllib|java\/|okhttp)/i.test(ua)) && method === "POST") {
    threats.push({ type: "bot", rule: "BOT-REQ-02", severity: "low", payload: userAgent.slice(0, 300), field: "user-agent", blocked: false });
  }

  // CSRF: state-changing request with a mismatched/missing Origin
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const origin = headers["origin"];
    const host = headers["host"];
    if (!origin) {
      threats.push({ type: "csrf", rule: "CSRF-REQ-01", severity: "medium", payload: `${method} with no Origin header`, field: "origin", blocked: false });
    } else if (host && origin) {
      try {
        const o = new URL(origin);
        if (o.host !== host) {
          threats.push({ type: "csrf", rule: "CSRF-REQ-02", severity: "high", payload: `Origin ${origin} != Host ${host}`, field: "origin", blocked: true });
        }
      } catch {
        // ignore malformed origin
      }
    }
  }

  return threats;
}
