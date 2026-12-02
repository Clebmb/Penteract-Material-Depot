/**
 * FX06 — the ZIP reader, against archives built in the test rather than downloaded.
 *
 * The remote half is exercised with a fake `fetch` that implements `Range` the way the measured CDN does (206 +
 * `content-range`), and with one that ignores it and answers the whole file, because that fallback is a real path and
 * not a hypothetical.
 */
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fetchZipMember, readZipDirectory, readZipMember, ZipError } from "../src/zip.js";

interface Member {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly method?: 0 | 8;
  readonly methodOverride?: number;
}

/** A ZIP with stored and deflated members; CRC fields are zero, which the reader never checks. */
function archive(members: readonly Member[]): Uint8Array {
  const chunks: number[] = [];
  const central: number[] = [];
  let offset = 0;
  const u16 = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff];
  const u32 = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
  for (const member of members) {
    const method = member.methodOverride ?? member.method ?? 8;
    const raw = member.bytes;
    const payload = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const name = [...new TextEncoder().encode(member.name)];
    const local = [
      ...u32(0x04034b50),
      ...u16(20),
      ...u16(0),
      ...u16(method),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(payload.length),
      ...u32(raw.length),
      ...u16(name.length),
      ...u16(0),
      ...name,
    ];
    chunks.push(...local, ...payload);
    central.push(
      ...u32(0x02014b50),
      ...u16(20),
      ...u16(20),
      ...u16(0),
      ...u16(method),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(payload.length),
      ...u32(raw.length),
      ...u16(name.length),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(offset),
      ...name,
    );
    offset += local.length + payload.length;
  }
  const directoryOffset = chunks.length;
  const end = [
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(members.length),
    ...u16(members.length),
    ...u32(central.length),
    ...u32(directoryOffset),
    ...u16(0),
  ];
  return new Uint8Array([...chunks, ...central, ...end]);
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

describe("FX06 zip reader", () => {
  const zip = archive([
    { name: "Stone_1K-JPG_Color.jpg", bytes: JPEG },
    { name: "Stone_1K-JPG_NormalDX.jpg", bytes: new Uint8Array(500).fill(7) },
    { name: "Stone.png", bytes: new Uint8Array(64).fill(1), method: 0 },
  ]);

  it("lists the directory with sizes and methods", () => {
    const directory = readZipDirectory(zip);
    expect(directory.entries.map((entry) => [entry.name, entry.size, entry.method])).toEqual([
      ["Stone_1K-JPG_Color.jpg", 12, 8],
      ["Stone_1K-JPG_NormalDX.jpg", 500, 8],
      ["Stone.png", 64, 0],
    ]);
  });

  it("extracts a deflated member and a stored member byte for byte", async () => {
    const directory = readZipDirectory(zip);
    const color = directory.entries.find((entry) => entry.name.endsWith("_Color.jpg"))!;
    expect([...(await readZipMember(zip, color))]).toEqual([...JPEG]);
    const thumbnail = directory.entries.find((entry) => entry.name === "Stone.png")!;
    expect((await readZipMember(zip, thumbnail)).length).toBe(64);
  });

  it("names an unsupported compression method instead of guessing", async () => {
    const weird = archive([{ name: "Stone_Color.jpg", bytes: JPEG, methodOverride: 12 }]);
    const entry = readZipDirectory(weird).entries[0]!;
    await expect(readZipMember(weird, entry)).rejects.toThrow(/compression method 12/);
  });

  it("refuses bytes that are not an archive", () => {
    expect(() => readZipDirectory(new TextEncoder().encode("<html>blocked</html>"))).toThrow(ZipError);
  });

  it("refuses a directory that is not inside the bytes given", () => {
    const tail = zip.slice(zip.length - 40);
    expect(() => readZipDirectory(tail, zip.length - 40)).toThrow(/directory is not inside/);
  });
});

describe("FX06 remote member", () => {
  // The filler member is big enough that fetching one member is visibly cheaper than fetching it whole, **and it comes
  // first**: with the colour map at offset 0 the reader's relative-versus-absolute offset bug was invisible (FX06).
  const zip = archive([
    { name: "Fabric087_1K-JPG_NormalDX.jpg", bytes: new Uint8Array(65536).fill(9), method: 0 },
    { name: "Fabric087_1K-JPG_Color.jpg", bytes: JPEG },
  ]);

  /** A host that honours `Range` the way the measured CDN does. */
  const rangedFetch = (archiveBytes: Uint8Array, log: string[]): typeof fetch =>
    (async (_url: string | URL | Request, init?: RequestInit) => {
      const range = new Headers(init?.headers).get("range") ?? "";
      log.push(range);
      const match = /^bytes=(-?\d*)-(-?\d*)$/.exec(range)!;
      const from = match[1] === "" ? archiveBytes.length - Number(match[2]) : Number(match[1]);
      const to = match[1] === "" ? archiveBytes.length - 1 : Number(match[2]);
      const slice = archiveBytes.slice(from, to + 1);
      return new Response(slice, {
        status: 206,
        headers: {
          "content-range": `bytes ${from}-${to}/${archiveBytes.length}`,
          "content-length": String(slice.length),
        },
      });
    }) as unknown as typeof fetch;

  /** A host that ignores `Range` and sends everything. */
  const wholeFetch = (archiveBytes: Uint8Array, log: string[]): typeof fetch =>
    (async (_url: string | URL | Request, init?: RequestInit) => {
      log.push(new Headers(init?.headers).get("range") ?? "");
      return new Response(archiveBytes, { status: 200, headers: { "content-length": String(archiveBytes.length) } });
    }) as unknown as typeof fetch;

  it("reads one member through ranges, without downloading the archive", async () => {
    const log: string[] = [];
    const member = await fetchZipMember(
      "https://acg-download.example/Fabric087/Fabric087_1K-JPG.zip",
      (name) => /_color\.jpg$/i.test(name),
      { fetch: rangedFetch(zip, log), tailBytes: 128 },
    );
    expect(member.name).toBe("Fabric087_1K-JPG_Color.jpg");
    expect([...member.bytes]).toEqual([...JPEG]);
    expect(member.requests).toBeLessThanOrEqual(4);
    expect(member.transferred).toBeLessThan(zip.length);
    expect(log.every((range) => range.startsWith("bytes="))).toBe(true);
  });

  it("falls back to the whole file when the host ignores Range", async () => {
    const log: string[] = [];
    const member = await fetchZipMember(
      "https://acg-download.example/Fabric087.zip",
      (name) => /_color\.jpg$/i.test(name),
      { fetch: wholeFetch(zip, log) },
    );
    expect([...member.bytes]).toEqual([...JPEG]);
    expect(member.requests).toBe(1);
    expect(member.transferred).toBe(zip.length);
  });

  it("names the members it does have when nothing matches", async () => {
    const log: string[] = [];
    await expect(
      fetchZipMember("https://acg-download.example/x.zip", (name) => name.endsWith(".exr"), {
        fetch: rangedFetch(zip, log),
        tailBytes: 128,
      }),
    ).rejects.toThrow(/holds no member for this kind\. It lists: Fabric087_1K-JPG_NormalDX\.jpg, Fabric087_1K-JPG_Color\.jpg/);
  });

  it("carries the status so an expired token can be re-resolved", async () => {
    const forbidden = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    await expect(fetchZipMember("https://acg-download.example/x.zip", () => true, { fetch: forbidden })).rejects.toMatchObject({
      status: 403,
    });
  });
});
