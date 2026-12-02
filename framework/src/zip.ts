/**
 * FX06 — one named member out of a store's archive, on a Worker's budget.
 *
 * ambientCG hands over a 10.1 MB ZIP to get one 1.44 MB image out of it, and the editor's fetcher allows 30 requests a
 * minute, so this reads the archive's *directory* and — when the host answers `Range` with 206 — fetches only the
 * member's own bytes. Measured on the real CDN (FX06): three requests and ~1.5 MB for a material's colour map instead
 * of one request and 10.1 MB.
 *
 * It never writes anything, never runs a store's code, and never treats a member name as a path. Decompression is
 * `DecompressionStream("deflate-raw")`, which exists in workerd and in Node 18+, so the relay needs no native module.
 * A refusal is always a `ZipError` with a sentence: a malformed archive is named, not guessed at.
 */

export class ZipError extends Error {
  /** The HTTP status that produced this refusal, when one did — the adapter re-resolves its download on a 403. */
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ZipError";
    this.status = status;
  }
}

export interface ZipEntry {
  readonly name: string;
  readonly method: number;
  /** Uncompressed size, as the directory declares it. */
  readonly size: number;
  readonly compressedSize: number;
  /** Absolute offset of the member's local header inside the archive. */
  readonly localHeaderOffset: number;
}

export interface ZipEnd {
  /** Absolute offset of the central directory. */
  readonly offset: number;
  readonly size: number;
  readonly count: number;
}

export interface ZipDirectory {
  readonly entries: readonly ZipEntry[];
  readonly end: ZipEnd;
  /** Where the bytes given start inside the archive; 0 for a whole file. */
  readonly base: number;
}

export interface RemoteZipMember {
  readonly name: string;
  readonly bytes: Uint8Array;
  /** The URL the request actually ended at, after redirects — this is where the store's token lives. */
  readonly resolvedUrl: string;
  /** How many HTTP requests this cost, for the evidence table. */
  readonly requests: number;
  /** How many bytes came over the wire, so a whole-file fallback is visible rather than assumed. */
  readonly transferred: number;
}

const END_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const ZIP64 = 0xffffffff;

const view = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/**
 * The end-of-central-directory record, found by walking back from the end of the bytes given. `base` is the offset of
 * `bytes[0]` inside the archive, so a tail fetched with `Range: bytes=-65536` reports absolute offsets.
 */
export function readZipEnd(bytes: Uint8Array): ZipEnd {
  if (bytes.length < 22) throw new ZipError("Those bytes are too short to be a ZIP archive.");
  const data = view(bytes);
  const lowest = Math.max(0, bytes.length - 22 - 0xffff);
  for (let at = bytes.length - 22; at >= lowest; at -= 1) {
    if (data.getUint32(at, true) !== END_SIGNATURE) continue;
    const count = data.getUint16(at + 10, true);
    const size = data.getUint32(at + 12, true);
    const offset = data.getUint32(at + 16, true);
    if (offset === ZIP64 || size === ZIP64)
      throw new ZipError("That archive uses ZIP64 offsets, which this reader does not read.");
    return { offset, size, count };
  }
  throw new ZipError("Those bytes carry no ZIP end-of-directory record, so the archive cannot be read.");
}

/** The members named by the central directory, which must lie inside the bytes given. */
export function readZipEntries(bytes: Uint8Array, base: number, end: ZipEnd): readonly ZipEntry[] {
  const start = end.offset - base;
  if (start < 0 || start + end.size > bytes.length)
    throw new ZipError("The archive's directory is not inside the bytes read; fetch the directory's own range.");
  const data = view(bytes);
  const entries: ZipEntry[] = [];
  let at = start;
  for (let index = 0; index < end.count; index += 1) {
    if (at + 46 > bytes.length || data.getUint32(at, true) !== CENTRAL_SIGNATURE)
      throw new ZipError(`The archive's directory is malformed at entry ${index + 1}.`);
    const method = data.getUint16(at + 10, true);
    const compressedSize = data.getUint32(at + 20, true);
    const size = data.getUint32(at + 24, true);
    const nameLength = data.getUint16(at + 28, true);
    const extraLength = data.getUint16(at + 30, true);
    const commentLength = data.getUint16(at + 32, true);
    const localHeaderOffset = data.getUint32(at + 42, true);
    if (size === ZIP64 || compressedSize === ZIP64 || localHeaderOffset === ZIP64)
      throw new ZipError("That archive uses ZIP64 sizes, which this reader does not read.");
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.push({ name, method, size, compressedSize, localHeaderOffset });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** The whole directory of bytes that contain an archive's end. */
export function readZipDirectory(bytes: Uint8Array, base = 0): ZipDirectory {
  const end = readZipEnd(bytes);
  return { entries: readZipEntries(bytes, base, end), end, base };
}

/** Where a member's compressed bytes start, read from its local header (which repeats the name and extra lengths). */
export function readLocalDataStart(bytes: Uint8Array, entry: ZipEntry, base = 0): number {
  const start = entry.localHeaderOffset - base;
  if (start < 0 || start + 30 > bytes.length)
    throw new ZipError(`The member “${entry.name}” is outside the bytes read.`);
  const data = view(bytes);
  if (data.getUint32(start, true) !== LOCAL_SIGNATURE)
    throw new ZipError(`The member “${entry.name}” has no local header where the directory says it starts.`);
  const nameLength = data.getUint16(start + 26, true);
  const extraLength = data.getUint16(start + 28, true);
  return start + 30 + nameLength + extraLength;
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes.slice().buffer]).stream().pipeThrough(
    new DecompressionStream("deflate-raw" as CompressionFormat),
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A member's bytes from its compressed bytes: stored archives pass through, deflate archives inflate. */
export async function inflateMember(entry: ZipEntry, compressed: Uint8Array): Promise<Uint8Array> {
  if (compressed.length !== entry.compressedSize)
    throw new ZipError(
      `The member “${entry.name}” gave ${compressed.length} bytes where the directory declares ${entry.compressedSize}.`,
    );
  if (entry.method === 0) {
    if (compressed.length !== entry.size)
      throw new ZipError(`The member “${entry.name}” is stored but its sizes disagree.`);
    return compressed.slice();
  }
  if (entry.method !== 8)
    throw new ZipError(
      `The member “${entry.name}” uses compression method ${entry.method}; only stored and deflate archives are read.`,
    );
  const bytes = await inflateRaw(compressed);
  if (bytes.length !== entry.size)
    throw new ZipError(
      `The member “${entry.name}” inflated to ${bytes.length} bytes, not the ${entry.size} the directory declares.`,
    );
  return bytes;
}

/** A member's bytes from a buffer that holds the whole archive. */
export async function readZipMember(bytes: Uint8Array, entry: ZipEntry, base = 0): Promise<Uint8Array> {
  const start = readLocalDataStart(bytes, entry, base);
  const ofEnd = start + entry.compressedSize;
  if (ofEnd > bytes.length) throw new ZipError(`The member “${entry.name}” is not inside the bytes read.`);
  return inflateMember(entry, bytes.subarray(start, ofEnd));
}

interface RangeAnswer {
  readonly response: Response;
  readonly bytes: Uint8Array;
}

/**
 * Fetch one member of a remote archive by name, spending as few bytes as the host allows.
 *
 * The request order is: the archive's tail (its directory lives there), the directory itself when the tail did not
 * hold it, the member's local header, then the member's compressed bytes. A host that ignores `Range` answers 200 with
 * the whole file, and the reader then works from that one answer instead of failing.
 */
export async function fetchZipMember(
  url: string,
  match: (name: string) => boolean,
  options: { readonly fetch?: typeof fetch; readonly tailBytes?: number; readonly signal?: AbortSignal } = {},
): Promise<RemoteZipMember> {
  const send = options.fetch ?? globalThis.fetch;
  const tailBytes = options.tailBytes ?? 0x10000;
  let requests = 0;
  let transferred = 0;

  const ask = async (range: string): Promise<RangeAnswer> => {
    requests += 1;
    const response = await send(url, {
      headers: { Range: range },
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if (!response.ok) throw new ZipError(`The archive answered ${response.status} instead of its bytes.`, response.status);
    const bytes = new Uint8Array(await response.arrayBuffer());
    transferred += bytes.length;
    return { response, bytes };
  };

  const tail = await ask(`bytes=-${tailBytes}`);
  const contentRange = /^bytes (\d+)-(\d+)\/(\d+)$/.exec((tail.response.headers.get("content-range") ?? "").trim());
  const partial = tail.response.status === 206 && contentRange ? contentRange : null;
  const base = partial ? Number(partial[1]) : 0;
  const total = partial ? Number(partial[3]) : tail.bytes.length;
  const whole = !partial || (base === 0 && tail.bytes.length === total);

  let directory: ZipDirectory;
  if (whole) {
    directory = readZipDirectory(tail.bytes, base);
  } else {
    const end = readZipEnd(tail.bytes);
    const data = tail.bytes;
    const inside = end.offset >= base && end.offset + end.size <= base + data.length;
    if (inside) directory = { entries: readZipEntries(data, base, end), end, base };
    else {
      const directory_bytes = await ask(`bytes=${end.offset}-${end.offset + end.size - 1}`);
      if (directory_bytes.bytes.length !== end.size)
        throw new ZipError(`The archive's directory is ${end.size} bytes but ${directory_bytes.bytes.length} arrived.`);
      directory = { entries: readZipEntries(directory_bytes.bytes, end.offset, end), end, base: end.offset };
    }
  }

  const entry = directory.entries.find((candidate) => match(candidate.name));
  if (!entry)
    throw new ZipError(
      `The archive holds no member for this kind. It lists: ${directory.entries.map((candidate) => candidate.name).join(", ")}.`,
    );

  const resolvedUrl = tail.response.url || url;
  if (whole) {
    const bytes = await readZipMember(tail.bytes, entry, base);
    return { name: entry.name, bytes, resolvedUrl, requests, transferred };
  }

  const header = await ask(`bytes=${entry.localHeaderOffset}-${entry.localHeaderOffset + 29}`);
  // `readLocalDataStart` answers an index into the bytes it was given, so the range to ask for is that index plus
  // where those bytes started. Treating one as the other reads a plausible-looking wrong member (found in FX06 on the
  // first live sample, and now a test: the target member must not sit at offset 0).
  const dataStart = entry.localHeaderOffset + readLocalDataStart(header.bytes, entry, entry.localHeaderOffset);
  const data = await ask(`bytes=${dataStart}-${dataStart + entry.compressedSize - 1}`);
  const bytes = await inflateMember(entry, data.bytes);
  return { name: entry.name, bytes, resolvedUrl, requests, transferred };
}
