import { describe, expect, it } from "vitest";
import { buildCatalogue, captureFixture, createCache, withRetry } from "../src/catalogue.js";
import type { SearchAnswer } from "../src/types.js";
import { fakeAdapter } from "./fixtures.js";

const page = (ids: readonly string[], total = ids.length): SearchAnswer => ({
  assets: ids.map((id) => ({ id, title: id })),
  total,
});

describe("FX05 catalogue kit", () => {
  it("pages until the store is exhausted and keeps the store's own total", async () => {
    const pages = [page(["a", "b"], 5), page(["b", "c"], 5), page(["d"], 5)];
    const built = await buildCatalogue({
      adapter: fakeAdapter({ limits: { requestsPerSecond: 1000, userAgent: "test", retries: 0 } }),
      fetchPage: async (index) => pages[index - 1] ?? page([]),
      pageSize: 2,
      now: () => 0,
    });
    expect(built.assets.map((asset) => asset.id)).toEqual(["a", "b", "c", "d"]);
    expect(built.total).toBe(5);
    expect(built.pages).toBe(3);
    expect(built.generatedAt).toBe("1970-01-01T00:00:00.000Z");
  });

  it("stops at maxPages and never repeats an id", async () => {
    const built = await buildCatalogue({
      adapter: fakeAdapter({ limits: { requestsPerSecond: 1000, userAgent: "test", retries: 0 } }),
      fetchPage: async () => page(["a", "a"]),
      pageSize: 2,
      maxPages: 2,
      now: () => 0,
    });
    expect(built.assets).toHaveLength(1);
    expect(built.pages).toBe(2);
  });

  it("retries a thrown page before failing", async () => {
    let calls = 0;
    const built = await buildCatalogue({
      adapter: fakeAdapter({ limits: { requestsPerSecond: 1000, userAgent: "test", retries: 2 } }),
      fetchPage: async () => {
        calls += 1;
        if (calls === 1) throw new Error("503 from the store");
        return page(["a"]);
      },
      now: () => 0,
    });
    expect(calls).toBe(2);
    expect(built.assets).toHaveLength(1);
  });

  // FX16: the builder attaches the store's `Retry-After` to the error, and that wait wins over the exponential backoff.
  it("waits the store's Retry-After instead of the backoff, and still gives up after the retries", async () => {
    const waits: number[] = [];
    let calls = 0;
    const attempt = withRetry(
      async () => {
        calls += 1;
        if (calls === 1) throw Object.assign(new Error("429 from the store"), { retryAfterMs: 7 });
        return "ok";
      },
      { retries: 1, backoffMs: 500, sleep: async (ms) => void waits.push(ms) },
    );
    expect(await attempt).toBe("ok");
    expect(waits).toEqual([7]);

    // No header: the backoff it always had. And a second failure is the end of the retries.
    await expect(
      withRetry(async () => {
        throw new Error("503");
      }, { retries: 1, backoffMs: 500, sleep: async (ms) => void waits.push(ms) }),
    ).rejects.toThrow("503");
    expect(waits).toEqual([7, 500]);
  });

  it("keeps a bounded cache, newest first", () => {
    const cache = createCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(cache.size).toBe(2);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });

  it("captures a fixture with stable key order", () => {
    const fixture = captureFixture("search", { b: 2, a: { d: 4, c: 3 } });
    expect(fixture.name).toBe("search");
    expect(fixture.json).toBe('{\n  "a": {\n    "c": 3,\n    "d": 4\n  },\n  "b": 2\n}\n');
    expect(captureFixture("search", { b: 2, a: { d: 4, c: 3 } }).json).toBe(fixture.json);
  });
});
