/**
 * PH11 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * TextureCan is a texture store, so the icon is what a texture is before anything is mapped: four tiles, each with its own
 * grain, separated by dark grout. 256 px, because a plugin manifest's icon must be a PNG from 128 to 512 px, and nothing
 * but `node:zlib` is used.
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

/** A deterministic value in 0..1 from two integers: the grain has to be the same bytes on every build. */
const noise = (x: number, y: number, seed: number): number => {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = (h * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff;
};

const TILES: readonly (readonly [number, number, number])[] = [
  [0xb2, 0x8a, 0x6a],
  [0x8d, 0x93, 0x84],
  [0xa8, 0x9a, 0x86],
  [0x7e, 0x88, 0x93],
];

/** Four tiles at `size` px, with grout between them and a grain inside each. */
export function tileIcon(size = 256): Uint8Array {
  const grout = Math.max(2, Math.round(size * 0.02));
  const half = Math.round((size - grout) / 2);
  const raw = new Uint8Array(size * (1 + size * 4));
  let at = 0;
  for (let y = 0; y < size; y += 1) {
    raw[at] = 0;
    at += 1;
    for (let x = 0; x < size; x += 1) {
      const column = x < half ? 0 : 1;
      const row = y < half ? 0 : 1;
      const inGrout = x === half || y === half || x === half + 1 || y === half + 1 || x === size - 1 || y === size - 1;
      let colour: readonly number[];
      if (inGrout) {
        colour = [0x2f, 0x2c, 0x2a];
      } else {
        const base = TILES[row * 2 + column]!;
        const grain = 0.82 + noise(x, y, row * 2 + column + 1) * 0.36;
        colour = [
          Math.min(255, Math.round(base[0] * grain)),
          Math.min(255, Math.round(base[1] * grain)),
          Math.min(255, Math.round(base[2] * grain)),
        ];
      }
      raw[at] = colour[0]!;
      raw[at + 1] = colour[1]!;
      raw[at + 2] = colour[2]!;
      raw[at + 3] = 0xff;
      at += 4;
    }
  }

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header.set([8, 6, 0, 0, 0], 8);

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
