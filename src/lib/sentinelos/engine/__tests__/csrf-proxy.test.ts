import { describe, test, expect, afterEach } from "bun:test";
import { inspectRequest } from "../request-rules";

// Fix 1 — CSRF-REQ-02 must be proxy-aware.
// Behind Caddy, Origin = public preview domain but Host = internal backend.
// The rule must NOT block when Origin matches X-Forwarded-Host or TRUSTED_ORIGINS.
describe("Fix 1 — CSRF-REQ-02 proxy-aware", () => {
  const originalTrusted = process.env.TRUSTED_ORIGINS;
  afterEach(() => {
    process.env.TRUSTED_ORIGINS = originalTrusted;
  });

  const baseOpts = {
    url: "http://sentinelos.local/api/test",
    method: "POST",
    headers: {},
    ip: "1.2.3.4",
    userAgent: "test",
  };

  test("does NOT block when Origin matches X-Forwarded-Host (proxy scenario)", () => {
    const threats = inspectRequest({
      ...baseOpts,
      headers: {
        origin: "https://preview-chat-xxx.space-z.ai",
        host: "localhost:3000", // internal backend host
        "x-forwarded-host": "preview-chat-xxx.space-z.ai", // real public host
      },
    });
    const csrf02 = threats.find((t) => t.rule === "CSRF-REQ-02");
    expect(csrf02).toBeUndefined();
  });

  test("does NOT block when Origin matches Host directly (no proxy)", () => {
    const threats = inspectRequest({
      ...baseOpts,
      headers: {
        origin: "https://example.com",
        host: "example.com",
      },
    });
    const csrf02 = threats.find((t) => t.rule === "CSRF-REQ-02");
    expect(csrf02).toBeUndefined();
  });

  test("does NOT block when Origin is in TRUSTED_ORIGINS env", () => {
    process.env.TRUSTED_ORIGINS = "https://preview-chat-xxx.space-z.ai,https://other.example.com";
    const threats = inspectRequest({
      ...baseOpts,
      headers: {
        origin: "https://preview-chat-xxx.space-z.ai",
        host: "localhost:3000", // doesn't match origin
        // no x-forwarded-host either
      },
    });
    const csrf02 = threats.find((t) => t.rule === "CSRF-REQ-02");
    expect(csrf02).toBeUndefined();
  });

  test("DOES block when Origin matches NONE of Host, X-Forwarded-Host, or TRUSTED_ORIGINS (real CSRF)", () => {
    process.env.TRUSTED_ORIGINS = "https://legit.example.com";
    const threats = inspectRequest({
      ...baseOpts,
      headers: {
        origin: "https://evil.example.com",
        host: "localhost:3000",
        "x-forwarded-host": "preview-chat-xxx.space-z.ai",
      },
    });
    const csrf02 = threats.find((t) => t.rule === "CSRF-REQ-02");
    expect(csrf02).toBeDefined();
    expect(csrf02!.blocked).toBe(true);
  });

  test("still flags CSRF-REQ-01 when Origin is missing on POST", () => {
    const threats = inspectRequest({
      ...baseOpts,
      headers: {
        host: "example.com",
        // no origin
      },
    });
    const csrf01 = threats.find((t) => t.rule === "CSRF-REQ-01");
    expect(csrf01).toBeDefined();
  });

  test("does not check CSRF on GET requests", () => {
    const threats = inspectRequest({
      ...baseOpts,
      method: "GET",
      headers: {
        origin: "https://evil.example.com",
        host: "example.com",
      },
    });
    const csrf = threats.find((t) => t.rule.startsWith("CSRF-REQ"));
    expect(csrf).toBeUndefined();
  });
});
