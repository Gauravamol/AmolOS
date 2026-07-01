// REAL secret scanner — runs the actual regex engine over the provided code/text.
// Accepts { code: string } (pasted content) or { repo: string } (returns honest
// "repository access not configured" if no git integration exists).
import { NextResponse } from "next/server";
import { detectSecretsRaw, maskSecret, hashSecret } from "@/lib/sentinelos/engine/secrets";
import { createSecrets, logAudit, getSecrets } from "@/lib/sentinelos/repo";
import { db } from "@/lib/db";
import type { SecretFinding } from "@/lib/sentinelos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const code: string = typeof body.code === "string" ? body.code : "";
    const repo: string | undefined = typeof body.repo === "string" ? body.repo : undefined;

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

    const raw = detectSecretsRaw(code);

    // Persist to DB (real)
    const projectId = await getInternalProjectId();
    if (raw.length > 0) {
      await createSecrets(
        raw.map((h) => ({
          type: h.type,
          provider: h.provider,
          value: maskSecret(h.value),
          rawHash: hashSecret(h.value),
          file: body.fileName || "pasted-content",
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
      resource: body.fileName || repo || "pasted-content",
      result: "success",
      metadata: JSON.stringify({ findings: raw.length }),
    });

    const findings: SecretFinding[] = raw.map((h) => ({
      id: h.rule + ":" + h.line,
      type: h.type,
      value: maskSecret(h.value),
      file: body.fileName || "pasted-content",
      line: h.line,
      severity: h.severity,
      provider: h.provider,
      rotated: false,
    }));

    return NextResponse.json({ findings, total: findings.length, note: findings.length === 0 ? "No secrets detected by the SentinelOS regex engine." : undefined });
  } catch (e) {
    return NextResponse.json({ error: "scan failed", detail: String(e) }, { status: 500 });
  }
}

// GET: list recently detected secrets from the DB (real)
export async function GET() {
  try {
    const rows = await getSecrets(50);
    return NextResponse.json({ findings: rows });
  } catch (e) {
    return NextResponse.json({ findings: [], error: String(e) }, { status: 500 });
  }
}

async function getInternalProjectId(): Promise<string | undefined> {
  try {
    const p = await db.project.findUnique({ where: { slug: "sentinelos-console" } });
    return p?.id;
  } catch {
    return undefined;
  }
}
