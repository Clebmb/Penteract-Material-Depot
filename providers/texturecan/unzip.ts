/**
 * PH11 — read one entry out of a TextureCan archive.
 *
 * The store ships a whole set as a deflated zip (measured 2026-12-03: `paper_0037` 1K is 634,565 B with colour 177,220 B,
 * roughness 89,991 B, an OpenGL normal, a DirectX normal, AO, height, a preview and two text files), so two of this
 * adapter's routes need to look inside one: `material()` serves the colour map at `/material.jpg`, and nothing else here
 * unpacks a whole archive.
 *
 * It uses `DecompressionStream("deflate-raw")` rather than `node:zlib`, because this file is bundled into a Worker. Only
 * the central directory is walked, so an entry's neighbours are never decompressed, and a fragment that matches no entry
 * or more than one is refused with a sentence rather than a guess — the same rule the editor applies to the descriptor.
 */

/** A zip entry this reader can return. */
export interface ArchiveEntry {
  readonly path: string;
  readonly bytes: Uint8Array;
}

const ZIP_END_RECORD = 0x06054b50;
const ZIP_CENTRAL_HEADER = 0x02014b50;
const ZIP_LOCAL_HEADER = 0x04034b50;

const damaged = (why: string): Error => new Error(`The archive is truncated or damaged (${why}).`);

async function inflate(data: Uint8Array, expected: number): Promise<Uint8Array> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const stream = new Blob([copy.buffer]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > expected) {
      await reader.cancel();
      throw damaged("an entry expands past the size it declares");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

/** Every file in the archive, in central-directory order. */
export async function listArchive(bytes: Uint8Array): Promise<readonly ArchiveEntry[]> {
  if (bytes.length < 22) throw new Error("This answer is not a zip archive (it is too short).");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number): number => view.getUint16(at, true);
  const u32 = (at: number): number => view.getUint32(at, true);
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
    if (u32(at) === ZIP_END_RECORD && at + 22 + u16(at + 20) === bytes.length) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error("This answer is not a zip archive (its end record is missing or damaged).");
  if (u16(end + 4) !== 0 || u16(end + 6) !== 0) throw new Error("Multi-disk ZIP archives are not supported.");
  const count = u16(end + 8);
  if (u16(end + 10) !== count) throw new Error("Multi-disk ZIP archives are not supported.");
  if (count === 0xffff || u32(end + 12) === 0xffffffff || u32(end + 16) === 0xffffffff)
    throw new Error("ZIP64 archives are not supported.");
  if (u32(end + 16) + u32(end + 12) !== end) throw damaged("its file list does not end where the archive says it does");

  const out: ArchiveEntry[] = [];
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let at = u32(end + 16);
  for (let index = 0; index < count; index++) {
    if (at + 46 > end || u32(at) !== ZIP_CENTRAL_HEADER) throw damaged(`entry ${index + 1} has no header`);
    const flags = u16(at + 8);
    const method = u16(at + 10);
    const compressed = u32(at + 20);
    const declared = u32(at + 24);
    const nameLength = u16(at + 28);
    const extraLength = u16(at + 30);
    const commentLength = u16(at + 32);
    const localOffset = u32(at + 42);
    const path = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (flags & 0x0001) throw new Error(`The archive entry “${path}” is encrypted, which is not supported.`);
    if (flags & 0x0008) throw new Error(`The archive entry “${path}” is streamed, which is not supported.`);
    if (localOffset + 30 > end || u32(localOffset) !== ZIP_LOCAL_HEADER) throw damaged(`entry “${path}” has no local header`);
    const start = localOffset + 30 + u16(localOffset + 26) + u16(localOffset + 28);
    if (start + compressed > end) throw damaged(`entry “${path}” runs past the file data`);
    const raw = bytes.subarray(start, start + compressed);
    const data = method === 0 ? raw.slice() : method === 8 ? await inflate(raw, declared) : null;
    if (!data) throw new Error(`The archive entry “${path}” uses compression method ${method}, which is not supported.`);
    if (data.byteLength !== declared) throw damaged(`entry “${path}” is not the size it declares`);
    out.push({ path, bytes: data });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return out;
}

/** The one entry whose path contains `fragment`, case-insensitively; none or two is a refusal by name. */
export async function readZipEntry(bytes: Uint8Array, fragment: string): Promise<ArchiveEntry> {
  const needle = fragment.trim().toLowerCase();
  if (!needle) throw new Error("An archive entry fragment cannot be empty.");
  const hits = (await listArchive(bytes)).filter(
    (entry) => !entry.path.endsWith("/") && entry.path.toLowerCase().includes(needle),
  );
  if (hits.length === 1) return hits[0]!;
  if (!hits.length)
    throw new Error(`The archive holds no file whose name contains “${fragment}”, so that part of the set is missing.`);
  throw new Error(
    `The archive holds ${hits.length} files whose names contain “${fragment}” (${hits
      .slice(0, 3)
      .map((entry) => entry.path)
      .join(", ")}), so this store's entry names are not specific enough.`,
  );
}
