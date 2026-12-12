import { describe, expect, it } from "vitest";
import { KEY_ENV, missingKeyRefusal, readApiKey, requireApiKey, type ProviderKey } from "../src/keys.js";
import { createRelay } from "../src/relay.js";
import { fakeAdapter } from "./fixtures.js";

/**
 * PH15 — the key model, tested rather than described.
 *
 * Model (a) is “the relay holds the key”. These cases pin the three promises that model makes: one environment read, a
 * missing key answered with a sentence that names the setting, and the person told whose key signs the request.
 */

const KEY: ProviderKey = {
  env: "PIXABAY_API_KEY",
  disclosure: "Searches use the relay operator's free Pixabay key.",
  tag: "operator's key",
};

const HOST = "keyed.relay.test";

describe("PH15 keys", () => {
  it("reads the declared variable, and only that one", () => {
    expect(readApiKey(KEY, { PIXABAY_API_KEY: "  12345  " })).toBe("12345");
    // A near miss is not the key: the name is exact.
    expect(readApiKey(KEY, { PIXABAY_KEY: "12345", pixabay_api_key: "12345" })).toBe("");
    expect(readApiKey(KEY, {})).toBe("");
    expect(readApiKey(KEY, { PIXABAY_API_KEY: "   " })).toBe("");
  });

  it("answers a missing key with a sentence naming the setting, before anything is sent", () => {
    expect(() => requireApiKey("Pixabay", KEY, {})).toThrow(
      "Pixabay needs a free API key and this relay was started without one: set PIXABAY_API_KEY on the relay and search again. Nothing was sent, so no quota was spent.",
    );
    expect(() => requireApiKey("Pixabay", KEY, { PIXABAY_API_KEY: "abc" })).not.toThrow();
    // The sentence is built from the declaration, so a second keyed store gets its own name for free.
    expect(missingKeyRefusal("Pexels", { ...KEY, env: "PEXELS_API_KEY" })).toContain("set PEXELS_API_KEY");
  });

  it("accepts only names that can be an environment variable", () => {
    for (const good of ["PIXABAY_API_KEY", "KEY_2", "UNSPLASH_ACCESS_KEY"]) expect(KEY_ENV.test(good), good).toBe(true);
    for (const bad of ["pixabay_api_key", "API-KEY", " API_KEY", "K", "KEY WITH SPACE", "1KEY"])
      expect(KEY_ENV.test(bad), bad).toBe(false);
  });

  it("draws the key tag on every card of a keyed store, beside the credit", async () => {
    const adapter = fakeAdapter({
      licence: {
        id: "Pixabay-Licence",
        url: "https://pixabay.com/service/license-summary/",
        credit: "Photos from Pixabay, Pixabay Content License.",
        tag: "Pixabay · Content License",
      },
      keyTag: KEY.tag,
    });
    const relay = createRelay({
      providers: {
        [HOST]: { adapter, kind: "material", generatedAt: "2026-12-08T00:00:00.000Z", counts: { material: 3, sky: 0 } },
      },
    });
    const body = (await (await relay.handle(new Request(`https://${HOST}/v1/search?q=brick`))).json()) as {
      assets: { tags: string[] }[];
    };
    expect(body.assets[0]!.tags).toContain("Pixabay · Content License");
    expect(body.assets[0]!.tags).toContain("operator's key");
    // The key itself never reaches a card, a header or a body.
    expect(JSON.stringify(body)).not.toContain("12345");
  });
});
