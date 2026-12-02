/**
 * FX08 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * A plugin manifest's `icon` must be a PNG from 128 to 512 px (the editor's own rule, `PLUGIN_ICON_MIN`/`MAX`); this
 * writes a 256 px material swatch — four tiles in two stone tones on a dark plate — with nothing but `node:zlib`.
 * There is no image library in this repository and an icon is not worth adding one for.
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

const PLATE: readonly [number, number, number] = [0x22, 0x26, 0x2c];
const TILES: readonly (readonly [number, number, number])[] = [
  [0xc9, 0xa2, 0x7a],
  [0xe4, 0xc9, 0xa8],
  [0xe4, 0xc9, 0xa8],
  [0xc9, 0xa2, 0x7a],
];

/** A 256 px (or `size`) material swatch as PNG bytes: two tones in a 2×2 checker, a dark plate, a 4 px gutter. */
export function materialSwatchIcon(size = 256): Uint8Array {
  const gutter = Math.max(2, Math.round(size / 64));
  const edge = Math.round(size / 16);
  const half = Math.round((size - 2 * edge - gutter) / 2);
  const tiles = [
    { x: edge, y: edge },
    { x: edge + half + gutter, y: edge },
    { x: edge, y: edge + half + gutter },
    { x: edge + half + gutter, y: edge + half + gutter },
  ];
  const raw = new Uint8Array(size * (1 + size * 4));
  let at = 0;
  for (let y = 0; y < size; y += 1) {
    raw[at] = 0; // filter: none
    at += 1;
    for (let x = 0; x < size; x += 1) {
      let colour = PLATE;
      for (const [index, tile] of tiles.entries()) {
        if (x >= tile.x && x < tile.x + half && y >= tile.y && y < tile.y + half) {
          // A one-pixel bevel keeps the tiles legible at 32 px, where a flat checker turns into a grey square.
          const bevel = x === tile.x || y === tile.y || x === tile.x + half - 1 || y === tile.y + half - 1;
          const base = TILES[index]!;
          colour = bevel ? [(base[0] + PLATE[0]) >> 1, (base[1] + PLATE[1]) >> 1, (base[2] + PLATE[2]) >> 1] : base;
        }
      }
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
