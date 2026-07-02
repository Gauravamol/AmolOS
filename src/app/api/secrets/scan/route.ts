// REAL secret scanner — runs the actual regex engine over the provided code/text.
// Accepts { code: string } (pasted content) or { repo: string } (returns honest
// "repository access not configured" if no git integration exists).
//
// Phase 4 §4: now uses detectSecretsInFile with the supplied fileName so the
// context validator (test/example/.env detection) and entropy/fingerprint
// pipeline run end-to-end. Each raw hit carries entropy, context, rawHash,
// and a confidence score; duplicates are deduped by rawHash, and context-
// validated false positives (confidence <= 20) are filtered before persistence.
import { NextResponse } from "next/server";
import { detectSecretsInFile, dedupSecrets, maskSecret } from "@/lib/sentinelos/engine/secrets";
import { createSecrets, logAudit, getSecrets } from "@/lib/sentinelos/repo";
import { getIdentity } from "@/lib/sentinelos/identity";
import { db } from "@/lib/db";
import type { SecretFinding } from "@/lib/sentinelos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const code: string = typeof body.code === "string" ? body.code : "";
    const repo: string | undefined = typeof body.repo === "string" ? body.repo : undefined;
    const fileName: string = typeof body.fileName === "string" ? body.fileName : "pasted-content";

    // Honest behavior: if a repo URL is given but no code, we can't scan it without git access.
    if (!code && repo) {
      return NextResponse.json({
        findings: [],
        note: "Repository access is not configured. Provide the file contents directly via the 'code' field, or connect a Git provider in Enterprise → Integrations.",
      });
    }
    if (!code) {
      return NextResponse.json({ findings: [], note: "No content provided to scan." });
    }

    if (code.length > 100_000) {
      return NextResponse.json({ error: "Content too large (max 100,000 chars)" }, { status: 413 });
    }

    // Phase 4 §4: file-aware scan → entropy + context + rawHash + dedup by rawHash.
    const raw = dedupSecrets(detectSecretsInFile(code, fileName));
    // Filter out context-validated false positives before persistence/display.
    const real = raw.filter((h) => h.confidence > 20);

    // Persist to DB (real)
    const projectId = await getInternalProjectId();
    if (real.length > 0) {
      await createSecrets(
        real.map((h) => ({
          type: h.type,
          provider: h.provider,
          value: maskSecret(h.value),
          rawHash: h.rawHash,
          file: fileName,
          line: h.line,
          severity: h.severity,
          rule: h.rule,
          projectId,
        }))
      );
    }

    await logAudit({
      actor: "system",
      actorType: "system",
      action: "secret-scan",
      resource: fileName || repo || "pasted-content",
      result: "success",
      metadata: JSON.stringify({
        findings: real.length,
        suppressed: raw.length - real.length,
      }),
    });

    const findings: SecretFinding[] = real.map((h) => ({
      id: h.rule + ":" + h.line,
      type: h.type,
      value: maskSecret(h.value),
      file: fileName,
      line: h.line,
      severity: h.severity,
      provider: h.provider,
      rotated: false,
    }));

    return NextResponse.json({
      findings,
      total: findings.length,
      note:
        findings.length === 0
          ? "No secrets detected by the AmolOS regex + entropy + context engine."
          : undefined,
    });
  } catch (e) {
    return NextResponse.json({ error: "scan failed", detail: String(e) }, { status: 500 });
  }
}

// GET: list recently detected secrets from the DB (real, org-scoped)
export async function GET() {
  try {
    // H1: resolve the caller's org so we only return THEIR secrets.
    // Public (unauthenticated) callers get null org → no secrets returned
    // (secrets are sensitive; a public caller must not see any org's secrets).
    const identity = await getIdentity();
    const organizationId = identity?.organization?.id ?? null;
    if (!organizationId) {
      return NextResponse.json({ findings: [], note: "Sign in to view detected secrets." });
    }
    const rows = await getSecrets(organizationId, 50);
    return NextResponse.json({ findings: rows });
  } catch (e) {
    return NextResponse.json({ findings: [], error: String(e) }, { status: 500 });
  }
}

async function getInternalProjectId(): Promise<string | undefined> {
  try {
    const p = await db.project.findFirst({ where: { slug: "sentinelos-console" } });
    return p?.id;
  } catch {
    return undefined;
  }
}
