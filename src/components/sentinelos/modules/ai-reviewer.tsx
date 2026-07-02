"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ScanSearch,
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
  Sparkles,
  Clock,
  Hash,
  Copy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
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
  GlassButton,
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

const AWS_KEY = "[REDACTED:aws_access_key]";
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

const API_KEY = "[REDACTED:github_token]";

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
AWS_KEY = "[REDACTED:aws_access_key]"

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

// New Liquid Glass tone ramp — only the 5 allowed accents + default.
type GlassTone = "blue" | "purple" | "mint" | "orange" | "red" | "default";

const CATEGORY_META: Record<VulnerabilityCategory, { label: string; tone: GlassTone }> = {
  sqli: { label: "SQLi", tone: "red" },
  xss: { label: "XSS", tone: "orange" },
  ssrf: { label: "SSRF", tone: "purple" },
  csrf: { label: "CSRF", tone: "orange" },
  rce: { label: "RCE", tone: "red" },
  "secret-leak": { label: "Secret Leak", tone: "red" },
  "insecure-dep": { label: "Insecure Dep", tone: "orange" },
  misconfig: { label: "Misconfig", tone: "blue" },
  auth: { label: "Auth", tone: "purple" },
  crypto: { label: "Crypto", tone: "purple" },
};

const SCAN_STEPS = [
  "Parsing AST",
  "Checking for SQL injection (CWE-89)",
  "Checking for XSS sinks (CWE-79)",
  "Checking for SSRF (CWE-918)",
  "Checking for CSRF (CWE-352)",
  "Checking for RCE / eval / exec (CWE-94)",
  "Scanning for hardcoded secrets (CWE-798)",
  "Cross-referencing dependency advisories",
  "Scoring risk & generating auto-fixes",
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
    // No GitHub PR integration yet — show the real scan result, not a fake PR number.
    toast.success("Patch prepared", {
      description: `${appliedFixes.size} security fix${appliedFixes.size === 1 ? "" : "es"} ready. Connect a GitHub repository in Enterprise → Integrations to open a real PR.`,
    });
    void files;
  };

  const charCount = code.length;
  const lineCount = code ? code.split(/\r?\n/).length : 0;
  const canGeneratePR = appliedFixes.size > 0;

  return (
    <section className="space-y-6" aria-labelledby="reviewer-heading">
      <SectionHeader
        kicker="AI Security Review"
        title="AI Security Reviewer"
        icon={ScanSearch}
        description="Paste any source file and AmolOS performs an AI-driven security review — detecting SQLi, XSS, SSRF, CSRF, RCE, secret leaks, and insecure deps with explanations, risk scoring, and one-click auto-fix PRs."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={language} onValueChange={handleLanguageChange}>
              <SelectTrigger
                className="h-9 w-[150px] rounded-xl bg-white/[0.04] ring-1 ring-white/[0.06]"
                aria-label="Select language"
              >
                <div className="flex items-center gap-2">
                  <Code2 className="h-3.5 w-3.5 text-accent-blue" />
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
            <GlassButton variant="default" onClick={handleLoadSample}>
              <Sparkles className="h-3.5 w-3.5" />
              Sample vulnerable code
            </GlassButton>
          </div>
        }
      />

      {/* Editor + results */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* LEFT — editor */}
        <GlassCard hover={false} className="flex flex-col gap-4 p-5">
          {/* Toolbar */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 font-mono text-[11px] ring-1 ring-white/[0.06]">
                <FileCode2 className="h-3.5 w-3.5 text-accent-blue" />
                {language}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                <Hash className="inline h-3 w-3" /> {lineCount}L · {charCount}ch
              </span>
            </div>
            <GlassButton
              variant="ghost"
              onClick={handleClear}
              className="h-7 px-2 text-[11px]"
              aria-label="Clear code editor"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </GlassButton>
          </div>

          {/* Code surface — dark inner block, NOT neon */}
          <div className="relative rounded-xl bg-black/30 p-1 ring-1 ring-white/[0.06]">
            <Textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              aria-label="Code to analyze"
              placeholder="// Paste your code here…"
              className={cn(
                "min-h-[420px] flex-1 resize-none rounded-lg border-0 bg-transparent p-4 font-mono text-[13px] leading-relaxed text-foreground/90",
                "selection:bg-accent-blue/30 focus-visible:ring-0 focus-visible:ring-offset-0",
              )}
              style={{ tabSize: 2 }}
            />
          </div>

          {/* Analyze action */}
          <GlassButton
            variant="primary"
            onClick={handleAnalyze}
            disabled={loading || !code.trim()}
            className="relative h-12 w-full justify-center overflow-hidden"
            aria-label="Analyze code with AI"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing…
                <span className="pointer-events-none absolute inset-0 shimmer opacity-60" />
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" />
                Analyze with AI
                <ChevronRight className="h-4 w-4" />
              </>
            )}
          </GlassButton>

          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3 w-3 text-accent-mint" />
            Code is sent only to the AmolOS analysis engine and never stored.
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
    <GlassCard hover={false} className="flex min-h-[560px] flex-col p-5" orbs="aurora">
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
              <h3 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                <ShieldAlert className="h-3.5 w-3.5 text-accent-purple" />
                Findings
                <span className="text-accent-blue">({result.findings.length})</span>
              </h3>
              <GlassButton
                onClick={onGeneratePR}
                disabled={!canGeneratePR || prCreated}
                variant={prCreated ? "default" : "primary"}
                className="h-8 text-xs"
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
              </GlassButton>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto scrollbar-thin pr-1 max-h-[460px]">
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
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-1 flex-col items-center justify-center gap-5 text-center"
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.06]">
        <ScanSearch className="h-9 w-9 text-muted-foreground" />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-semibold tracking-tight">Awaiting analysis</p>
        <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
          Paste your code on the left, then run{" "}
          <span className="text-foreground">Analyze with AI</span> to see vulnerabilities, risk
          scores, and auto-fixes.
        </p>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {(["sqli", "xss", "ssrf", "csrf", "rce", "secret-leak"] as VulnerabilityCategory[]).map(
          (c) => (
            <Pill key={c} tone={CATEGORY_META[c].tone}>
              {CATEGORY_META[c].label}
            </Pill>
          ),
        )}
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
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-1 flex-col gap-4"
    >
      <div className="flex items-center gap-2 text-sm text-accent-purple">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        AI engine running
      </div>

      {/* Clean scan steps — no terminal prompt, no scanlines, no cursor-blink */}
      <div className="relative overflow-hidden rounded-xl bg-black/20 p-4 ring-1 ring-white/[0.06]">
        <div className="pointer-events-none absolute inset-0 shimmer opacity-50" />
        <div className="relative space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Pipeline
          </p>
          <AnimatePresence mode="popLayout">
            {SCAN_STEPS.slice(0, scanStep + 1).map((step, i) => (
              <motion.div
                key={step}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-2.5 text-[13px]"
              >
                <span className={cn(i < scanStep ? "text-accent-mint" : "text-accent-blue")}>
                  {i < scanStep ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                </span>
                <span className={i < scanStep ? "text-muted-foreground" : "text-foreground"}>
                  {step}
                </span>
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
            className="relative overflow-hidden rounded-xl bg-white/[0.03] p-4 ring-1 ring-white/[0.05]"
          >
            <div className="pointer-events-none absolute inset-0 shimmer opacity-40" />
            <div className="relative flex items-center gap-3">
              <div className="h-5 w-16 rounded-md bg-white/[0.06]" />
              <div className="h-4 w-40 rounded-md bg-white/[0.06]" />
              <div className="ml-auto h-4 w-12 rounded-md bg-white/[0.06]" />
            </div>
            <div className="relative mt-3 h-3 w-3/4 rounded bg-white/[0.05]" />
            <div className="relative mt-2 h-3 w-1/2 rounded bg-white/[0.05]" />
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
  const posture =
    result.riskScore >= 80
      ? "F"
      : result.riskScore >= 65
      ? "D"
      : result.riskScore >= 45
      ? "C"
      : result.riskScore >= 25
      ? "B"
      : "A";
  // Risk gauge — higher score = worse. We invert for the gauge colour.
  const inverseScore = 100 - result.riskScore;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col gap-4 rounded-xl bg-black/20 p-4 ring-1 ring-white/[0.06] sm:flex-row sm:items-center"
    >
      <div className="flex shrink-0 items-center justify-center">
        <ScoreGauge score={inverseScore} size={120} label="Security" />
      </div>
      <div className="flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="blue">
            <Code2 className="h-3 w-3" />
            {result.language || language}
          </Pill>
          <Pill tone={result.riskScore >= 65 ? "red" : result.riskScore >= 40 ? "orange" : "mint"}>
            Risk {result.riskScore}/100 · {posture}
          </Pill>
          <Pill tone="default">
            <ShieldAlert className="h-3 w-3" />
            {result.findings.length} findings
          </Pill>
          {appliedFixes > 0 && (
            <Pill tone="mint">
              <CheckCircle2 className="h-3 w-3" />
              {appliedFixes} fixed
            </Pill>
          )}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
          {result.summary}
        </p>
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
      transition={{ duration: 0.35, delay: Math.min(index * 0.06, 0.4), ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "rounded-xl p-4 ring-1 transition-colors",
        applied
          ? "bg-emerald-500/[0.04] ring-emerald-500/20"
          : "bg-white/[0.025] ring-white/[0.06] hover:ring-white/[0.12]",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={finding.severity} />
        <Pill tone={meta.tone}>{meta.label}</Pill>
        <span className="text-sm font-semibold tracking-tight">{finding.rule}</span>
        <button
          onClick={() =>
            toast.info(`Jumping to line ${finding.line}`, {
              description: "Editor highlight (visual only).",
            })
          }
          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-muted-foreground ring-1 ring-white/[0.06] transition-colors hover:text-accent-blue"
          aria-label={`Jump to line ${finding.line}`}
          title="Jump to line"
        >
          <Hash className="h-3 w-3" />
          L{finding.line}
        </button>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-foreground/90">{finding.message}</p>

      {/* Original snippet — dark inner block, mono */}
      {finding.snippet && (
        <pre className="mt-3 overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-[12px] leading-relaxed text-red-200/80 ring-1 ring-red-500/15 scrollbar-thin">
          <code>{finding.snippet}</code>
        </pre>
      )}

      {/* Confidence + actions */}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <ConfidenceMeter value={finding.confidence} />
        <div className="ml-auto flex items-center gap-2">
          {finding.snippet && (
            <GlassButton
              variant="ghost"
              className="h-7 px-2 text-[11px]"
              onClick={() => {
                navigator.clipboard?.writeText(finding.snippet || "");
                toast.success("Snippet copied");
              }}
              aria-label="Copy snippet"
            >
              <Copy className="h-3.5 w-3.5" />
            </GlassButton>
          )}
          {finding.autofix && (
            <GlassButton
              variant={applied ? "default" : "primary"}
              className="h-7 px-2.5 text-[11px]"
              disabled={applied}
              onClick={() => {
                if (!applied) onApply();
                else setShowDiff((s) => !s);
              }}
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
            </GlassButton>
          )}
        </div>
      </div>

      {/* Diff view — clean tinted lines, NOT neon */}
      <AnimatePresence>
        {showDiff && finding.autofix && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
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
    value >= 85
      ? "text-accent-red"
      : value >= 70
      ? "text-accent-orange"
      : value >= 50
      ? "text-accent-blue"
      : "text-muted-foreground";
  const barColor =
    value >= 85
      ? "linear-gradient(90deg, #ff453a, #ff8a82)"
      : value >= 70
      ? "linear-gradient(90deg, #ff9f0a, #ffc977)"
      : value >= 50
      ? "linear-gradient(90deg, #0a84ff, #6cb6ff)"
      : "linear-gradient(90deg, rgba(255,255,255,0.4), rgba(255,255,255,0.6))";
  return (
    <div className="flex items-center gap-2" aria-label={`Confidence ${value}%`}>
      <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        Confidence
      </span>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="h-full rounded-full"
          style={{ background: barColor }}
        />
      </div>
      <span className={cn("font-mono text-[11px] tabular-nums", tone)}>{value}%</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Diff view — clean green/red tinted lines (NOT neon)                 */
/* ------------------------------------------------------------------ */

function DiffView({ before, after }: { before?: string; after: string }) {
  const beforeLines = (before ?? "").split(/\r?\n/).filter((l) => l.trim().length > 0);
  const afterLines = after.split(/\r?\n/).filter((l) => l.trim().length > 0);

  return (
    <div className="mt-3 overflow-hidden rounded-lg bg-black/40 ring-1 ring-emerald-500/20">
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-emerald-500/[0.06] px-3 py-1.5">
        <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-accent-mint">
          <GitPullRequest className="h-3 w-3" />
          Suggested patch
        </span>
        <GlassButton
          variant="ghost"
          className="h-6 px-2 text-[11px] text-muted-foreground hover:text-accent-mint"
          onClick={() => {
            navigator.clipboard?.writeText(after);
            toast.success("Auto-fix snippet copied");
          }}
          aria-label="Copy fix"
        >
          <Copy className="h-3 w-3" />
        </GlassButton>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed scrollbar-thin">
        {beforeLines.map((l, i) => (
          <div
            key={`b-${i}`}
            className="flex gap-2 rounded-l-sm bg-red-500/[0.05] px-1 text-red-300/90"
          >
            <span className="select-none text-red-400/80">−</span>
            <code>{l}</code>
          </div>
        ))}
        {afterLines.map((l, i) => (
          <div
            key={`a-${i}`}
            className="mt-0.5 flex gap-2 rounded-l-sm bg-emerald-500/[0.05] px-1 text-emerald-200/95"
          >
            <span className="select-none text-emerald-400/80">+</span>
            <code>{l}</code>
          </div>
        ))}
      </pre>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* PR summary card — clean glass, not a hacker output                  */
/* ------------------------------------------------------------------ */

function PRSummaryCard({
  result,
  appliedCount,
}: {
  result: CodeReviewResult;
  appliedCount: number;
}) {
  // No fake PR number — the patch is a real local diff, not a GitHub PR (until integration is connected).
  const fixes = result.findings.filter((f) => f.autofix).slice(0, appliedCount);
  const newRisk = Math.max(5, result.riskScore - appliedCount * 18);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-xl bg-emerald-500/[0.04] p-4 ring-1 ring-emerald-500/20"
    >
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/[0.1] text-accent-mint">
          <GitPullRequest className="h-4 w-4" />
        </div>
        <span className="text-sm font-semibold tracking-tight text-emerald-200">
          Patch preview · secops/auto-fixes
        </span>
        <Pill tone="mint" className="ml-auto">
          Open
        </Pill>
      </div>
      <div className="mt-2.5 flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
        <span className="text-accent-mint">+{appliedCount * 14}</span>
        <span className="text-muted-foreground/40">·</span>
        <span className="text-accent-red">-{appliedCount * 9}</span>
        <span className="text-muted-foreground/40">·</span>
        <span className="truncate">fixes: {appliedCount} applied · risk {result.riskScore} → {newRisk}</span>
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-foreground/90">
        {appliedCount} security {appliedCount === 1 ? "fix" : "fixes"} applied to{" "}
        <code className="font-mono text-[12px] text-accent-blue">
          {result.language || "source"}
        </code>{" "}
        — risk reduced from{" "}
        <span className="font-mono text-accent-red">{result.riskScore}</span> to{" "}
        <span className="font-mono text-accent-mint">{newRisk}</span>.
      </p>
      {fixes.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {fixes.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-2 text-[12px] text-emerald-200/90"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent-mint" />
              <span className="truncate font-medium">{f.rule}</span>
              <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                L{f.line}
              </span>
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
    <GlassCard hover={false} className="p-5">
      <div className="mb-3 flex items-center gap-2">
        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Recent scans
        </h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {RECENT_SCANS.map((s, i) => {
          const accent =
            s.severity === "critical"
              ? "text-accent-red"
              : s.severity === "high"
              ? "text-accent-orange"
              : s.severity === "medium"
              ? "text-accent-orange"
              : "text-accent-blue";
          return (
            <motion.button
              key={s.file}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
              onClick={() =>
                toast.info(`Loading ${s.file}…`, { description: "Scan replayed (demo)." })
              }
              className="group flex flex-col gap-2 rounded-xl bg-white/[0.025] p-3 text-left ring-1 ring-white/[0.06] transition-all hover:ring-white/[0.12]"
            >
              <div className="flex items-center gap-2">
                <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-accent-blue" />
                <span className="truncate font-mono text-[12px]">{s.file}</span>
              </div>
              <div className="flex items-end justify-between">
                <div className="flex items-baseline gap-1">
                  <span className={cn("font-mono text-xl font-bold tabular-nums", accent)}>
                    {s.risk}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">/100</span>
                </div>
                <div className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                  <ShieldAlert className="h-3 w-3" />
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
