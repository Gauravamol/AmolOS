// Cryptographic weakness detection — real rules.
import type { Finding, VulnerabilityCategory } from "@/lib/sentinelos/types";
import { lineOf, snippet, nextFindingId } from "./index";

const cat: VulnerabilityCategory = "crypto";

export function detectCrypto(code: string): Finding[] {
  const findings: Finding[] = [];

  // Rule 1: weak hash algorithms (MD5, SHA1) for security purposes
  const weakHash = /(?:crypto\.)?(?:createHash|hashlib\.)\s*\(\s*['"](?:md5|sha1)['"]/gi;
  let m: RegExpExecArray | null;
  while ((m = weakHash.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "CRYPTO-001",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "Weak hash algorithm (MD5/SHA1) used. Collisions are trivial. Use SHA-256 or stronger; for passwords use bcrypt/argon2/scrypt.",
      snippet: snippet(code, m.index),
      autofix:
        "For passwords: use bcrypt or argon2.\n  import bcrypt from 'bcrypt';\n  const hash = await bcrypt.hash(password, 12);\nFor integrity: use sha256+.\n  crypto.createHash('sha256').update(data).digest('hex');",
      confidence: 90,
    });
  }

  // Rule 2: MD5/SHA1 referenced as a variable / function name in hashing context
  const md5Var = /\b(?:md5|sha1)\s*\(([^)]+)\)/gi;
  while ((m = md5Var.exec(code)) !== null) {
    if (/password|passwd|secret|token|auth|hash/i.test(m[1])) {
      findings.push({
        id: nextFindingId(),
        rule: "CRYPTO-002",
        category: cat,
        severity: "high",
        line: lineOf(code, m.index),
        message: "MD5/SHA1 called on a sensitive value (password/secret/token). Use a slow password hash.",
        snippet: snippet(code, m.index),
        confidence: 78,
      });
    }
  }

  // Rule 3: hardcoded secret / password string assigned to a variable
  const hardcodedSecret = /\b(?:password|passwd|secret|api[_-]?key|access[_-]?key|private[_-]?key|token)\s*[:=]\s*['"]([A-Za-z0-9+/=_\-]{8,})['"]/gi;
  while ((m = hardcodedSecret.exec(code)) !== null) {
    // skip obvious placeholders
    if (/\$\{|process\.env|<|your_|replace_|example|xxxx|placeholder/i.test(m[1])) continue;
    findings.push({
      id: nextFindingId(),
      rule: "CRYPTO-003",
      category: cat,
      severity: "critical",
      line: lineOf(code, m.index),
      message: "Hardcoded credential in source. Move to environment variables / a secrets manager.",
      snippet: snippet(code, m.index),
      autofix: "Move the secret to an environment variable:\n  const apiKey = process.env.API_KEY;",
      confidence: 85,
    });
  }

  // Rule 4: Math.random used for security-sensitive randomness (tokens, ids, keys)
  const mathRandom = /Math\.random\s*\(\s*\)/g;
  while ((m = mathRandom.exec(code)) !== null) {
    const window = code.slice(Math.max(0, m.index - 120), m.index + 80);
    if (/token|session|id|key|secret|nonce|csrf|password|otp/i.test(window)) {
      findings.push({
        id: nextFindingId(),
        rule: "CRYPTO-004",
        category: cat,
        severity: "high",
        line: lineOf(code, m.index),
        message: "Math.random() used to generate a security-sensitive value. It is NOT cryptographically secure. Use crypto.randomBytes / crypto.randomUUID.",
        snippet: snippet(code, m.index),
        autofix: "import { randomBytes, randomUUID } from 'crypto';\n  const token = randomBytes(32).toString('hex');",
        confidence: 88,
      });
    }
  }

  // Rule 5: TLS reject unauthorized disabled
  const tlsOff = /rejectUnauthorized\s*:\s*false|process\.env\.NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]0['"]/gi;
  while ((m = tlsOff.exec(code)) !== null) {
    findings.push({
      id: nextFindingId(),
      rule: "CRYPTO-005",
      category: cat,
      severity: "high",
      line: lineOf(code, m.index),
      message: "TLS certificate validation disabled. Enables MITM attacks. Never disable in production.",
      snippet: snippet(code, m.index),
      confidence: 92,
    });
  }

  return findings;
}
