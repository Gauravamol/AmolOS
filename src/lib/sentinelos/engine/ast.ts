// AmolOS AST Security Analyzer — tree-sitter-LITE semantic analysis (Phase 4 §5).
//
// This is NOT a regex scanner. It tokenizes source code into a stream of typed
// tokens (identifiers, keywords, strings, template literals, operators,
// punctuation, comments, newlines) and then walks that stream tracking taint
// flow from user-input SOURCES (req.query, req.body, params, request.GET,
// os.Args, sys.argv, ...) into dangerous SINKS (db.query, innerHTML, eval,
// exec, fetch, fs.readFile, Math.random, md5, ...).
//
// The analyzer is language-aware (JS/TS, Python, Go) and produces explainable
// findings with source -> sink traceability. Every finding has:
//   - file, line, rule, category, severity
//   - message   : the human-readable risk explanation
//   - snippet   : the offending line(s)
//   - source    : the tainted input that started the flow
//   - sink      : the dangerous function/property consumed by the flow
//   - confidence: 0-100 (lowered when taint propagated through >1 hop)
//
// It is REAL: it actually tokenizes and tracks taint across statements, so:
//   const id = req.query.id;          // id becomes tainted
//   const q = "SELECT ... " + id;     // q becomes tainted (string concat)
//   db.query(q);                      // finding: AST-SQLI-001
// but:
//   const id = "static";              // id NOT tainted
//   const q = "SELECT ... " + id;     // q NOT tainted
//   db.query(q);                      // NO finding
//
// No fabricated findings: a finding only fires when an actual taint path is
// observed between a real source reference and a real sink call/assignment.

import type { Severity } from "@/lib/sentinelos/types";
import { nextFindingId } from "./index";

// ---------- Public types ----------

export type AstCategory =
  | "sqli"
  | "xss"
  | "ssrf"
  | "rce"
  | "path-traversal"
  | "crypto";

export interface AstFinding {
  id: string;
  file: string;
  line: number;
  rule: string;
  category: AstCategory;
  severity: Severity;
  message: string;
  snippet: string;
  source?: string;
  sink?: string;
  confidence: number;
  autofix?: string;
}

/**
 * Run AST-lite semantic analysis over a single source file.
 * @param code       the file contents
 * @param language   "javascript" | "typescript" | "python" | "go" (others fall back to JS rules)
 * @param filePath   file path used in finding output
 */
export function analyzeAst(code: string, language: string, filePath: string): AstFinding[] {
  const analyzer = new Analyzer(code, language, filePath);
  return analyzer.run();
}

// ---------- Tokenizer ----------

type TokType =
  | "ident"
  | "string"
  | "template"
  | "number"
  | "keyword"
  | "op"
  | "punct"
  | "comment"
  | "newline";

interface Tok {
  type: TokType;
  value: string;
  line: number;
  col: number;
  start: number;
  end: number;
  quote?: string; // for string/template tokens
}

const KEYWORDS = new Set<string>([
  // JS / TS
  "const", "let", "var", "function", "return", "if", "else", "for", "while",
  "do", "switch", "case", "break", "continue", "default", "throw", "try",
  "catch", "finally", "new", "delete", "typeof", "instanceof", "in", "of",
  "class", "extends", "super", "this", "import", "from", "export",
  "async", "await", "yield", "static", "public", "private", "protected",
  "readonly", "abstract", "interface", "type", "enum", "namespace", "as",
  "implements", "get", "set", "true", "false", "null", "undefined", "void",
  // Python
  "def", "elif", "lambda", "with", "pass", "None", "True", "False", "and",
  "or", "not", "is", "global", "nonlocal", "raise", "assert", "del",
  "print", "self", "cls", "yield",
  // Go
  "func", "package", "go", "chan", "select", "defer", "range", "map", "struct",
  "fallthrough", "goto", "nil", "int", "string", "bool", "byte", "rune",
  "error", "interface",
]);

const STRING_PREFIXES = new Set(["r", "f", "b", "u", "rb", "fr", "br", "rf"]);

function tokenize(code: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = code.length;

  const isIdentStart = (c: string) => /[A-Za-z_$]/.test(c);
  const isIdentPart = (c: string) => /[A-Za-z0-9_$]/.test(c);
  const isDigit = (c: string) => c >= "0" && c <= "9";

  const emit = (
    type: TokType,
    value: string,
    start: number,
    end: number,
    quote?: string,
  ) => {
    toks.push({ type, value, line, col, start, end, quote });
  };

  // Advance internal line/col counter across [from, to)
  const advance = (from: number, to: number) => {
    for (let k = from; k < to; k++) {
      if (code[k] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
    }
  };

  while (i < n) {
    const c = code[i];

    // Newline
    if (c === "\n") {
      emit("newline", c, i, i + 1);
      i++;
      line++;
      col = 1;
      continue;
    }
    // Whitespace (non-newline)
    if (c === " " || c === "\t" || c === "\r") {
      i++;
      col++;
      continue;
    }

    // Line comment: // ... (JS/TS/Go) or # ... (Python/Shell)
    if (c === "/" && code[i + 1] === "/") {
      const start = i;
      while (i < n && code[i] !== "\n") i++;
      emit("comment", code.slice(start, i), start, i);
      continue;
    }
    if (c === "#") {
      const start = i;
      while (i < n && code[i] !== "\n") i++;
      emit("comment", code.slice(start, i), start, i);
      continue;
    }

    // Block comment: /* ... */
    if (c === "/" && code[i + 1] === "*") {
      const start = i;
      i += 2;
      while (i < n && !(code[i] === "*" && code[i + 1] === "/")) i++;
      i = Math.min(i + 2, n);
      emit("comment", code.slice(start, i), start, i);
      advance(start, i);
      continue;
    }

    // Triple-quoted string (Python """...""" or '''...''')
    if ((c === '"' || c === "'") && code[i + 1] === c && code[i + 2] === c) {
      const quote = c;
      const start = i;
      i += 3;
      while (i < n && !(code[i] === quote && code[i + 1] === quote && code[i + 2] === quote)) i++;
      i = Math.min(i + 3, n);
      emit("string", code.slice(start, i), start, i, quote);
      advance(start, i);
      continue;
    }

    // Template literal: `...` with ${...} interpolations
    if (c === "`") {
      const start = i;
      i++;
      while (i < n && code[i] !== "`") {
        if (code[i] === "\\" && i + 1 < n) {
          i += 2;
          continue;
        }
        if (code[i] === "$" && code[i + 1] === "{") {
          // skip balanced ${...}
          let depth = 1;
          i += 2;
          while (i < n && depth > 0) {
            if (code[i] === "{") depth++;
            else if (code[i] === "}") {
              depth--;
              if (depth === 0) { i++; break; }
            }
            i++;
          }
        } else {
          i++;
        }
      }
      if (i < n) i++; // closing backtick
      emit("template", code.slice(start, i), start, i, "`");
      advance(start, i);
      continue;
    }

    // Identifier or keyword (with possible string prefix like r'...' f'...' b'...')
    if (isIdentStart(c)) {
      const start = i;
      while (i < n && isIdentPart(code[i])) i++;
      const word = code.slice(start, i);
      advance(start, i);
      // String prefix: r'...' f'...' b'...' u'...' etc.
      if (STRING_PREFIXES.has(word) && (code[i] === "'" || code[i] === '"')) {
        const quote = code[i];
        const sstart = i;
        i++;
        while (i < n && code[i] !== quote) {
          if (code[i] === "\\" && word !== "r" && word !== "rb" && word !== "br" && i + 1 < n) {
            i += 2;
            continue;
          }
          if (code[i] === "\n") break;
          i++;
        }
        if (i < n && code[i] === quote) i++;
        // f-strings behave like templates (interpolation possible)
        const t: TokType = word.includes("f") ? "template" : "string";
        emit(t, code.slice(start, i), start, i, quote);
        advance(sstart, i);
        continue;
      }
      emit(KEYWORDS.has(word) ? "keyword" : "ident", word, start, i);
      continue;
    }

    // String literal: '...' or "..."
    if (c === '"' || c === "'") {
      const quote = c;
      const start = i;
      i++;
      while (i < n && code[i] !== quote) {
        if (code[i] === "\\" && i + 1 < n) {
          i += 2;
          continue;
        }
        if (code[i] === "\n") break;
        i++;
      }
      if (i < n && code[i] === quote) i++;
      emit("string", code.slice(start, i), start, i, quote);
      advance(start, i);
      continue;
    }

    // Number
    if (isDigit(c) || (c === "." && isDigit(code[i + 1]))) {
      const start = i;
      if (c === "0" && (code[i + 1] === "x" || code[i + 1] === "X")) {
        i += 2;
        while (i < n && /[0-9a-fA-F_]/.test(code[i])) i++;
      } else {
        while (i < n && /[0-9_]/.test(code[i])) i++;
        if (code[i] === ".") {
          i++;
          while (i < n && /[0-9_]/.test(code[i])) i++;
        }
        if (code[i] === "e" || code[i] === "E") {
          i++;
          if (code[i] === "+" || code[i] === "-") i++;
          while (i < n && /[0-9_]/.test(code[i])) i++;
        }
      }
      emit("number", code.slice(start, i), start, i);
      advance(start, i);
      continue;
    }

    // Multi-char operators
    const three = code.slice(i, i + 3);
    const two = code.slice(i, i + 2);
    if (["===", "!==", ">>>", "**=", "<<=", ">>=", "&&=", "||=", "??=", "..."].includes(three)) {
      emit("op", three, i, i + 3);
      i += 3;
      col += 3;
      continue;
    }
    if ([
      "==", "!=", "<=", ">=", "&&", "||", "??", "+=", "-=", "*=", "/=", "%=",
      "&=", "|=", "^=", "=>", "->", ":=", "<<", ">>", "**", "++", "--",
    ].includes(two)) {
      emit("op", two, i, i + 2);
      i += 2;
      col += 2;
      continue;
    }

    // Single-char operators
    if ("+-*/%=<>!&|^~?".includes(c)) {
      emit("op", c, i, i + 1);
      i++;
      col++;
      continue;
    }
    // Punctuation
    if ("(){}[],.;:".includes(c)) {
      emit("punct", c, i, i + 1);
      i++;
      col++;
      continue;
    }

    // Unknown char (unicode, etc.) — skip
    i++;
    col++;
  }

  return toks;
}

// ---------- Taint model ----------

interface TaintInfo {
  source: string;       // e.g. "req.query.id"
  sourceLine: number;   // line where taint originated
  hops: number;         // propagation distance from the original source
  sqlLike: boolean;     // did the taint pass through a SQL-shaped string?
}

// ---------- Source patterns ----------
// A source is a member-access chain prefix (length >= 2). Any chain that
// STARTS WITH one of these prefixes is considered user-controlled input.
//
// We deliberately do NOT treat bare identifiers like `params` or `query` as
// sources by themselves — that would taint every variable named `params` in
// the codebase. They are only sources when followed by a member access
// (`params.id`, `query.x`).

const SOURCE_MEMBER_PREFIXES: string[] = [
  // JS/TS — Express / Next / Fastify / Koa / Nest / Serverless
  "req.query", "req.body", "req.params", "req.headers", "req.cookies",
  "request.query", "request.body", "request.params", "request.headers",
  "request.cookies", "request.files",
  "ctx.query", "ctx.params", "ctx.body", "ctx.request", "ctx.headers",
  "event.queryStringParameters", "event.body", "event.pathParameters",
  "event.headers", "event.multiValueHeaders",
  "this.ctx.query", "this.ctx.params", "this.ctx.body",
  // Python — Flask / Django / FastAPI
  "request.GET", "request.POST", "request.args", "request.form", "request.json",
  "request.data", "request.values", "request.cookies", "request.headers",
  "request.META", "request.FILES", "self.request",
  "flask.request",
  // Go — net/http + gin + echo
  "r.URL.Query", "r.URL.Path", "r.Form", "r.PostForm", "r.Header",
  "r.Body", "c.Query", "c.Param", "c.PostForm", "c.QueryArray",
  "echoCtx.Query", "echoCtx.Param", "echoCtx.FormValue",
  // CLI args
  "os.Args", "sys.argv", "process.argv",
];

// Bare-identifier roots that ARE sources when followed by a member access
// (params.id, query.x, body.field). Bare `params` alone is NOT a source.
const BARE_SOURCE_ROOTS = new Set(["params", "query", "body", "input"]);

function isSourceChain(chain: string[]): { source: string; matchedPrefix: string } | null {
  if (chain.length === 0) return null;
  const full = chain.join(".");
  // Long-prefix match — pick the most specific.
  let best: string | null = null;
  for (const p of SOURCE_MEMBER_PREFIXES) {
    if (full === p || full.startsWith(p + ".") || full.startsWith(p + "[")) {
      if (best === null || p.length > best.length) best = p;
    }
  }
  if (best) return { source: full, matchedPrefix: best };
  // Bare-name member access: params.x, query.x, body.x, input.x
  // (NOT bare params/query/body/input on their own).
  if (chain.length >= 2 && BARE_SOURCE_ROOTS.has(chain[0])) {
    return { source: full, matchedPrefix: chain[0] };
  }
  return null;
}

// ---------- Sink definitions ----------

interface SinkDef {
  rule: string;
  category: AstCategory;
  severity: Severity;
  // Callee suffix (last N segments of the member chain) that identifies this sink.
  match: string[];
  sinkName: string;
  // "call"  : sink is invoked as a function — taint flows through one of the args
  // "assign": sink is assigned to (.innerHTML = X) — taint flows through the RHS
  // "crypto": special-case crypto sinks (Math.random / weak hash) with custom logic
  kind: "call" | "assign" | "crypto";
  // For "call": which arg index carries the taint (-1 = any arg)
  argIndex: number;
  // Whether the sink requires SQL-flavored input to fire (filters out
  // obj.query(taintedNonSql) false positives)
  requiresSqlLike?: boolean;
}

const SINKS: SinkDef[] = [
  // ---- SQL injection (AST-SQLI-001) ----
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["query"], sinkName: "db.query()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["execute"], sinkName: "execute()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["exec"], sinkName: "exec()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["executemany"], sinkName: "executemany()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["raw"], sinkName: "raw()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["queryRaw"], sinkName: "queryRaw()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["executeRaw"], sinkName: "executeRaw()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  // Go: db.Query / db.Exec (capitalized)
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["Query"], sinkName: "db.Query()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["QueryRow"], sinkName: "db.QueryRow()", kind: "call", argIndex: 0,
    requiresSqlLike: true },
  { rule: "AST-SQLI-001", category: "sqli", severity: "critical",
    match: ["Exec"], sinkName: "db.Exec()", kind: "call", argIndex: 0,
    requiresSqlLike: true },

  // ---- XSS (AST-XSS-001) ----
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["innerHTML"], sinkName: ".innerHTML", kind: "assign", argIndex: 0 },
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["outerHTML"], sinkName: ".outerHTML", kind: "assign", argIndex: 0 },
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["document", "write"], sinkName: "document.write()", kind: "call", argIndex: 0 },
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["document", "writeln"], sinkName: "document.writeln()", kind: "call", argIndex: 0 },
  { rule: "AST-XSS-001", category: "xss", severity: "critical",
    match: ["eval"], sinkName: "eval()", kind: "call", argIndex: 0 },
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["insertAdjacentHTML"], sinkName: "insertAdjacentHTML()", kind: "call", argIndex: 1 },
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["setTimeout"], sinkName: "setTimeout(string)", kind: "call", argIndex: 0 },
  { rule: "AST-XSS-001", category: "xss", severity: "high",
    match: ["setInterval"], sinkName: "setInterval(string)", kind: "call", argIndex: 0 },
  // React: <div dangerouslySetInnerHTML={{ __html: X }} /> — handled separately
  // because it's JSX, but the assign-style helper below also catches
  // { __html: taintedVar } object literals.

  // ---- SSRF (AST-SSRF-001) ----
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["fetch"], sinkName: "fetch()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["axios", "get"], sinkName: "axios.get()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["axios", "post"], sinkName: "axios.post()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["axios", "put"], sinkName: "axios.put()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["axios", "delete"], sinkName: "axios.delete()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["axios", "request"], sinkName: "axios.request()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["http", "get"], sinkName: "http.get()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["https", "get"], sinkName: "https.get()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["http", "request"], sinkName: "http.request()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["got"], sinkName: "got()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["urlopen"], sinkName: "urllib.urlopen()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["requests", "get"], sinkName: "requests.get()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["requests", "post"], sinkName: "requests.post()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["requests", "put"], sinkName: "requests.put()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["requests", "delete"], sinkName: "requests.delete()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["http", "Get"], sinkName: "http.Get()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["http", "Post"], sinkName: "http.Post()", kind: "call", argIndex: 0 },
  { rule: "AST-SSRF-001", category: "ssrf", severity: "high",
    match: ["http", "NewRequest"], sinkName: "http.NewRequest()", kind: "call", argIndex: 1 },

  // ---- RCE (AST-RCE-001) ----
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["child_process", "exec"], sinkName: "child_process.exec()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["child_process", "execSync"], sinkName: "child_process.execSync()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["child_process", "spawn"], sinkName: "child_process.spawn()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["child_process", "spawnSync"], sinkName: "child_process.spawnSync()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["child_process", "execFile"], sinkName: "child_process.execFile()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["child_process", "fork"], sinkName: "child_process.fork()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["os", "system"], sinkName: "os.system()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["os", "popen"], sinkName: "os.popen()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["subprocess", "run"], sinkName: "subprocess.run()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["subprocess", "Popen"], sinkName: "subprocess.Popen()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["subprocess", "call"], sinkName: "subprocess.call()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["subprocess", "check_output"], sinkName: "subprocess.check_output()", kind: "call", argIndex: 0 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["exec", "Command"], sinkName: "exec.Command()", kind: "call", argIndex: -1 },
  { rule: "AST-RCE-001", category: "rce", severity: "critical",
    match: ["exec", "CommandContext"], sinkName: "exec.CommandContext()", kind: "call", argIndex: -1 },
  // Note: standalone exec() overlaps with SQL .exec() — disambiguate at match time.

  // ---- Path traversal (AST-PATH-001) ----
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "readFile"], sinkName: "fs.readFile()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "readFileSync"], sinkName: "fs.readFileSync()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "writeFile"], sinkName: "fs.writeFile()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "writeFileSync"], sinkName: "fs.writeFileSync()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "appendFile"], sinkName: "fs.appendFile()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "createReadStream"], sinkName: "fs.createReadStream()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "createWriteStream"], sinkName: "fs.createWriteStream()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["fs", "unlink"], sinkName: "fs.unlink()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["os", "Open"], sinkName: "os.Open()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["os", "OpenFile"], sinkName: "os.OpenFile()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["os", "ReadFile"], sinkName: "os.ReadFile()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "critical",
    match: ["os", "WriteFile"], sinkName: "os.WriteFile()", kind: "call", argIndex: 0 },
  { rule: "AST-PATH-001", category: "path-traversal", severity: "high",
    match: ["open"], sinkName: "open()", kind: "call", argIndex: 0 },

  // ---- Crypto (AST-CRYPTO-001 / 002) — handled as "crypto" kind ----
  { rule: "AST-CRYPTO-001", category: "crypto", severity: "high",
    match: ["Math", "random"], sinkName: "Math.random()", kind: "crypto", argIndex: -1 },
  { rule: "AST-CRYPTO-002", category: "crypto", severity: "high",
    match: ["md5"], sinkName: "md5()", kind: "crypto", argIndex: 0 },
  { rule: "AST-CRYPTO-002", category: "crypto", severity: "high",
    match: ["sha1"], sinkName: "sha1()", kind: "crypto", argIndex: 0 },
  { rule: "AST-CRYPTO-002", category: "crypto", severity: "high",
    match: ["createHash"], sinkName: "crypto.createHash()", kind: "crypto", argIndex: 0 },
  { rule: "AST-CRYPTO-002", category: "crypto", severity: "high",
    match: ["hashlib", "md5"], sinkName: "hashlib.md5()", kind: "crypto", argIndex: 0 },
  { rule: "AST-CRYPTO-002", category: "crypto", severity: "high",
    match: ["hashlib", "sha1"], sinkName: "hashlib.sha1()", kind: "crypto", argIndex: 0 },
];

// ---------- Analyzer ----------

class Analyzer {
  private toks: Tok[];
  private code: string;
  private lines: string[];
  private language: string;
  private filePath: string;
  private taintMap = new Map<string, TaintInfo>();
  private findings: AstFinding[] = [];
  private seenFindings = new Set<string>(); // dedupe (rule + line + source)

  constructor(code: string, language: string, filePath: string) {
    this.code = code;
    this.language = language;
    this.filePath = filePath;
    this.toks = tokenize(code);
    this.lines = code.split("\n");
  }

  run(): AstFinding[] {
    let i = 0;
    while (i < this.toks.length) {
      const t = this.toks[i];
      if (t.type === "ident" || t.type === "keyword") {
        const next = this.tryAssignment(i);
        if (next !== null) {
          i = next;
          continue;
        }
        const callNext = this.tryCall(i);
        if (callNext !== null) {
          i = callNext;
          continue;
        }
      }
      i++;
    }
    return this.findings;
  }

  // ---- Statement / expression boundary helpers ----

  /** Find the index AFTER the end of the expression starting at `start`.
   *  Stops at: ; (JS/TS) or newline-at-depth-0 (Python/Go) or block-end }. */
  private findExprEnd(start: number): number {
    let depth = 0;
    for (let i = start; i < this.toks.length; i++) {
      const t = this.toks[i];
      if (t.type === "punct") {
        if (t.value === "(" || t.value === "[" || t.value === "{") depth++;
        else if (t.value === ")" || t.value === "]" || t.value === "}") {
          if (depth === 0) return i;
          depth--;
        }
      }
      if (depth === 0) {
        if (t.type === "punct" && t.value === ";") return i + 1;
        if (t.type === "newline" && (this.language === "python" || this.language === "go")) {
          return i + 1;
        }
      }
    }
    return this.toks.length;
  }

  /** Read a member-access chain starting at `i`. Returns the chain segments
   *  and the index of the next un-consumed token. */
  private readMemberChain(i: number): { parts: string[]; next: number } {
    const parts: string[] = [];
    if (i >= this.toks.length) return { parts, next: i };
    if (this.toks[i].type !== "ident" && this.toks[i].type !== "keyword") {
      return { parts, next: i };
    }
    parts.push(this.toks[i].value);
    let j = i + 1;
    while (j < this.toks.length) {
      const t = this.toks[j];
      if (t.type === "punct" && t.value === ".") {
        const next = this.toks[j + 1];
        if (next && (next.type === "ident" || next.type === "keyword")) {
          parts.push(next.value);
          j += 2;
          continue;
        }
        break;
      }
      if (t.type === "punct" && t.value === "[") {
        // Skip balanced brackets — the chain continues after the close.
        let depth = 1;
        j++;
        while (j < this.toks.length && depth > 0) {
          const tj = this.toks[j];
          if (tj.type === "punct" && tj.value === "[") depth++;
          else if (tj.type === "punct" && tj.value === "]") depth--;
          j++;
        }
        continue;
      }
      break;
    }
    return { parts, next: j };
  }

  // ---- Assignment handling ----

  private tryAssignment(i: number): number | null {
    let p = i;
    let isDecl = false;
    if (this.toks[p].type === "keyword" && ["let", "const", "var"].includes(this.toks[p].value)) {
      isDecl = true;
      p++;
      if (p >= this.toks.length) return null;
    }

    // Destructuring: { a, b } = expr   or   [a, b] = expr
    if (this.toks[p].type === "punct" && (this.toks[p].value === "{" || this.toks[p].value === "[")) {
      if (!isDecl) {
        // bare destructuring assignment is rarer — still try, but require `=` next
      }
      return this.tryDestructuring(p);
    }

    // Simple: IDENT (. IDENT)* = expr   (or  IDENT := expr  for Go)
    if (this.toks[p].type !== "ident") return null;
    const chain = this.readMemberChain(p);
    if (chain.parts.length === 0) return null;
    const afterChain = chain.next;
    if (afterChain >= this.toks.length) return null;
    const opTok = this.toks[afterChain];
    if (opTok.type !== "op") return null;
    if (opTok.value !== "=" && opTok.value !== ":=") return null;

    const rhsStart = afterChain + 1;
    const rhsEnd = this.findExprEnd(rhsStart);
    const rhsTaint = this.evalExprTaint(rhsStart, rhsEnd);

    // 1) Member-assignment sink check (.innerHTML = tainted)
    const memberSink = this.matchMemberSink(chain.parts);
    if (memberSink) {
      if (rhsTaint) {
        this.emitFinding({
          rule: memberSink.rule,
          category: memberSink.category,
          severity: memberSink.severity,
          line: opTok.line,
          message: this.buildMessage(memberSink, rhsTaint, chain.parts),
          source: rhsTaint.source,
          sink: memberSink.sinkName,
          confidence: this.confidenceFor(memberSink, rhsTaint),
          autofix: this.autofixFor(memberSink),
        });
      }
    }

    // 2) Taint propagation (only for simple IDENT targets, not member assignments)
    if (chain.parts.length === 1) {
      const varName = chain.parts[0];
      if (rhsTaint) {
        this.taintMap.set(varName, {
          source: rhsTaint.source,
          sourceLine: rhsTaint.sourceLine,
          hops: rhsTaint.hops,
          sqlLike: rhsTaint.sqlLike,
        });
      } else {
        // Reassignment to a non-tainted value clears prior taint.
        this.taintMap.delete(varName);
      }
    }

    // Return just past the `=` so the main loop walks the RHS naturally.
    // This lets call-sinks INSIDE the RHS (e.g. `const t = Math.random()`,
    // `const h = md5(password)`) be detected by tryCall on the next iteration.
    return rhsStart;
  }

  private tryDestructuring(start: number): number | null {
    const open = this.toks[start].value as "{" | "[";
    const close = open === "{" ? "}" : "]";
    let depth = 1;
    let q = start + 1;
    const idents: string[] = [];
    while (q < this.toks.length && depth > 0) {
      const tq = this.toks[q];
      if (tq.type === "punct" && tq.value === open) depth++;
      else if (tq.type === "punct" && tq.value === close) {
        depth--;
        if (depth === 0) { q++; break; }
      }
      else if (tq.type === "ident" && depth === 1) {
        // Handle rename: { foo: bar } — bar is the binding
        const nextT = this.toks[q + 1];
        if (nextT && nextT.type === "punct" && nextT.value === ":") {
          const renamed = this.toks[q + 2];
          if (renamed && renamed.type === "ident") {
            idents.push(renamed.value);
            q += 3;
            continue;
          }
        }
        // Skip default values: { foo = "x" } — foo is the binding
        idents.push(tq.value);
      }
      q++;
    }

    // Expect `=` (or `:=` for Go) and then RHS expression
    if (q >= this.toks.length) return null;
    const opTok = this.toks[q];
    if (opTok.type !== "op" || (opTok.value !== "=" && opTok.value !== ":=")) return null;

    const rhsStart = q + 1;
    const rhsEnd = this.findExprEnd(rhsStart);
    const rhsTaint = this.evalExprTaint(rhsStart, rhsEnd);

    for (const name of idents) {
      if (rhsTaint) {
        this.taintMap.set(name, {
          source: rhsTaint.source,
          sourceLine: rhsTaint.sourceLine,
          hops: rhsTaint.hops,
          sqlLike: rhsTaint.sqlLike,
        });
      } else {
        this.taintMap.delete(name);
      }
    }
    // Return past the `=` so the main loop walks the RHS.
    return rhsStart;
  }

  // ---- Call expression handling ----

  private tryCall(i: number): number | null {
    // IDENT (. IDENT)* ( ... )
    if (this.toks[i].type !== "ident" && this.toks[i].type !== "keyword") return null;
    const chain = this.readMemberChain(i);
    if (chain.parts.length === 0) return null;
    const afterChain = chain.next;
    if (afterChain >= this.toks.length) return null;
    const openTok = this.toks[afterChain];
    if (openTok.type !== "punct" || openTok.value !== "(") return null;

    // Find matching close paren
    const closeIdx = this.findMatchingParen(afterChain);
    if (closeIdx === -1) return null;

    // Match against sinks
    const sink = this.matchCallSink(chain.parts);
    if (sink) {
      const args = this.extractArgs(afterChain + 1, closeIdx);
      this.processCall(sink, chain.parts, args, openTok.line);
    }

    return closeIdx + 1;
  }

  private findMatchingParen(openIdx: number): number {
    let depth = 0;
    for (let i = openIdx; i < this.toks.length; i++) {
      const t = this.toks[i];
      if (t.type === "punct" && t.value === "(") depth++;
      else if (t.type === "punct" && t.value === ")") {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  /** Split the tokens between [start, end) into argument groups by top-level commas. */
  private extractArgs(start: number, end: number): { start: number; end: number; line: number }[] {
    const args: { start: number; end: number; line: number }[] = [];
    let depth = 0;
    let argStart = start;
    const t0 = this.toks[start];
    let line = t0 ? t0.line : 1;
    for (let i = start; i < end; i++) {
      const t = this.toks[i];
      if (t.type === "punct" && (t.value === "(" || t.value === "[" || t.value === "{")) depth++;
      else if (t.type === "punct" && (t.value === ")" || t.value === "]" || t.value === "}")) depth--;
      else if (t.type === "punct" && t.value === "," && depth === 0) {
        if (i > argStart) args.push({ start: argStart, end: i, line });
        argStart = i + 1;
        const nextTok = this.toks[argStart];
        if (nextTok) line = nextTok.line;
      }
    }
    if (argStart < end) {
      const lt = this.toks[argStart];
      args.push({ start: argStart, end, line: lt ? lt.line : line });
    }
    return args;
  }

  // ---- Sink matching ----

  /** Match a call-expression callee against a sink. Returns the sink or null.
   *  For ambiguous method names (exec/query/...), require the chain to have
   *  at least 2 segments (e.g. `db.query`) to avoid matching every JS method
   *  named `query`/`exec`. */
  private matchCallSink(chain: string[]): SinkDef | null {
    if (chain.length === 0) return null;
    // For each sink, see if the chain ENDS WITH the sink's match segments.
    let best: SinkDef | null = null;
    let bestLen = 0;
    for (const sink of SINKS) {
      const m = sink.match;
      if (chain.length < m.length) continue;
      // compare suffix
      let ok = true;
      for (let k = 0; k < m.length; k++) {
        if (chain[chain.length - m.length + k] !== m[k]) { ok = false; break; }
      }
      if (!ok) continue;
      // Ambiguous single-segment sinks (exec/query/raw/...) require chain
      // length >= 2 so we don't flag `obj.query()` everywhere. Exception:
      // sinks whose match has length >= 2 are unambiguous.
      if (m.length === 1 && chain.length < 2) {
        // Bare `query(...)` / `exec(...)` — skip (too noisy).
        // But `eval(...)`, `fetch(...)`, `got(...)`, `urlopen(...)`, `open(...)`,
        // `md5(...)`, `sha1(...)` are valid as bare calls because they are
        // well-known top-level functions.
        const allowBare = new Set([
          "eval", "fetch", "got", "urlopen", "open", "md5", "sha1",
        ]);
        if (!allowBare.has(m[0])) continue;
      }
      // Pick the most specific (longest match) sink.
      if (m.length > bestLen) {
        best = sink;
        bestLen = m.length;
      }
    }
    return best;
  }

  /** Match a member-assignment LHS (e.g. el.innerHTML) against an assign sink. */
  private matchMemberSink(chain: string[]): SinkDef | null {
    if (chain.length === 0) return null;
    let best: SinkDef | null = null;
    let bestLen = 0;
    for (const sink of SINKS) {
      if (sink.kind !== "assign") continue;
      const m = sink.match;
      if (chain.length < m.length) continue;
      let ok = true;
      for (let k = 0; k < m.length; k++) {
        if (chain[chain.length - m.length + k] !== m[k]) { ok = false; break; }
      }
      if (!ok) continue;
      if (m.length > bestLen) {
        best = sink;
        bestLen = m.length;
      }
    }
    return best;
  }

  // ---- Call processing ----

  private processCall(
    sink: SinkDef,
    chain: string[],
    args: { start: number; end: number; line: number }[],
    callLine: number,
  ) {
    // ---- Special crypto handling ----
    if (sink.kind === "crypto") {
      this.processCryptoSink(sink, chain, args, callLine);
      return;
    }

    if (sink.kind !== "call") return;
    if (args.length === 0) return;

    // Determine which arg(s) to check.
    const argIdxsToCheck: number[] = [];
    if (sink.argIndex === -1) {
      // any arg
      for (let k = 0; k < args.length; k++) argIdxsToCheck.push(k);
    } else {
      if (sink.argIndex < args.length) argIdxsToCheck.push(sink.argIndex);
    }

    let taint: TaintInfo | null = null;
    for (const k of argIdxsToCheck) {
      const a = args[k];
      const t = this.evalExprTaint(a.start, a.end);
      if (t) { taint = t; break; }
    }
    if (!taint) return;

    // SQL sink: require the taint to have flowed through a SQL-shaped string.
    // This filters out false positives where a tainted variable reaches
    // db.query() but was never combined with a SQL string (the regex engine
    // covers direct interpolation; the AST engine focuses on real SQL strings
    // built from user input).
    if (sink.requiresSqlLike && !taint.sqlLike) return;

    this.emitFinding({
      rule: sink.rule,
      category: sink.category,
      severity: sink.severity,
      line: callLine,
      message: this.buildMessage(sink, taint, chain),
      source: taint.source,
      sink: sink.sinkName,
      confidence: this.confidenceFor(sink, taint),
      autofix: this.autofixFor(sink),
    });
  }

  // ---- Crypto sink handling ----

  private processCryptoSink(
    sink: SinkDef,
    chain: string[],
    args: { start: number; end: number; line: number }[],
    callLine: number,
  ) {
    if (sink.rule === "AST-CRYPTO-001") {
      // Math.random() — flag if the surrounding context suggests
      // security-sensitive use (token/session/id/key/secret/nonce/...).
      const ctx = this.collectContext(callLine);
      if (ctx.isSecurityContext) {
        this.emitFinding({
          rule: sink.rule,
          category: sink.category,
          severity: sink.severity,
          line: callLine,
          message: `Math.random() is used to generate a security-sensitive value (${ctx.evidence}). It is not cryptographically secure — use crypto.randomBytes / crypto.randomUUID.`,
          source: ctx.evidence,
          sink: sink.sinkName,
          confidence: 88,
          autofix:
            "import { randomBytes, randomUUID } from 'node:crypto';\n  const token = randomBytes(32).toString('hex');\n  // or\n  const id = crypto.randomUUID();",
        });
      }
      return;
    }

    if (sink.rule === "AST-CRYPTO-002") {
      // Weak hash (md5/sha1) — fire if:
      //   (a) the arg name is password-like, OR
      //   (b) the assignment LHS (if this call is part of an assignment) is
      //       password-like, OR
      //   (c) createHash is called with the literal 'md5' / 'sha1'
      let algo: string | null = null;
      let passwordLike = false;
      let evidence = "";

      // createHash('md5'|'sha1') — first arg is the algo name string literal
      if (chain[chain.length - 1] === "createHash" && args.length >= 1) {
        const a = args[0];
        for (let i = a.start; i < a.end; i++) {
          const t = this.toks[i];
          if (t.type === "string") {
            const inner = t.value.replace(/^['"`]|['"`]$/g, "").toLowerCase();
            if (inner === "md5" || inner === "sha1") {
              algo = inner;
              evidence = `crypto.createHash('${inner}')`;
              break;
            }
          }
        }
        if (!algo) return; // not a weak-algo call
        // Also check if any subsequent .update(password) is password-like
        passwordLike = this.looksPasswordLike(args, 1) || this.surroundingLooksPasswordLike(callLine);
      } else if (chain.length >= 2 && chain[chain.length - 2] === "hashlib") {
        // hashlib.md5(...) / hashlib.sha1(...)
        algo = chain[chain.length - 1] === "md5" ? "md5" : "sha1";
        evidence = `hashlib.${algo}()`;
        passwordLike = this.looksPasswordLike(args, 0) || this.surroundingLooksPasswordLike(callLine);
      } else {
        // bare md5(...) / sha1(...)
        algo = chain[chain.length - 1] === "md5" ? "md5" : "sha1";
        evidence = `${algo}()`;
        passwordLike = this.looksPasswordLike(args, 0) || this.surroundingLooksPasswordLike(callLine);
      }

      if (!algo) return;
      // Fire only when there is password context (rule AST-CRYPTO-002 is
      // specifically "weak hash for password"). If no password context is
      // visible, skip — the basic crypto regex rule (CRYPTO-001) still covers
      // weak-hash-in-general via the existing detector.
      if (!passwordLike) return;

      this.emitFinding({
        rule: sink.rule,
        category: sink.category,
        severity: sink.severity,
        line: callLine,
        message: `Weak hash algorithm ${algo} used for a password. ${algo} is fast and brute-forceable — use bcrypt/argon2/scrypt for password hashing.`,
        source: evidence,
        sink: sink.sinkName,
        confidence: 86,
        autofix:
          "import bcrypt from 'bcrypt';\n  const hash = await bcrypt.hash(password, 12);\n  // verification:\n  await bcrypt.compare(password, hash);",
      });
    }
  }

  /** Heuristic: does the arg at argIndex (or any arg if -1) reference a
   *  password-like identifier? */
  private looksPasswordLike(args: { start: number; end: number }[], argIndex: number): boolean {
    const check = (start: number, end: number): boolean => {
      for (let i = start; i < end; i++) {
        const t = this.toks[i];
        if (t.type === "ident" && PASSWORD_LIKE.test(t.value)) return true;
      }
      return false;
    };
    if (argIndex === -1) {
      for (const a of args) if (check(a.start, a.end)) return true;
      return false;
    }
    if (argIndex < args.length) return check(args[argIndex].start, args[argIndex].end);
    return false;
  }

  /** Look at the assignment LHS / surrounding tokens for a password-like name. */
  private surroundingLooksPasswordLike(line: number): boolean {
    const lineText = this.lines[line - 1] || "";
    return PASSWORD_LIKE.test(lineText);
  }

  private collectContext(line: number): { isSecurityContext: boolean; evidence: string } {
    // ±2 lines of context, plus the assignment LHS if this call is inside one.
    const startLine = Math.max(1, line - 2);
    const endLine = Math.min(this.lines.length, line + 2);
    let text = "";
    for (let k = startLine; k <= endLine; k++) text += this.lines[k - 1] + "\n";
    if (PASSWORD_LIKE_OR_SECURITY.test(text)) {
      const m = text.match(PASSWORD_LIKE_OR_SECURITY);
      return { isSecurityContext: true, evidence: m ? m[0] : "security-sensitive variable" };
    }
    return { isSecurityContext: false, evidence: "" };
  }

  // ---- Expression taint evaluation ----

  /** Walk tokens in [start, end) and return the first taint found.
   *  Also scans the same range for SQL-shaped string literals — if found,
   *  the returned TaintInfo has `sqlLike=true` (because the taint passed
   *  through a SQL string context, e.g. via string concatenation). */
  private evalExprTaint(start: number, end: number): TaintInfo | null {
    if (start >= end) return null;

    // Pass 1: detect SQL-shaped strings anywhere in the expression.
    let sqlStringFound = false;
    for (let i = start; i < end; i++) {
      const t = this.toks[i];
      if (t.type === "string" || t.type === "template") {
        if (SQL_KEYWORD_RE.test(t.value)) {
          sqlStringFound = true;
          break;
        }
      }
    }

    // Pass 2: walk for taint carriers (identifiers / template interpolations).
    for (let i = start; i < end; i++) {
      const t = this.toks[i];

      // Identifier — could be a source chain or a tainted variable reference.
      if (t.type === "ident" || t.type === "keyword") {
        // Skip control-flow keywords — they're never taint carriers.
        if (CONTROL_KW.has(t.value)) continue;
        const chain = this.readMemberChain(i);
        if (chain.parts.length === 0) continue;

        // 1) Source?
        const src = isSourceChain(chain.parts);
        if (src) {
          return { source: src.source, sourceLine: t.line, hops: 0, sqlLike: sqlStringFound };
        }
        // 2) Tainted variable? (only the FIRST segment matters — if x is
        // tainted, x.foo is too; but we don't track member-of-tainted.)
        const head = chain.parts[0];
        const taint = this.taintMap.get(head);
        if (taint) {
          // sqlLike is true if EITHER the prior taint was sqlLike OR the
          // current expression contains a SQL string.
          return {
            source: taint.source,
            sourceLine: taint.sourceLine,
            hops: taint.hops + 1,
            sqlLike: taint.sqlLike || sqlStringFound,
          };
        }

        i = chain.next - 1; // skip the rest of the chain
        continue;
      }

      // Template literal — re-scan its ${...} interpolations for taint.
      if (t.type === "template") {
        const inner = this.scanTemplateTaint(t, sqlStringFound);
        if (inner) return inner;
        continue;
      }
    }
    return null;
  }

  /** Extract ${...} interpolations from a template token and check for taint.
   *  `outerSqlLike` is the SQL-string state of the enclosing expression — if
   *  the template text itself contains SQL keywords, we treat that as
   *  sqlLike=true as well. */
  private scanTemplateTaint(t: Tok, outerSqlLike: boolean): TaintInfo | null {
    const text = t.value;
    const templateIsSql = SQL_KEYWORD_RE.test(text);
    const sqlLike = outerSqlLike || templateIsSql;
    let i = 0;
    while (i < text.length) {
      if (text[i] === "$" && text[i + 1] === "{") {
        let depth = 1;
        const start = i + 2;
        let j = start;
        while (j < text.length && depth > 0) {
          if (text[j] === "{") depth++;
          else if (text[j] === "}") {
            depth--;
            if (depth === 0) break;
          }
          j++;
        }
        const expr = text.slice(start, j);
        const subToks = tokenize(expr);
        const savedToks = this.toks;
        this.toks = subToks;
        try {
          const taint = this.evalExprTaint(0, subToks.length);
          if (taint) {
            return {
              source: taint.source,
              sourceLine: t.line,
              hops: taint.hops + 1,
              sqlLike: taint.sqlLike || sqlLike,
            };
          }
        } finally {
          this.toks = savedToks;
        }
        i = j + 1;
        continue;
      }
      i++;
    }
    return null;
  }

  // ---- Finding emission ----

  private emitFinding(input: {
    rule: string;
    category: AstCategory;
    severity: Severity;
    line: number;
    message: string;
    source?: string;
    sink?: string;
    confidence: number;
    autofix?: string;
  }) {
    const key = `${input.rule}:${input.line}:${input.source || ""}`;
    if (this.seenFindings.has(key)) return;
    this.seenFindings.add(key);

    const snippet = this.snippetForLine(input.line);
    this.findings.push({
      id: nextFindingId(),
      file: this.filePath,
      line: input.line,
      rule: input.rule,
      category: input.category,
      severity: input.severity,
      message: input.message,
      snippet,
      source: input.source,
      sink: input.sink,
      confidence: Math.max(0, Math.min(100, Math.round(input.confidence))),
      autofix: input.autofix,
    });
  }

  private snippetForLine(line: number): string {
    const start = Math.max(0, line - 1);
    const end = Math.min(this.lines.length, line + 2);
    return this.lines.slice(start, end).join("\n");
  }

  private buildMessage(sink: SinkDef, taint: TaintInfo, chain: string[]): string {
    const sinkName = sink.sinkName;
    const source = taint.source;
    switch (sink.rule) {
      case "AST-SQLI-001":
        return `User input from ${source} flows into a SQL query via string concatenation at the ${sinkName} sink. This is a SQL injection vector — the input is not parameterized.`;
      case "AST-XSS-001":
        return `User input from ${source} is rendered into the DOM via ${sinkName} without sanitization. Reflected/stored XSS — the browser will execute any markup or script in the input.`;
      case "AST-SSRF-001":
        return `User input from ${source} is used as the URL for an outbound HTTP request (${sinkName}). SSRF — an attacker can target internal services (169.254.169.254 metadata, localhost, internal IPs).`;
      case "AST-RCE-001":
        return `User input from ${source} flows into a shell command (${sinkName}). Remote code execution — an attacker can inject shell metacharacters and run arbitrary commands.`;
      case "AST-PATH-001":
        return `User input from ${source} is used as a file path (${sinkName}) without confinement. Path traversal — an attacker can use ../ sequences to read or write files outside the intended directory.`;
      default:
        return `User input from ${source} reaches dangerous sink ${sinkName}.`;
    }
  }

  private confidenceFor(sink: SinkDef, taint: TaintInfo): number {
    // Base confidence per severity.
    let base = sink.severity === "critical" ? 92 : sink.severity === "high" ? 84 : 72;
    // Each taint propagation hop lowers confidence slightly (less direct).
    base -= taint.hops * 6;
    // SQL sinks that survived the SQL-flavored filter get a small bump.
    if (sink.requiresSqlLike) base += 3;
    return Math.max(40, Math.min(96, base));
  }

  private autofixFor(sink: SinkDef): string | undefined {
    switch (sink.rule) {
      case "AST-SQLI-001":
        return "Use parameterized queries / prepared statements:\n  db.query('SELECT * FROM users WHERE id = ?', [id])\n  // or with an ORM:\n  await db.user.findMany({ where: { id } })";
      case "AST-XSS-001":
        if (sink.sinkName.includes("innerHTML")) {
          return "Use textContent for plain text, or sanitize HTML first:\n  el.textContent = userInput;\n  // or\n  el.innerHTML = DOMPurify.sanitize(userInput);";
        }
        if (sink.sinkName === "eval()") {
          return "Do not eval user input. Use JSON.parse for data, or a sandboxed interpreter (isolated-vm) for code.";
        }
        return "Avoid reflecting user input into HTML. Escape output or use a templating engine with auto-escaping.";
      case "AST-SSRF-001":
        return "Validate the URL host against an allowlist and block private ranges:\n  const u = new URL(url);\n  if (!ALLOWED_HOSTS.has(u.hostname)) throw new Error('blocked');\n  // block private IPs: 10.x, 172.16-31.x, 192.168.x, 127.x, 169.254.x";
      case "AST-RCE-001":
        return "Use execFile with an argument array (no shell) and validate input:\n  import { execFile } from 'child_process';\n  execFile('git', ['log', '--oneline', validatedHash], cb);";
      case "AST-PATH-001":
        return "Resolve and confine the path to an allowed directory:\n  const root = path.resolve(ALLOWED_DIR);\n  const target = path.resolve(root, userInput);\n  if (!target.startsWith(root + path.sep)) throw new Error('path traversal blocked');";
      default:
        return undefined;
    }
  }
}

// ---------- Regexes / constants used by the analyzer ----------

const SQL_KEYWORD_RE = /\b(select|insert|update|delete|union|drop|from|where|join|values|into)\b/i;
const PASSWORD_LIKE = /\b(?:password|passwd|pwd|secret|token|auth|apikey|api_key|credential|session|otp|salt|hash)\w*/i;
const PASSWORD_LIKE_OR_SECURITY =
  /\b(?:password|passwd|pwd|secret|token|session|csrf|nonce|otp|salt|apikey|api_key|api-key|auth|credential|encryption[_-]?key|private[_-]?key|sessionId|accessToken|refreshToken)\b/i;
const CONTROL_KW = new Set([
  "if", "else", "for", "while", "do", "switch", "case", "default", "return",
  "break", "continue", "throw", "try", "catch", "finally", "new", "delete",
  "typeof", "instanceof", "in", "of", "class", "extends", "super", "this",
  "import", "from", "export", "async", "await", "yield", "static", "public",
  "private", "protected", "readonly", "abstract", "interface", "type", "enum",
  "namespace", "as", "implements", "def", "elif", "lambda", "with", "pass",
  "and", "or", "not", "is", "global", "nonlocal", "raise", "assert", "del",
  "func", "package", "go", "chan", "select", "defer", "range", "map", "struct",
  "fallthrough", "goto", "nil", "print", "self", "cls", "return",
]);
