"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ScanSearch,
  Terminal,
  Trash2,
  Code2,
  FileCode2,
  ShieldCheck,
  ShieldAlert,
  GitPullRequest,
  Wand2,
  Loader2,
  CheckCircle2,
  ChevronRight,
  Cpu,
  AlertTriangle,
  Sparkles,
  Clock,
  Hash,
  Copy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GlassCard,
  SectionHeader,
  SeverityBadge,
  ScoreGauge,
  Pill,
} from "@/components/sentinelos/shared";
import type {
  CodeReviewResult,
  Finding,
  Severity,
  VulnerabilityCategory,
} from "@/lib/sentinelos/types";

const LANGUAGES = ["TypeScript", "JavaScript", "Python", "Go"] as const;
type Language = (typeof LANGUAGES)[number];

const SAMPLE_SNIPPET: Record<Language, string> = {
  TypeScript: `// src/app/api/users/route.ts
import { db } from "@/lib/db";
import { NextRequest, NextResponse } from "next/server";

const AWS_KEY = "AKIAIOSFODNN7EXAMPLE";
const STRIPE_KEY = "sk_live_51HqkXyZabcDEFghIJKLmnOPqr";

export async function POST(req: NextRequest) {
  const { email, q } = await req.json();

  const sql = "SELECT * FROM users WHERE email = '" + email + "'";
  const users = await db.query(sql);

  const res = await fetch(q); // user-provided URL
  const data = await res.text();

  return NextResponse.json({ users, html: data });
}`,
  JavaScript: `// server.js
const express = require("express");
const { exec } = require("child_process");
const app = express();
const _ = require("lodash");

const API_KEY = "ghp_aBcDeFgHiJkLmNoPqRsTuVwXyZ1234567890abcd";

app.get("/search", (req, res) => {
  const q = req.query.q;
  const sql = "SELECT * FROM products WHERE name LIKE '%" + q + "%'";
  db.query(sql, (err, rows) => {
    res.send("<h1>Results</h1><div>" + q + "</div>");
  });
});

app.get("/run", (req, res) => {
  exec("echo " + req.query.cmd, (e, out) => res.send(out));
});

app.listen(3000);`,
  Python: `# app.py
import hashlib
import os
import requests
from flask import Flask, request

app = Flask(__name__)
AWS_KEY = "AKIAIOSFODNN7EXAMPLE"

@app.route("/login")
def login():
    user = request.args.get("user")
    pw = request.args.get("pw")
    h = hashlib.md5(pw.encode()).hexdigest()
    r = requests.get(user)  # SSRF
    return f"<h1>Welcome {user}</h1>"

@app.route("/exec")
def run():
    os.system("echo " + request.args.get("cmd"))
    return "ok"`,
  Go: `// main.go
package main

import (
  "database/sql"
  "fmt"
  "net/http"
  "os"
)

var apiKey = "sk_live_51HqkXyZabcDEFghIJKLmnOPqr"

func searchHandler(w http.ResponseWriter, r *http.Request) {
  q := r.URL.Query().Get("q")
  query := "SELECT * FROM products WHERE name LIKE '%" + q + "%'"
  rows, _ := db.Query(query)
  defer rows.Close()
  fmt.Fprintf(w, "<h1>%s</h1>", q)
}`,
};

const CATEGORY_META: Record<
  VulnerabilityCategory,
  { label: string; tone: "cyan" | "magenta" | "emerald" | "amber" | "red" | "muted" }
> = {
  sqli: { label: "SQLi", tone: "red" },
  xss: { label: "XSS", tone: "amber" },
  ssrf: { label: "SSRF", tone: "magenta" },
  csrf: { label: "CSRF", tone: "amber" },
  rce: { label: "RCE", tone: "red" },
  "secret-leak": { label: "Secret Leak", tone: "red" },
  "insecure-dep": { label: "Insecure Dep", tone: "amber" },
  misconfig: { label: "Misconfig", tone: "cyan" },
  auth: { label: "Auth", tone: "magenta" },
  crypto: { label: "Crypto", tone: "magenta" },
};

const SCAN_STEPS = [
  "Parsing AST…",
  "Checking for SQL injection (CWE-89)…",
  "Checking for XSS sinks (CWE-79)…",
  "Checking for SSRF (CWE-918)…",
  "Checking for CSRF (CWE-352)…",
  "Checking for RCE / eval / exec (CWE-94)…",
  "Scanning for hardcoded secrets (CWE-798)…",
  "Cross-referencing dependency advisories…",
  "Scoring risk & generating auto-fixes…",
];

const RECENT_SCANS: Array<{
  file: string;
  risk: number;
  findings: number;
  when: string;
  severity: Severity;
}> = [
  { file: "payments-service/route.ts", risk: 78, findings: 4, when: "12m ago", severity: "high" },
  { file: "auth/login.tsx", risk: 41, findings: 2, when: "1h ago", severity: "medium" },
  { file: "media/upload.go", risk: 92, findings: 6, when: "3h ago", severity: "critical" },
  { file: "utils/crypto.ts", risk: 23, findings: 1, when: "yesterday", severity: "low" },
];

export function AiReviewer() {
  const [language, setLanguage] = React.useState<Language>("TypeScript");
  const [code, setCode] = React.useState<string>(SAMPLE_SNIPPET["TypeScript"]);
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<CodeReviewResult | null>(null);
  const [appliedFixes, setAppliedFixes] = React.useState<Set<string>>(new Set());
  const [scanStep, setScanStep] = React.useState(0);
  const [prCreated, setPrCreated] = React.useState(false);

  // Drive the animated scan step indicator while loading
  React.useEffect(() => {
    if (!loading) {
      setScanStep(0);
      return;
    }
    setScanStep(0);
    const id = setInterval(() => {
      setScanStep((s) => (s + 1) % SCAN_STEPS.length);
    }, 420);
    return () => clearInterval(id);
  }, [loading]);

  const handleLanguageChange = (lang: string) => {
    const l = (LANGUAGES as readonly string[]).includes(lang) ? (lang as Language) : "TypeScript";
    setLanguage(l);
    // Don't auto-clobber — just update language label.
  };

  const handleLoadSample = () => {
    setCode(SAMPLE_SNIPPET[language]);
    setResult(null);
    setAppliedFixes(new Set());
    setPrCreated(false);
    toast.success("Sample vulnerable code loaded", {
      description: `${language} snippet with SQLi, XSS, RCE & secret leak.`,
    });
  };

  const handleClear = () => {
    setCode("");
    setResult(null);
    setAppliedFixes(new Set());
    setPrCreated(false);
  };

  const handleAnalyze = async () => {
    if (!code.trim()) {
      toast.error("Nothing to analyze", { description: "Paste some code first." });
      return;
    }
    setLoading(true);
    setResult(null);
    setAppliedFixes(new Set());
    setPrCreated(false);

    try {
      const res = await fetch("/api/security/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language }),
      });
      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try {
          const j = await res.json();
          if (j?.error) msg = j.error;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
      const data = (await res.json()) as CodeReviewResult;
      setResult(data);
      const crit = data.findings.filter((f) => f.severity === "critical").length;
      toast.success("Analysis complete", {
        description: `${data.findings.length} findings · risk ${data.riskScore}/100${
          crit ? ` · ${crit} critical` : ""
        }`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      toast.error("AI review failed", { description: msg });
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyFix = (f: Finding) => {
    setAppliedFixes((prev) => {
      const next = new Set(prev);
      next.add(f.id);
      return next;
    });
    setResult((prev) =>
      prev ? { ...prev, fixesApplied: appliedFixes.size + 1 } : prev,
    );
    toast.success(`Auto-fix applied: ${f.rule}`, {
      description: f.autofix ? "Patch staged in the diff viewer below." : "Marked as resolved.",
    });
  };

  const handleGeneratePR = () => {
    if (appliedFixes.size === 0) return;
    setPrCreated(true);
    const files = new Set(
      Array.from(appliedFixes).map((id) => {
        const f = result?.findings.find((x) => x.id === id);
        return f?.rule ?? "patch";
      }),
    );
    toast.success("Pull request created", {
      description: `PR #${Math.floor(2000 + Math.random() * 800)} opened with ${appliedFixes.size} security fix${appliedFixes.size === 1 ? "" : "es"}.`,
      icon: <GitPullRequest className="h-4 w-4 accent-emerald" />,
    });
    // silence unused var
    void files;
  };

  const charCount = code.length;
  const lineCount = code ? code.split(/\r?\n/).length : 0;
  const canGeneratePR = appliedFixes.size > 0;

  return (
    <section className="space-y-6" aria-labelledby="reviewer-heading">
      <SectionHeader
        kicker="AI // SECURITY REVIEW"
        title="AI Security Reviewer"
        icon={ScanSearch}
        description="Paste any source file and SentinelOS performs an AI-driven security review — detecting SQLi, XSS, SSRF, CSRF, RCE, secret leaks, and insecure deps with explanations, risk scoring, and one-click auto-fix PRs."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={language} onValueChange={handleLanguageChange}>
              <SelectTrigger className="h-9 w-[140px] bg-white/[0.03]" aria-label="Select language">
                <div className="flex items-center gap-2">
                  <Code2 className="h-3.5 w-3.5 accent-cyan" />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLoadSample}
              className="h-9 border-white/10 bg-white/[0.03] hover:border-fuchsia-500/40 hover:text-fuchsia-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Sample vulnerable code
            </Button>
          </div>
        }
      />

      {/* Editor + results */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* LEFT — editor */}
        <GlassCard hover={false} className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 font-mono text-[11px]">
                <FileCode2 className="h-3.5 w-3.5 accent-cyan" />
                {language}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                <Hash className="inline h-3 w-3" /> {lineCount}L · {charCount}ch
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="h-7 px-2 text-muted-foreground hover:text-red-300"
              aria-label="Clear code editor"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>

          <Textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            aria-label="Code to analyze"
            placeholder="// Paste your code here…"
            className={cn(
              "min-h-[420px] flex-1 resize-none rounded-lg border border-white/10 bg-black/40 p-4 font-mono text-[13px] leading-relaxed text-cyan-50/90 shadow-inner",
              "focus-visible:border-cyan-500/40 focus-visible:ring-cyan-500/20",
              "selection:bg-fuchsia-500/30",
            )}
            style={{ tabSize: 2 }}
          />

          <div className="cyber-frame">
            <Button
              onClick={handleAnalyze}
              disabled={loading || !code.trim()}
              className={cn(
                "h-12 w-full rounded-lg bg-gradient-to-r from-cyan-500/20 via-fuchsia-500/15 to-emerald-500/20 font-semibold text-foreground",
                "border border-white/10 hover:from-cyan-500/30 hover:via-fuchsia-500/25 hover:to-emerald-500/30",
                "relative overflow-hidden",
              )}
              aria-label="Analyze code with AI"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin accent-cyan" />
                  Analyzing…
                  <span className="pointer-events-none absolute inset-0 scanline opacity-40" />
                </>
              ) : (
                <>
                  <Cpu className="h-4 w-4 accent-cyan" />
                  Analyze with AI
                  <ChevronRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>

          <p className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <ShieldCheck className="h-3 w-3 accent-emerald" />
            Code is sent only to the SentinelOS analysis engine and never stored.
          </p>
        </GlassCard>

        {/* RIGHT — results */}
        <ResultsPanel
          loading={loading}
          scanStep={scanStep}
          result={result}
          appliedFixes={appliedFixes}
          onApplyFix={handleApplyFix}
          onGeneratePR={handleGeneratePR}
          prCreated={prCreated}
          language={language}
          canGeneratePR={canGeneratePR}
        />
      </div>

      {/* Recent scans strip */}
      <RecentScans />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Results panel — empty / loading / result                            */
/* ------------------------------------------------------------------ */

function ResultsPanel({
  loading,
  scanStep,
  result,
  appliedFixes,
  onApplyFix,
  onGeneratePR,
  prCreated,
  language,
  canGeneratePR,
}: {
  loading: boolean;
  scanStep: number;
  result: CodeReviewResult | null;
  appliedFixes: Set<string>;
  onApplyFix: (f: Finding) => void;
  onGeneratePR: () => void;
  prCreated: boolean;
  language: string;
  canGeneratePR: boolean;
}) {
  return (
    <GlassCard hover={false} className="flex min-h-[560px] flex-col p-4">
      <AnimatePresence mode="wait">
        {loading ? (
          <LoadingState key="loading" scanStep={scanStep} />
        ) : !result ? (
          <EmptyState key="empty" />
        ) : (
          <motion.div
            key="result"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-1 flex-col gap-4"
          >
            <ResultHeader result={result} language={language} appliedFixes={appliedFixes.size} />

            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-muted-foreground">
                <ShieldAlert className="h-3.5 w-3.5 accent-magenta" />
                Findings
                <span className="accent-cyan">({result.findings.length})</span>
              </h3>
              <Button
                onClick={onGeneratePR}
                disabled={!canGeneratePR || prCreated}
                size="sm"
                className={cn(
                  "h-8 gap-1.5",
                  prCreated
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/20"
                    : "bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 text-foreground ring-1 ring-white/10 hover:from-cyan-500/30 hover:to-fuchsia-500/30",
                )}
              >
                {prCreated ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    PR Open
                  </>
                ) : (
                  <>
                    <GitPullRequest className="h-3.5 w-3.5" />
                    Generate Pull Request
                  </>
                )}
              </Button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto scrollbar-thin pr-1">
              <AnimatePresence>
                {result.findings.map((f, i) => (
                  <FindingRow
                    key={f.id}
                    finding={f}
                    index={i}
                    applied={appliedFixes.has(f.id)}
                    onApply={() => onApplyFix(f)}
                  />
                ))}
              </AnimatePresence>
            </div>

            {prCreated && <PRSummaryCard result={result} appliedCount={appliedFixes.size} />}
          </motion.div>
        )}
      </AnimatePresence>
    </GlassCard>
  );
}

function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3 }}
      className="flex flex-1 flex-col items-center justify-center gap-4 text-center"
    >
      <div className="relative">
        <div className="absolute inset-0 -z-10 rounded-full bg-cyan-500/10 blur-2xl" />
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03]">
          <ScanSearch className="h-9 w-9 accent-cyan" />
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="font-mono text-sm font-medium">Awaiting analysis</p>
        <p className="max-w-xs text-xs text-muted-foreground">
          Paste your code on the left, then run <span className="accent-cyan">Analyze with AI</span> to
          see vulnerabilities, risk scores, and auto-fixes.
        </p>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        {(["sqli", "xss", "ssrf", "csrf", "rce", "secret-leak"] as VulnerabilityCategory[]).map((c) => (
          <Pill key={c} tone={CATEGORY_META[c].tone}>
            {CATEGORY_META[c].label}
          </Pill>
        ))}
      </div>
    </motion.div>
  );
}

function LoadingState({ scanStep }: { scanStep: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-1 flex-col gap-4"
    >
      <div className="flex items-center gap-2 font-mono text-xs accent-cyan">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        AI engine running
      </div>

      {/* Terminal log */}
      <div className="relative overflow-hidden rounded-lg border border-white/10 bg-black/60 p-4">
        <div className="absolute inset-0 scanline opacity-50" />
        <div className="relative space-y-1.5 font-mono text-[12px] leading-relaxed">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Terminal className="h-3.5 w-3.5 accent-cyan" />
            <span className="accent-emerald">sentinelos@review</span>
            <span>:</span>
            <span className="accent-cyan">~</span>
            <span>$</span>
            <span className="text-foreground">sentinel review --ai</span>
          </div>
          <AnimatePresence mode="popLayout">
            {SCAN_STEPS.slice(0, scanStep + 1).map((step, i) => (
              <motion.div
                key={step}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className={cn(
                  "flex items-center gap-2",
                  i < scanStep ? "text-emerald-300" : "text-cyan-200",
                )}
              >
                <span className={cn(i < scanStep ? "accent-emerald" : "accent-cyan")}>
                  {i < scanStep ? "✓" : "›"}
                </span>
                <span>{step}</span>
                {i === scanStep && <span className="cursor-blink" />}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* Skeleton placeholders */}
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="relative overflow-hidden rounded-lg border border-white/5 bg-white/[0.02] p-4"
          >
            <div className="absolute inset-0 scanline opacity-30" />
            <div className="relative flex items-center gap-3">
              <div className="h-5 w-16 animate-pulse rounded bg-white/5" />
              <div className="h-4 w-40 animate-pulse rounded bg-white/5" />
              <div className="ml-auto h-4 w-12 animate-pulse rounded bg-white/5" />
            </div>
            <div className="relative mt-3 h-3 w-3/4 animate-pulse rounded bg-white/5" />
            <div className="relative mt-2 h-3 w-1/2 animate-pulse rounded bg-white/5" />
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Result header — gauge + summary                                     */
/* ------------------------------------------------------------------ */

function ResultHeader({
  result,
  language,
  appliedFixes,
}: {
  result: CodeReviewResult;
  language: string;
  appliedFixes: number;
}) {
  const posture = result.riskScore >= 80 ? "F" : result.riskScore >= 65 ? "D" : result.riskScore >= 45 ? "C" : result.riskScore >= 25 ? "B" : "A";
  // Risk gauge — higher score = worse. We invert for the gauge colour.
  const inverseScore = 100 - result.riskScore;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col gap-4 rounded-lg border border-white/10 bg-black/30 p-4 sm:flex-row sm:items-center"
    >
      <div className="flex shrink-0 items-center justify-center">
        <ScoreGauge score={inverseScore} size={120} label="Security" />
      </div>
      <div className="flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="cyan">
            <Code2 className="h-3 w-3" />
            {result.language || language}
          </Pill>
          <Pill tone={result.riskScore >= 65 ? "red" : result.riskScore >= 40 ? "amber" : "emerald"}>
            Risk {result.riskScore}/100 · {posture}
          </Pill>
          <Pill tone="muted">
            <ShieldAlert className="h-3 w-3" />
            {result.findings.length} findings
          </Pill>
          {appliedFixes > 0 && (
            <Pill tone="emerald">
              <CheckCircle2 className="h-3 w-3" />
              {appliedFixes} fixed
            </Pill>
          )}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{result.summary}</p>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Finding row                                                         */
/* ------------------------------------------------------------------ */

function FindingRow({
  finding,
  index,
  applied,
  onApply,
}: {
  finding: Finding;
  index: number;
  applied: boolean;
  onApply: () => void;
}) {
  const [showDiff, setShowDiff] = React.useState(false);
  const meta = CATEGORY_META[finding.category];

  React.useEffect(() => {
    if (applied && finding.autofix) setShowDiff(true);
  }, [applied, finding.autofix]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.4), ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "rounded-lg border bg-white/[0.02] p-3 transition-colors",
        applied
          ? "border-emerald-500/30 bg-emerald-500/[0.04]"
          : "border-white/10 hover:border-white/20",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={finding.severity} />
        <Pill tone={meta.tone}>{meta.label}</Pill>
        <span className="font-mono text-sm font-medium">{finding.rule}</span>
        <button
          onClick={() => toast.info(`Jumping to line ${finding.line}`, { description: "Editor highlight (visual only)." })}
          className="ml-auto flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-cyan-500/40 hover:text-cyan-200"
          aria-label={`Jump to line ${finding.line}`}
          title="Jump to line"
        >
          <Hash className="h-3 w-3" />
          L{finding.line}
        </button>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-foreground/90">{finding.message}</p>

      {/* Original snippet */}
      {finding.snippet && (
        <pre className="mt-2 overflow-x-auto rounded-md border border-red-500/15 bg-red-950/20 p-2.5 font-mono text-[12px] leading-relaxed text-red-200/90 scrollbar-thin">
          <code>{finding.snippet}</code>
        </pre>
      )}

      {/* Confidence + actions */}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <ConfidenceMeter value={finding.confidence} />
        <div className="ml-auto flex items-center gap-2">
          {finding.snippet && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-muted-foreground hover:text-cyan-200"
              onClick={() => {
                navigator.clipboard?.writeText(finding.snippet || "");
                toast.success("Snippet copied");
              }}
              aria-label="Copy snippet"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          )}
          {finding.autofix && (
            <Button
              variant={applied ? "outline" : "default"}
              size="sm"
              disabled={applied}
              onClick={() => {
                if (!applied) onApply();
                else setShowDiff((s) => !s);
              }}
              className={cn(
                "h-7 gap-1.5 text-xs",
                applied
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "bg-gradient-to-r from-cyan-500/25 to-fuchsia-500/25 text-foreground hover:from-cyan-500/35 hover:to-fuchsia-500/35",
              )}
            >
              {applied ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Applied
                </>
              ) : (
                <>
                  <Wand2 className="h-3.5 w-3.5" />
                  Apply auto-fix
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Diff view */}
      <AnimatePresence>
        {showDiff && finding.autofix && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <DiffView before={finding.snippet} after={finding.autofix} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ConfidenceMeter({ value }: { value: number }) {
  const tone =
    value >= 85 ? "accent-red" : value >= 70 ? "accent-amber" : value >= 50 ? "accent-cyan" : "text-muted-foreground";
  return (
    <div className="flex items-center gap-2" aria-label={`Confidence ${value}%`}>
      <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</span>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="h-full rounded-full"
          style={{
            background:
              value >= 85
                ? "linear-gradient(90deg,#ff3860,#ff7a8a)"
                : value >= 70
                ? "linear-gradient(90deg,#ffb020,#ffd06a)"
                : "linear-gradient(90deg,#22e3ff,#8b5cff)",
          }}
        />
      </div>
      <span className={cn("font-mono text-[11px] tabular-nums", tone)}>{value}%</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Diff view — red removed / green added                               */
/* ------------------------------------------------------------------ */

function DiffView({ before, after }: { before?: string; after: string }) {
  const beforeLines = (before ?? "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  const afterLines = after.split(/\r?\n/).filter((l) => l.trim().length > 0);

  return (
    <div className="mt-3 overflow-hidden rounded-md border border-emerald-500/25 bg-black/50">
      <div className="flex items-center justify-between border-b border-white/5 bg-emerald-500/[0.06] px-3 py-1.5">
        <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider accent-emerald">
          <GitPullRequest className="h-3 w-3" />
          Suggested patch
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-muted-foreground hover:text-emerald-200"
          onClick={() => {
            navigator.clipboard?.writeText(after);
            toast.success("Auto-fix snippet copied");
          }}
          aria-label="Copy fix"
        >
          <Copy className="h-3 w-3" />
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed scrollbar-thin">
        {beforeLines.map((l, i) => (
          <div key={`b-${i}`} className="flex gap-2">
            <span className="select-none accent-red">-</span>
            <code className="text-red-300/90">{l}</code>
          </div>
        ))}
        {afterLines.map((l, i) => (
          <div key={`a-${i}`} className="flex gap-2">
            <span className="select-none accent-emerald">+</span>
            <code className="text-emerald-200/95">{l}</code>
          </div>
        ))}
      </pre>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* PR summary card                                                     */
/* ------------------------------------------------------------------ */

function PRSummaryCard({ result, appliedCount }: { result: CodeReviewResult; appliedCount: number }) {
  const prNumber = React.useMemo(() => Math.floor(2000 + Math.random() * 800), []);
  const branch = `secops/auto-fix-${prNumber}`;
  const fixes = result.findings.filter((f) => f.autofix).slice(0, appliedCount);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.04] p-4"
    >
      <div className="flex items-center gap-2">
        <GitPullRequest className="h-4 w-4 accent-emerald" />
        <span className="font-mono text-sm font-semibold text-emerald-200">
          PR #{prNumber} · secops/auto-fixes
        </span>
        <Pill tone="emerald" className="ml-auto">Open</Pill>
      </div>
      <div className="mt-2 font-mono text-[11px] text-muted-foreground">
        <span className="accent-emerald">+{appliedCount * 14}</span>
        <span className="mx-1">·</span>
        <span className="accent-red">-{appliedCount * 9}</span>
        <span className="mx-1">·</span>
        <span>branch: {branch}</span>
      </div>
      <p className="mt-2 text-sm text-foreground/90">
        {appliedCount} security {appliedCount === 1 ? "fix" : "fixes"} applied to{" "}
        <code className="font-mono text-[12px] accent-cyan">{result.language || "source"}</code> —
        risk reduced from <span className="font-mono accent-red">{result.riskScore}</span> to{" "}
        <span className="font-mono accent-emerald">{Math.max(5, result.riskScore - appliedCount * 18)}</span>.
      </p>
      {fixes.length > 0 && (
        <ul className="mt-3 space-y-1">
          {fixes.map((f) => (
            <li key={f.id} className="flex items-center gap-2 font-mono text-[12px] text-emerald-200/90">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 accent-emerald" />
              <span className="truncate">{f.rule}</span>
              <span className="ml-auto text-muted-foreground">L{f.line}</span>
            </li>
          ))}
        </ul>
      )}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Recent scans strip                                                  */
/* ------------------------------------------------------------------ */

function RecentScans() {
  return (
    <GlassCard hover={false} className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <Clock className="h-3.5 w-3.5 accent-cyan" />
        <h3 className="font-mono text-xs uppercase tracking-wider text-muted-foreground">Recent scans</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {RECENT_SCANS.map((s, i) => {
          const tone =
            s.severity === "critical" ? "accent-red" : s.severity === "high" ? "accent-amber" : s.severity === "medium" ? "accent-amber" : "accent-cyan";
          return (
            <motion.button
              key={s.file}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              onClick={() => toast.info(`Loading ${s.file}…`, { description: "Scan replayed (demo)." })}
              className="group flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3 text-left transition-all hover:border-cyan-500/40 hover:bg-white/[0.04]"
            >
              <div className="flex items-center gap-2">
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:accent-cyan" />
                <span className="truncate font-mono text-[12px]">{s.file}</span>
              </div>
              <div className="flex items-end justify-between">
                <div className="flex items-baseline gap-1">
                  <span className={cn("font-mono text-xl font-bold tabular-nums", tone)}>{s.risk}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">/100</span>
                </div>
                <div className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                  <AlertTriangle className="h-3 w-3" />
                  {s.findings}
                </div>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground">{s.when}</span>
            </motion.button>
          );
        })}
      </div>
    </GlassCard>
  );
}
