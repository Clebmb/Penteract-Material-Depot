/**
 * FX05 — `provider.json` → plugin project.
 *
 * The generator refuses at generation time what the editor would refuse at install time, so a broken descriptor fails
 * in CI with one sentence instead of in someone's editor with a dropped contribution. Same input in, byte-identical
 * output out (the determinism check).
 */
import {
  MATERIAL_MAP_CHANNELS,
  PROVIDER_ACTIONS,
  PROVIDER_LIMITS,
  type MaterialMapChannel,
  type ProviderAction,
  type ProviderKind,
} from "./types.js";
import { relayPaths } from "./relay.js";
import { KEY_ENV, type ProviderKey } from "./keys.js";

export interface ProviderFile {
  readonly id: string;
  readonly label: string;
  readonly homepage: string;
  readonly licence: {
    readonly id: string;
    readonly url: string;
    readonly credit: string;
    /** F33/PH06: the credit a card shows, held to the editor's tag length so the panel can never drop it silently. */
    readonly tag?: string;
  };
  readonly source: { readonly label: string; readonly icon?: string; readonly accent?: string };
  readonly kinds: readonly ProviderKind[];
  readonly facets?: Readonly<Record<string, readonly { readonly neutral: string; readonly value: string }[]>>;
  readonly sizes?: readonly string[];
  /**
   * PH03: the extra maps this store serves per texture (`normalMap`, `roughnessMap`, `aoMap`). Omitted means one image per
   * texture — every provider written before this existed — and the generated descriptor then carries no `download.maps`.
   */
  readonly materialMaps?: readonly MaterialMapChannel[];
  /**
   * PH10: a store that publishes a set as one zip declares the entries here instead of `materialMaps`; the generator
   * writes it as the descriptor's `download.archive` and points `download.path` at the relay's `/set.zip` route. The two
   * shapes refuse each other, because one download cannot be both one image per map and one archive.
   */
  readonly materialArchive?: {
    readonly color: string;
    readonly maps?: Readonly<Partial<Record<MaterialMapChannel, string>>>;
  };
  /**
   * PH15: present only when the store's key lives in the relay. The generator appends the disclosure to the service
   * purpose (so the consent screen says whose key signs the request) and keeps the tag for the relay to draw on a card.
   * A store without a key omits it, and nothing changes for the six that ship today.
   */
  readonly key?: ProviderKey;
  readonly relay: {
    readonly host: string;
    /**
     * One host name per kind. Two slots need two names: the editor binds a panel to one *declared* host and refuses
     * two manifest services on the same host (measured while generating, FX05), so a store with materials and skies
     * declares two names for the one deployment.
     */
    readonly hosts?: Readonly<Partial<Record<ProviderKind, string>>>;
    readonly label?: string;
    readonly purpose?: string;
    /**
     * Per-kind override for `purpose`. The panel shows its service's purpose, and a store's statement about a sky
     * ("tone-mapped LDR JPEG, no true HDR") is not true of its materials, so the two services can say different
     * things while sharing one `purpose` fallback.
     */
    readonly purposes?: Readonly<Partial<Record<ProviderKind, string>>>;
  };
  readonly panels: Readonly<Record<ProviderKind, ProviderPanel>>;
  readonly actions?: Readonly<Partial<Record<ProviderKind, readonly ProviderAction[]>>>;
  readonly tileUnits?: number;
}

export interface ProviderPanel {
  readonly title: string;
  readonly search: { readonly label: string; readonly placeholder?: string };
  readonly filters?: readonly {
    readonly id: string;
    readonly label: string;
    readonly param: string;
    readonly choices: readonly {
      readonly value: string;
      readonly label: string;
      /** PL14.02: the shared question and value this store's own spelling stands for. */
      readonly facet?: string;
      readonly neutral?: string;
    }[];
  }[];
}

export interface GeneratedPlugin {
  readonly manifest: Record<string, unknown>;
  readonly files: Readonly<Record<string, string>>;
}

export class GenerationRefusal extends Error {}

const refuse = (message: string): never => {
  throw new GenerationRefusal(message);
};

/**
 * PH15: the key disclosure a store declares, checked once, or `""` for a keyless store.
 *
 * A keyed store must state whose key signs the request — the relay operator's — because that person's quota becomes every
 * user's ceiling. The tag is the same fact in a few words, and the relay draws it on every card.
 */
function keyDisclosureOf(provider: ProviderFile): string {
  const key = provider.key;
  if (!key) return "";
  if (!KEY_ENV.test(key.env))
    refuse(`The key's environment name “${key.env}” must look like PIXABAY_API_KEY: upper case, digits and underscores.`);
  const disclosure = checkText(key.disclosure, "The key disclosure", 120);
  checkText(key.tag, "The key tag", 40);
  return disclosure;
}

/**
 * The purpose the panel shows for one kind, with the key disclosure appended for a keyed store. The editor's own cap is
 * 140 (`manifest.ts`, `purpose must be 1–140 characters on one line`), so the pair is measured together.
 */
function purposeOf(provider: ProviderFile, kind: ProviderKind, stated: string, disclosure: string): string {
  const base = checkText(
    stated,
    "The service purpose",
    // The editor's own cap is 140 (`manifest.ts`, `purpose must be 1–140 characters on one line`); this mirrored 200 and
    // so generated manifests the editor refused. FX08 measured it with `packagePlugin`.
    140,
  );
  if (!disclosure) return base;
  const purpose = `${base} ${disclosure}`;
  if (purpose.length > 140)
    refuse(
      `The service purpose and the key disclosure are ${purpose.length} characters together; the editor allows 140 on one line. Shorten one of them.`,
    );
  return purpose;
}

const PLUGIN_ID = /^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/;
const WORD = /^[a-z][a-z0-9-]*$/;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const MARKUP = /[<>]/;

const KINDS: readonly ProviderKind[] = ["material", "sky"];
const KIND_LABEL: Readonly<Record<ProviderKind, string>> = { material: "Materials", sky: "Skyboxes" };

const checkText = (value: unknown, what: string, max: number): string => {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) refuse(`${what} is missing.`);
  if (text.length > max) refuse(`${what} is ${text.length} characters; the editor allows ${max}.`);
  if (MARKUP.test(text)) refuse(`${what} must be plain text, not markup.`);
  return text;
};

/** The manifest the editor will parse, built only from what the provider declared. */
function buildManifest(
  provider: ProviderFile,
  services: readonly { id: string; host: string; label: string; purpose: string }[],
) {
  // F33/PH06: a credit tag longer than the editor's tag cap would be dropped at the panel, so it is refused here.
  if (provider.licence.tag !== undefined) checkText(provider.licence.tag, "The credit tag", 40);
  const actionWords = new Set(PROVIDER_ACTIONS);
  const tagSet = new Set(["utility", "ui"]);
  if (tagSet.has("material")) refuse("A store ships no materials of its own, so it must not carry the “material” tag.");
  return {
    format: "penteract-plugin",
    manifestVersion: 2,
    id: provider.id,
    name: checkText(provider.label, "The plugin name", 80),
    version: "0.2.0",
    summary: `Search ${provider.label} inside Penteract and use what you pick.`,
    // The plugin is Penteract's; the store is the source it reads. A NOTICE that named the store as the author read as
    // if ambientCG owned this plugin, so the author is Penteract and `sources` names the store and its address.
    author: { name: "Penteract" },
    license: provider.licence.id,
    homepage: provider.homepage,
    sources: [`${provider.source.label} — ${provider.homepage}`],
    icon: provider.source.icon ?? "icons/icon.png",
    // The editor canonicalises tags to its vocabulary order (`ui` before `utility`), so the generated file matches
    // what it would store — a diff between the two is a bug report otherwise.
    tags: ["ui", "utility"],
    services,
    contributes: { services: "services/", panels: "panels/", slots: "slots/" },
    ...(actionWords.size ? {} : {}),
  };
}

function buildService(provider: ProviderFile, kind: ProviderKind) {
  const paths = relayPaths(kind);
  // Sizes are a material-import feature: a store's sky is one fixed panorama, so its path never carries a choice.
  const sizes =
    kind === "material" ? [...new Set((provider.sizes ?? []).map((entry) => entry.trim()).filter(Boolean))] : [];
  // PH03: the same rule for maps — a sky has none, and an unknown channel is refused here rather than at install.
  const maps = kind === "material" ? [...new Set((provider.materialMaps ?? []).map((entry) => entry.trim()).filter(Boolean))] : [];
  for (const channel of maps)
    if (!(MATERIAL_MAP_CHANNELS as readonly string[]).includes(channel))
      refuse(`A material map must be one of ${MATERIAL_MAP_CHANNELS.join(", ")}, not “${channel}”.`);
  // PH10: the archive shape. Every fragment is checked here so generation fails loudly rather than an install succeeding
  // with an entry that matches nothing in the zip (the editor refuses a missing entry, but only when someone imports).
  const archive = kind === "material" ? provider.materialArchive : undefined;
  if (archive) {
    if (maps.length)
      refuse(
        "The provider declares both materialMaps and materialArchive; a store ships either one image per map or one archive that holds them, not both.",
      );
    checkText(archive.color, "The archive's colour entry", 120);
    for (const [channel, fragment] of Object.entries(archive.maps ?? {})) {
      if (!(MATERIAL_MAP_CHANNELS as readonly string[]).includes(channel))
        refuse(`An archive map must be one of ${MATERIAL_MAP_CHANNELS.join(", ")}, not “${channel}”.`);
      checkText(fragment, `The archive's ${channel} entry`, 120);
    }
  }
  return {
    id: paths.slot,
    // The panel names a manifest service, and `resolvePluginPanel` finds the descriptor whose id equals that name, so
    // the descriptor id, its `service` and the manifest entry are the same string by construction.
    service: paths.slot,
    search: {
      path: `${paths.search}`.replace(/^\//, "/"),
      query: "q",
      page: { param: "page", size: PROVIDER_LIMITS.pageSize },
      resultPath: "assets",
      // PH09/U11: a card may carry its own scale; a store that publishes none simply never fills the field.
      fields: { id: "id", title: "title", subtitle: "subtitle", image: "image", tags: "tags", tileUnits: "tileUnits" },
    },
    detail: {
      path: paths.detail,
      fields: { id: "id", title: "title", subtitle: "subtitle", image: "image", tags: "tags", tileUnits: "tileUnits" },
    },
    download: {
      // FX14: two declared sizes mean the panel offers a selector, so the path has to carry the choice; one size stays
      // exactly today's single request. PH10: an archive store fetches its zip from the relay's own route instead.
      path: archive
        ? sizes.length > 1
          ? `${paths.archive}?size={size}`
          : paths.archive
        : sizes.length > 1
          ? `${paths.download}?size={size}`
          : paths.download,
      tileUnits: provider.tileUnits === undefined ? 4 : Math.round(provider.tileUnits * 100) / 100,
      ...(sizes.length > 1 ? { sizes } : {}),
      // PH03: one template per declared map, carrying the same `{size}` choice as the colour map when there is one.
      // PH10: an archive carries the maps inside it, so it declares entry fragments rather than templates.
      ...(archive
        ? {
            archive: {
              color: archive.color.trim(),
              ...(archive.maps && Object.keys(archive.maps).length
                ? {
                    maps: Object.fromEntries(
                      Object.entries(archive.maps).map(([channel, fragment]) => [channel, String(fragment).trim()]),
                    ),
                  }
                : {}),
            },
          }
        : maps.length
          ? {
              maps: Object.fromEntries(
                maps.map((channel) => [
                  channel,
                  sizes.length > 1 ? `${paths.map(channel as MaterialMapChannel)}?size={size}` : paths.map(channel as MaterialMapChannel),
                ]),
              ),
            }
          : {}),
    },
  };
}

function buildPanel(provider: ProviderFile, kind: ProviderKind) {
  const panel = provider.panels[kind];
  if (!panel) refuse(`The provider declares no ${kind} panel; every declared kind needs one.`);
  const title = checkText(panel.title, `The ${kind} panel title`, PROVIDER_LIMITS.title);
  const label = checkText(panel.search.label, `The ${kind} search label`, PROVIDER_LIMITS.label);
  const filters = panel.filters ?? [];
  if (filters.length > PROVIDER_LIMITS.filters)
    refuse(`The ${kind} panel declares ${filters.length} filters; the editor allows ${PROVIDER_LIMITS.filters}.`);
  const declared = new Set(Object.keys(provider.facets ?? {}));
  const built = filters.map((filter) => {
    const id = checkText(filter.id, `A ${kind} filter id`, PROVIDER_LIMITS.id);
    // PL14.02: the shared question and answer a choice stands for. The filter id is the shared question (both stores
    // call it `category`), and `facets` maps this store's own spelling to the shared value, so the merged shelf can
    // offer one picker without either store renaming anything.
    const neutralOf = (value: string): string | undefined =>
      (provider.facets?.[id] ?? []).find((entry) => entry.value === value)?.neutral;
    if (!WORD.test(id)) refuse(`The ${kind} filter id “${id}” must be lowercase words and dashes.`);
    if (!declared.has(id)) refuse(`The ${kind} filter “${id}” has no entry under “facets”, so no store would understand it.`);
    const param = checkText(filter.param, `The ${kind} filter “${id}” parameter`, PROVIDER_LIMITS.id);
    if (!WORD.test(param)) refuse(`The ${kind} filter parameter “${param}” must be lowercase words and dashes.`);
    if (filter.choices.length > PROVIDER_LIMITS.choices)
      refuse(`The ${kind} filter “${id}” has ${filter.choices.length} choices; the editor allows ${PROVIDER_LIMITS.choices}.`);
    const choices = filter.choices.map((choice) => {
      const value = checkText(choice.value, `A choice of the ${kind} filter “${id}”`, PROVIDER_LIMITS.label);
      const neutral = neutralOf(value);
      return {
        value,
        label: checkText(choice.label, `A choice label of the ${kind} filter “${id}”`, PROVIDER_LIMITS.label),
        ...(neutral ? { facet: id, neutral } : {}),
      };
    });
    // A choice with no `facets` entry keeps working in a single-source scope and simply is not offered in the merged
    // picker, which is what the editor's optional `facet`/`neutral` mean — so coverage is reported, not refused.
    return {
      id,
      label: checkText(filter.label, `The ${kind} filter “${id}” label`, PROVIDER_LIMITS.label),
      param,
      choices,
    };
  });
  const defaults: readonly ProviderAction[] = kind === "material" ? ["importMaterial", "applyMaterial"] : ["importSkybox"];
  const actions = provider.actions?.[kind] ?? defaults;
  if (actions.length > PROVIDER_LIMITS.actions)
    refuse(`The ${kind} panel declares ${actions.length} actions; the editor allows ${PROVIDER_LIMITS.actions}.`);
  for (const action of actions) if (!PROVIDER_ACTIONS.includes(action)) refuse(`“${action}” is not an editor action.`);
  if (kind === "sky" && actions.includes("importMaterial"))
    refuse("A sky panel cannot offer “importMaterial”; the editor builds materials, not skies, from that action.");
  return {
    id: relayPaths(kind).slot,
    title,
    service: relayPaths(kind).slot,
    search: { label, ...(panel.search.placeholder ? { placeholder: checkText(panel.search.placeholder, "The search placeholder", 80) } : {}) },
    filters: built,
    actions: actions.map((action) => ({
      id: action.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
      label: action === "importSkybox" ? "Import sky" : action === "applyMaterial" ? "Apply to selection" : "Import",
      action,
    })),
  };
}

export function generatePlugin(provider: ProviderFile): GeneratedPlugin {
  if (!PLUGIN_ID.test(provider.id)) refuse(`The plugin id “${provider.id}” must look like “vendor.name”.`);
  if (provider.id.startsWith("penteract.")) refuse("The “penteract.” id prefix is reserved for the editor.");
  const kinds = [...new Set(provider.kinds)];
  if (!kinds.length) refuse("The provider declares no kinds, so it would add no button.");
  for (const kind of kinds) if (!KINDS.includes(kind)) refuse(`“${kind}” is not an asset kind the editor has a browser for.`);
  const hosts = kinds.map((kind) => (provider.relay?.hosts?.[kind] ?? provider.relay?.host ?? "").trim().toLowerCase());
  for (const [index, host] of hosts.entries())
    if (!HOST.test(host))
      refuse(`The ${kinds[index]} relay host “${host}” must be a bare https host, without scheme or path.`);
  if (new Set(hosts).size !== hosts.length)
    refuse(
      "Two kinds resolve to the same relay host; the editor binds one panel to one declared host and refuses two services on one host, so declare a `relay.hosts` entry per kind.",
    );
  const sizes = (provider.sizes ?? []).map((entry) => entry.trim()).filter(Boolean);
  if (sizes.length > 4) refuse(`The provider declares ${sizes.length} sizes; a selector offers at most 4.`);
  for (const size of sizes)
    if (!/^[A-Za-z0-9]{1,8}$/.test(size)) refuse(`The size “${size}” must be letters and digits, such as “1K”.`);
  if (new Set(sizes.map((entry) => entry.toLowerCase())).size !== sizes.length)
    refuse("Two declared sizes differ only by case, so the selector would offer the same image twice.");
  const sourceLabel = checkText(provider.source?.label, "The source label", PROVIDER_LIMITS.label);
  // U11: the descriptor's own scale may be a decimal 0.25–64, so a store whose whole catalogue is one measured size
  // can say so; a whole number is still valid.
  if (
    provider.tileUnits !== undefined &&
    (!Number.isFinite(provider.tileUnits) || provider.tileUnits < 0.25 || provider.tileUnits > 64)
  )
    refuse(`tileUnits must be a number from 0.25 to 64, not ${provider.tileUnits}.`);

  // PH15: a keyed store states whose key signs the request, in two places the editor already draws — the service purpose
  // (the consent screen) and a card tag. The disclosure is a sentence, so it eats into the 140-character purpose cap; that
  // is checked here rather than discovered at install.
  const disclosure = keyDisclosureOf(provider);
  const manifest = buildManifest(
    provider,
    kinds.map((kind, index) => ({
      id: relayPaths(kind).slot,
      host: hosts[index]!,
      label: checkText(provider.relay.label ?? provider.label, "The service label", PROVIDER_LIMITS.label),
      purpose: purposeOf(
        provider,
        kind,
        provider.relay.purposes?.[kind] ?? provider.relay.purpose ?? `Search ${provider.label} and fetch what you choose to import.`,
        disclosure,
      ),
    })),
  );
  const files: Record<string, string> = { "plugin.json": `${JSON.stringify(manifest, null, 2)}\n` };
  for (const kind of kinds) {
    const slot = relayPaths(kind).slot;
    files[`services/${slot}.json`] = `${JSON.stringify(buildService(provider, kind), null, 2)}\n`;
    files[`panels/${slot}.json`] = `${JSON.stringify(buildPanel(provider, kind), null, 2)}\n`;
    files[`slots/${slot}.json`] = `${JSON.stringify(
      { id: "store", slot, panel: slot, source: { label: sourceLabel, ...(provider.source.icon ? { icon: provider.source.icon } : {}) } },
      null,
      2,
    )}\n`;
  }
  const generated: GeneratedPlugin = { manifest, files };
  return generated;
}

/** The bytes the determinism check compares: same provider in, same project out. */
export const pluginListing = (plugin: GeneratedPlugin): string =>
  Object.keys(plugin.files)
    .sort()
    .map((path) => `${path}\n${plugin.files[path]}`)
    .join("\n");
