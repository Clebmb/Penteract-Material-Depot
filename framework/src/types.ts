/**
 * FX05 — the provider contract every store adapter implements and nothing more.
 *
 * A store is not a URL to scrape: it is an adapter that answers search, detail and two kinds of image. The framework
 * owns the transport shape, the caps and the plugin generation; a provider owns only its own vocabulary.
 */

export type ProviderKind = "material" | "sky";

/** The fields a panel can draw. A card may not carry anything else — `src/plugins/services.ts` accepts no more. */
export const CARD_FIELDS = ["id", "title", "subtitle", "image", "tags", "detailUrl"] as const;
export type CardField = (typeof CARD_FIELDS)[number];

/** The editor's closed action vocabulary. */
export const PROVIDER_ACTIONS = ["importMaterial", "applyMaterial", "importSkybox"] as const;
export type ProviderAction = (typeof PROVIDER_ACTIONS)[number];

/** What the editor will accept from a descriptor, mirrored so generation refuses the same things install would. */
export const PROVIDER_LIMITS = Object.freeze({
  id: 40,
  title: 60,
  label: 40,
  filters: 4,
  choices: 12,
  pageSize: 24,
  actions: 4,
  hosts: 8,
  cardField: CARD_FIELDS,
});

export interface ProviderLicence {
  readonly id: string;
  readonly url: string;
  readonly credit: string;
}

export interface ProviderFacetValue {
  /** The shared value several stores understand (`bricks`). */
  readonly neutral: string;
  /** This store's own spelling (`Bricks`). */
  readonly value: string;
}

export interface ProviderLimits {
  readonly requestsPerSecond: number;
  readonly userAgent: string;
  readonly retries: number;
}

/** A store's own record, before mapping. Extra keys are allowed here and dropped by `mapAsset`. */
export interface RawAsset {
  readonly id: string;
  readonly title: string;
  readonly [key: string]: unknown;
}

export interface ProviderCard {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly image?: string;
  readonly tags?: readonly string[];
  readonly detailUrl?: string;
}

export type ImageFormat = "png" | "jpeg" | "webp";

/** Bytes that already obey the editor's caps: the framework only checks them. */
export interface NormalisedImage {
  readonly bytes: Uint8Array;
  readonly format: ImageFormat;
  readonly width: number;
  readonly height: number;
}

export interface SearchInput {
  /**
   * Which browser asked. One adapter serves every kind its store has, and a store with materials and skies answers
   * them from different endpoints, so a search without its kind would be a search of the wrong catalogue.
   */
  readonly kind: ProviderKind;
  readonly query: string;
  readonly facets: Readonly<Record<string, string>>;
  readonly page: number;
}

export interface SearchAnswer {
  readonly assets: readonly RawAsset[];
  /** How many the store says it has for this query, not how many are on this page. */
  readonly total: number;
  /** Optional per-value counts, for a merged shelf's rail (`U7`). */
  readonly facets?: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

/**
 * A store saying “no such asset”. It is not a failure: the routes answer 404 with the sentence, rather than a 502 that
 * would blame the store for a typo in a URL.
 */
export class ProviderNotFound extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotFound";
  }
}

export interface ProviderAdapter {
  readonly id: string;
  readonly label: string;
  readonly homepage: string;
  readonly licence: ProviderLicence;
  readonly limits: ProviderLimits;
  readonly kinds: readonly ProviderKind[];
  /** Neutral id → this store's values. Empty when the store cannot filter. */
  readonly facets: Readonly<Record<string, readonly ProviderFacetValue[]>>;
  /**
   * PL14.04/FX14: the import sizes this store really serves, in this store's own spelling (`1K`, `2K`). Declared only
   * when there is more than one; the relay refuses a size that is not here, and the generated descriptor offers exactly
   * these in the panel's selector.
   */
  readonly sizes?: readonly string[];

  search(input: SearchInput): Promise<SearchAnswer>;
  detail(id: string): Promise<RawAsset>;
  mapAsset(raw: RawAsset): ProviderCard;
  /** `size` is one of `sizes`; absent means the store's own default, which is today's single image. */
  material(id: string, size?: string): Promise<NormalisedImage>;
  sky(id: string): Promise<NormalisedImage>;
  /**
   * A small image a card can draw. Optional because a card may go without one, but a store that has thumbnails should
   * offer them: the full image is 1.4 MB, and a 24-card grid cannot pay that.
   */
  preview?(id: string): Promise<NormalisedImage>;
}
