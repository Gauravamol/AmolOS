// Auth weakness detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "auth";

export function detectAuth(code: string): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: plaintext password comparison
  const plainCompare = /(?:password|passwd|pwd)\s*(?:===?|!==?)\s*[^;]+/gi;
  let m: RegExpExecArray | null;
  while ((m = plainCompare.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "AUTH-001",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "Plaintext password comparison. Passwords must be hashed (bcrypt/argon2) and compared with a constant-time function.",
      snippet: snippet(code, m.index),
      autofix: "import bcrypt from 'bcrypt';\n  const ok = await bcrypt.compare(inputPassword, storedHash);",
      confidence: 85,
    });
  }

  // Rule 2: JWT alg=none or verify with no secret
  const jwtNone = /algorithm\s*:\s*['"]none['"]|algorithms?\s*:\s*\[\s*['"]none['"]\s*\]|jwt\.verify\s*\([^,)]+\)\s*(?!.*secret|.*key)/gi;
  while ((m = jwtNone.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "AUTH-002",
      category: cat,
      severity: "critical",
      line: lineOf(code, m.index),
      message: "JWT verification with 'none' algorithm or missing secret. Allows token forgery.",
      snippet: snippet(code, m.index),
      confidence: 90,
    });
  }

  // Rule 3: session fixation — session id not rotated after login
  if (/login|signIn|authenticate/i.test(code) && /req\.session/i.test(code)) {
    if (!/regenerate|rotate|destroy/i.test(code)) {
      const idx = code.search(/req\.session\s*\./i);
      if (idx !== -1) {
        findings.push({
          id: nextFindingId(),
          rule: "AUTH-003",
          category: cat,
          severity: "medium",
          line: lineOf(code, idx),
          message: "Session ID is not regenerated after login. Session fixation risk.",
          snippet: snippet(code, idx),
          autofix: "Regenerate the session after successful authentication:\n  req.session.regenerate(() => { req.session.userId = user.id; })",
          confidence: 65,
        });
      }
    }
  }

  // Rule 4: no rate limit on auth endpoints
  if (/\/(?:login|signin|auth|reset|register|api\/auth)/i.test(code)) {
    const window = code;
    if (!/rateLimit|rate-limit|throttle|limiter|bruteForce/i.test(window)) {
      const idx = code.search(/\/(?:login|signin|auth|reset|register|api\/auth)/i);
      if (idx !== -1) {
        findings.push({
          id: nextFindingId(),
          rule: "AUTH-004",
          category: cat,
          severity: "medium",
          line: lineOf(code, idx),
          message: "Authentication endpoint has no visible rate limiting. Brute-force / credential-stuffing risk.",
          snippet: snippet(code, idx),
          confidence: 60,
        });
      }
    }
  }

  return findings;
}
