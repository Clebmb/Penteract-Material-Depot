/**
 * PH15 — where a keyed store's key lives, and the one place it is read.
 *
 * Two stores this survey found (Pixabay, Pexels) are free but want an API key, and the editor cannot carry one (Unsplash wanted
 * one too, and was refused for its hotlinking terms instead — F43):
 * `src/plugins/services.ts:213` and `:218` refuse `headers` and `credentials` in a service descriptor, `fetcher.ts:392`
 * promises one GET with no body, headers, credentials or referrer, and `manifest.settings` never reaches a fetch. So the
 * decision (recorded as F40 in `docs/CAPABILITIES.md`) is **model (a): the relay holds the key**.
 *
 * That has three consequences, and this file is all three:
 *
 * 1. **One environment read.** {@link readApiKey} is the only function in the depot that touches `env` for a key, so a
 *    review can see every place a secret enters the system in one screen.
 * 2. **A missing key is a sentence, not a store's raw 400.** {@link requireApiKey} refuses before anything is sent, so no
 *    quota is spent on a request that cannot succeed.
 * 3. **The person is told whose key signs the request.** A keyed store declares a `tag` (a few words, drawn on every card)
 *    and a `disclosure` (a sentence, written into the service purpose the consent screen shows), because the operator's
 *    quota is every user's ceiling and saying so is the cost of model (a).
 *
 * Model (b) — a per-user key typed into a plugin setting — would need three editor changes this plan does not own: a
 * declared secret setting, a declared header, and a way to keep the value out of logs and URLs. It is written down as an
 * upstream ask and not built; see F40.
 */

/** What a keyed store declares in `provider.json`: where its key comes from, and how the person is told. */
export interface ProviderKey {
  /** The environment variable the relay operator sets, e.g. `PIXABAY_API_KEY`. */
  readonly env: string;
  /**
   * The sentence the person reads before allowing the host: whose key signs the request and whose quota it spends.
   * The generator appends it to the service purpose, and the editor's 140-character cap applies to the pair.
   */
  readonly disclosure: string;
  /** A few words for every card, e.g. `operator's key`; the editor's tag cap is 40. */
  readonly tag: string;
}

/** `PIXABAY_API_KEY`: upper case, digits and underscores, so it can only be an environment name. */
export const KEY_ENV = /^[A-Z][A-Z0-9_]{2,63}$/;

/**
 * The key itself, or `""` when the operator has not set it.
 *
 * **This is the one read.** An adapter is handed the value by its relay, never the environment: `relay.ts` calls
 * `requireApiKey` once, at construction, and a store never looks at `env` itself.
 */
export function readApiKey(key: ProviderKey, env: Readonly<Record<string, string | undefined>>): string {
  return (env[key.env] ?? "").trim();
}

/** The sentence a person sees when the relay has no key. It names the variable, and says nothing was sent. */
export function missingKeyRefusal(store: string, key: ProviderKey): string {
  return `${store} needs a free API key and this relay was started without one: set ${key.env} on the relay and search again. Nothing was sent, so no quota was spent.`;
}

/** The key, or a refusal naming the setting. Called once per relay, not once per request. */
export function requireApiKey(
  store: string,
  key: ProviderKey,
  env: Readonly<Record<string, string | undefined>>,
): string {
  const value = readApiKey(key, env);
  if (!value) throw new Error(missingKeyRefusal(store, key));
  return value;
}
