// SSRF detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "ssrf";

export function detectSsrf(code: string): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: fetch/axios/http.get with a URL built from request input
  const ssrfFetch = /(?:fetch|axios(?:\.\w+)?|got|request|http\.get|https\.get|undici|node-fetch)\s*\(\s*(?:[`'"])[^`'"]*(?:\$\{|req\.|request\.|body\.|params\.|query\.|input\.)/gi;
  let m: RegExpExecArray | null;
  while ((m = ssrfFetch.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "SSRF-001",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message:
        "Outbound HTTP request URL is derived from request input. This is an SSRF vector — an attacker can target internal services (169.254.169.254, localhost, internal IPs). Validate/allowlist the host.",
      snippet: snippet(code, m.index),
      autofix:
        "Validate the URL host against an allowlist and block private ranges:\n  const u = new URL(url);\n  if (!ALLOWED_HOSTS.has(u.hostname)) throw new Error('blocked');\n  // block private IPs: 10.x, 172.16-31.x, 192.168.x, 127.x, 169.254.x",
      confidence: 82,
    });
  }

  // Rule 2: image/media proxy that accepts a URL param
  const proxy = /(?:proxy|fetch|download|render)\w*\s*\(\s*(?:req|request|ctx)\.(?:query|params|body)\.\w*(?:url|href|src|image|media)\w*/gi;
  while ((m = proxy.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "SSRF-002",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "Proxy/download function invoked with a URL from request input. High SSRF risk.",
      snippet: snippet(code, m.index),
      confidence: 76,
    });
  }

  // Rule 3: DNS rebinding risk — resolve() then connect with different host
  const dnsRebind = /dns\.resolve|lookup\s*\(\s*[^)]+\)\s*\.then|getaddrinfo/gi;
  while ((m = dnsRebind.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "SSRF-003",
      category: cat,
      severity: "medium",
      line: lineOf(code, m.index),
      message: "Manual DNS resolution before a request. Susceptible to DNS rebinding. Pin the resolved IP or use a library that validates post-resolution.",
      snippet: snippet(code, m.index),
      confidence: 60,
    });
  }

  return findings;
}
