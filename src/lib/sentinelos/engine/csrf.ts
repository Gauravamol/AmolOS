// CSRF detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "csrf";

export function detectCsrf(code: string): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: state-changing route (POST/PUT/DELETE/PATCH) handler with no CSRF check
  // Look for route handlers that mutate state without referencing csrf token.
  const handlerBlocks = /(?:export\s+async\s+function\s+(?:POST|PUT|DELETE|PATCH)|app\.(?:post|put|delete|patch)\s*\(|router\.(?:post|put|delete|patch)\s*\()/gi;
  let m: RegExpExecArray | null;
  while ((m = handlerBlocks.exec(code)) !== null) {
    // Grab a window of the next ~400 chars to check for csrf usage
    const window = code.slice(m.index, m.index + 500);
    if (!/csrf|xsrf|sameSite|originCheck|checkOrigin|x-csrf-token/i.test(window)) {
      findings.push({
        id: nextFindingId(),
        rule: "CSRF-001",
        category: cat,
        severity: "medium",
        line: lineOf(code, m.index),
        message:
          "State-changing route handler has no visible CSRF protection (no csrf token check, SameSite cookie, or origin validation).",
        snippet: snippet(code, m.index),
        autofix:
          "Add CSRF protection — either:\n  1. Double-submit cookie token, OR\n  2. Set cookies SameSite=Lax/Strict, OR\n  3. Validate Origin/Referer header on mutations:\n     if (req.headers.get('origin') !== ALLOWED_ORIGIN) return new Response('forbidden', { status: 403 });",
        confidence: 70,
      });
    }
  }

  return findings;
}
