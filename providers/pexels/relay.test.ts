import { describe, expect, it } from "vitest";
import worker from "./relay.js";

/**
 * PH18 — the keyless relay, which is the state this project can actually test.
 *
 * A relay without `PEXELS_API_KEY` must answer **before** it builds an adapter: one 503, one sentence that names the setting,
 * and no request anywhere. That is the behaviour a person sees when they install the store before the operator has a key,
 * and it is the same shape Pixabay ships (PH17).
 */

const ask = (env: Record<string, string | undefined> = {}, path = "/v1/search?q=concrete") =>
  worker.fetch(new Request(`https://pexels-materials.fixture-plugins.com${path}`), env);

describe("PH18 Pexels relay", () => {
  it("answers a missing key with 503 and a sentence naming PEXELS_API_KEY", async () => {
    const response = await ask();
    expect(response.status).toBe(503);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("PEXELS_API_KEY");
    expect(body.error).toContain("Nothing was sent");
    expect(body.error).toContain("no quota was spent");
  });

  it("treats a blank key as missing rather than sending an empty Authorization header", async () => {
    const response = await ask({ PEXELS_API_KEY: "   " });
    expect(response.status).toBe(503);
    expect(((await response.json()) as { error: string }).error).toContain("PEXELS_API_KEY");
  });

  it("refuses every route the same way, including a detail route and health", async () => {
    for (const path of ["/v1/assets/2880507", "/v1/health", "/v1/assets/2880507/material.jpg"]) {
      const response = await ask({}, path);
      expect(response.status, path).toBe(503);
    }
  });
});
