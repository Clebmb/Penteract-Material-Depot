/**
 * The PNG writer every plugin icon shares.
 *
 * Four stores draw four different 256 px icons, and each carried its own copy of the same encoder: a CRC table, a chunk
 * writer, and the IHDR/IDAT/IEND assembly. The pixels differ; the file format does not. This is the file format.
 *
 * 8-bit RGBA, one IDAT, filter 0, deflated at level 9 — the same bytes the four copies produced, so moving them here left
 * every archive's sha256 unchanged (`tooling/archive-digests.mjs` compares them).
 */
import { deflateSync } from "node:zlib";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Uint8Array): Uint8Array => {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
};

/** A pixel's colour. Alpha is always opaque: a plugin icon sits on the editor's own panel background. */
export type Rgb = readonly [number, number, number];

/** The icon at `size` px, its colour decided per pixel. */
export function pngOf(size: number, pixel: (x: number, y: number) => Rgb): Uint8Array {
  const raw = new Uint8Array(size * (1 + size * 4));
  let at = 0;
  for (let y = 0; y < size; y += 1) {
    raw[at] = 0; // filter: none
    at += 1;
    for (let x = 0; x < size; x += 1) {
      const colour = pixel(x, y);
      raw[at] = colour[0];
      raw[at + 1] = colour[1];
      raw[at + 2] = colour[2];
      raw[at + 3] = 0xff;
      at += 4;
    }
  }

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit, RGBA, deflate, no filter, no interlace

  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", new Uint8Array(deflateSync(raw, { level: 9 }))),
    chunk("IEND", new Uint8Array(0)),
  ];
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

/** A deterministic value in 0..1 from three integers: a grain has to be the same bytes on every build. */
export const grain = (x: number, y: number, seed: number): number => {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
};
