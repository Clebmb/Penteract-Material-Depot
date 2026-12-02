/**
 * FX05 — the boring half of a store adapter: paging, politeness, retries, a cache and fixture capture.
 *
 * Nothing here knows a store's name. A builder is handed a page fetcher; the polite defaults come from FRAMEWORK §7
 * (1 request/second, honour `Retry-After`, exponential backoff, a descriptive User-Agent).
 */
import type { ProviderAdapter, RawAsset, SearchAnswer } from "./types.js";

export interface RetryOptions {
  readonly retries: number;
  readonly backoffMs: number;
  /** Default: a thrown error is retried, a refusal with a sentence is not. */
  readonly retryable?: (error: unknown) => boolean;
  /** Test seam: the wait a retry uses, so a spec can prove the number without spending it. */
  readonly sleep?: (ms: number) => Promise<void>;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Keep one store under its own rate: every call waits until its slot is due. */
export function createLimiter(requestsPerSecond: number, now: () => number = Date.now) {
  const spacing = 1000 / Math.max(1, requestsPerSecond);
  let next = 0;
  return async function limit(): Promise<void> {
    const at = Math.max(now(), next);
    next = at + spacing;
    const wait = at - now();
    if (wait > 0) await sleep(wait);
  };
}

/** A tiny bounded cache: the relay's answer cache and the builder's detail cache both use it. */
export function createCache<T>(limit = 256) {
  const map = new Map<string, T>();
  return {
    get(key: string): T | undefined {
      const found = map.get(key);
      if (found === undefined) return undefined;
      map.delete(key);
      map.set(key, found);
      return found;
    },
    set(key: string, value: T): T {
      map.delete(key);
      map.set(key, value);
      while (map.size > limit) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
      return value;
    },
    get size(): number {
      return map.size;
    },
  };
}

/**
 * FX16's truth pass: the header above promised `Retry-After` and this only backed off exponentially. A caller that sees
 * the header (the catalogue builder does) attaches it to the thrown error as `retryAfterMs`, and that wait wins over the
 * backoff — a store that says "come back in 30 seconds" is not asked again in 500 ms.
 */
const retryAfterOf = (error: unknown): number | null => {
  const wait = (error as { retryAfterMs?: unknown } | null)?.retryAfterMs;
  return typeof wait === "number" && Number.isFinite(wait) && wait > 0 ? wait : null;
};

export async function withRetry<T>(run: () => Promise<T>, options: RetryOptions): Promise<T> {
  const wait = options.sleep ?? sleep;
  let attempt = 0;
  for (;;) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= options.retries) throw error;
      if (options.retryable && !options.retryable(error)) throw error;
      await wait(retryAfterOf(error) ?? options.backoffMs * 2 ** attempt);
      attempt += 1;
    }
  }
}

export interface CatalogueBuild {
  readonly assets: readonly RawAsset[];
  readonly total: number;
  readonly pages: number;
  readonly generatedAt: string;
}

/**
 * Page a store until its own `total` is covered or `maxPages` is reached. Each page goes through the limiter and the
 * retry policy, and the builder records what it saw so the caller can write a snapshot without re-querying.
 */
export async function buildCatalogue(options: {
  adapter: ProviderAdapter;
  fetchPage: (page: number) => Promise<SearchAnswer>;
  maxPages?: number;
  pageSize?: number;
  now?: () => number;
  onPage?: (page: number, answer: SearchAnswer) => void;
}): Promise<CatalogueBuild> {
  const pageSize = options.pageSize ?? 24;
  const maxPages = options.maxPages ?? 1000;
  const limit = createLimiter(options.adapter.limits.requestsPerSecond, options.now);
  const seen = new Set<string>();
  const assets: RawAsset[] = [];
  let total = 0;
  let pages = 0;
  for (let page = 1; page <= maxPages; page += 1) {
    await limit();
    const answer = await withRetry(() => options.fetchPage(page), {
      retries: options.adapter.limits.retries,
      backoffMs: 500,
    });
    pages = page;
    total = Number.isFinite(answer.total) ? answer.total : total;
    for (const asset of answer.assets) {
      if (seen.has(asset.id)) continue;
      seen.add(asset.id);
      assets.push(asset);
    }
    options.onPage?.(page, answer);
    if (answer.assets.length < pageSize) break;
    if (assets.length >= total) break;
  }
  return {
    assets,
    total,
    pages,
    generatedAt: new Date(options.now?.() ?? Date.now()).toISOString(),
  };
}

/** Record one answer as a fixture the contract suite can replay. Stable key order, so a diff is readable. */
export function captureFixture(name: string, value: unknown): { readonly name: string; readonly json: string } {
  const sort = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sort);
    if (!input || typeof input !== "object") return input;
    return Object.fromEntries(
      Object.entries(input as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, sort(entry)]),
    );
  };
  return { name, json: `${JSON.stringify(sort(value), null, 2)}\n` };
}
