/**
 * PH12 — one named member out of a store's archive, by fragment of its name.
 *
 * cgbookcase's entries are `{Stem}_{N}K_{Map}.png` (`BlackTiles07_1K_BaseColor.png`), so the fragment lives in
 * `provider.json`'s `materialArchive` and this file only enforces the rule: exactly one match, or a sentence saying why
 * not. The zip reading itself is the framework's (`framework/src/zip.ts`), which already reads the deflated entries this
 * store ships — a second archive parser here would be a second set of bugs.
 */
import { readZipDirectory, readZipMember } from "../../framework/src/zip.js";

export interface SetEntry {
  readonly path: string;
  readonly bytes: Uint8Array;
}

export async function readSetEntry(bytes: Uint8Array, fragment: string): Promise<SetEntry> {
  const directory = readZipDirectory(bytes);
  const matches = directory.entries.filter((entry) => entry.name.includes(fragment));
  if (matches.length === 1) {
    const entry = matches[0]!;
    return { path: entry.name, bytes: await readZipMember(bytes, entry) };
  }
  if (matches.length === 0)
    throw new Error(`The archive holds no file whose name contains “${fragment}”, so that part of the set is missing.`);
  throw new Error(
    `The archive holds ${matches.length} files whose names contain “${fragment}” (${matches
      .map((entry) => entry.name)
      .join(", ")}), so this store's entry names are not specific enough.`,
  );
}
