import { describe, expect, it } from "vitest";
import worker from "./relay.js";

/**
 * PH17 — the keyless relay, pinned by a test instead of a curl.
 *
 * `docs/EVIDENCE.md` recorded this answer from a live shim (503, one sentence, no request). The test does the same against
 * the Worker's own `fetch`, without a server and without the network, so a refactor that started proxying the store's own
 * 400 would fail here instead of spending a stranger's quota.
 */

const ask = (env: Record<string, string | undefined> = {}, path = "/v1/search?q=concrete") =>
  worker.fetch(new Request(`https://pixabay-materials.fixture-plugins.com${path}`), env);

describe("PH17 Pixabay relay", () => {
  it("answers a missing key with 503 and a sentence naming PIXABAY_API_KEY", async () => {
    const response = await ask();
    expect(response.status).toBe(503);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("PIXABAY_API_KEY");
    expect(body.error).toContain("Nothing was sent");
    expect(body.error).toContain("no quota was spent");
  });

  it("treats a blank key as missing", async () => {
    const response = await ask({ PIXABAY_API_KEY: "" });
    expect(response.status).toBe(503);
  });

  it("refuses a detail route and health the same way", async () => {
    for (const path of ["/v1/assets/1591168", "/v1/health"]) {
      const response = await ask({}, path);
      expect(response.status, path).toBe(503);
    }
  });
});
