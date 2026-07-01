import { NextResponse } from "next/server";
import { SDK_FEATURES } from "@/lib/sentinelos/data";
import { generateSdkConfig, SDK_VERSION } from "@/lib/sentinelos/sdk-config";

/**
 * GET /api/sdk/config
 *
 * Returns the default SDK feature set (from the shared data layer) plus the
 * generated `sentinel.config({...})` string. The frontend module generates
 * its own toggle-driven config locally; this route exists for "export
 * config" use-cases and external tooling.
 */
export async function GET() {
  try {
    const config = generateSdkConfig(SDK_FEATURES);
    return NextResponse.json({
      ok: true,
      version: SDK_VERSION,
      package: "sentinelos",
      install: "npm install sentinelos",
      features: SDK_FEATURES,
      config,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to generate SDK config",
      },
      { status: 500 }
    );
  }
}
