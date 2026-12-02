/**
 * FX12 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * Poly Haven is a panorama name, so the icon is a horizon: a sky gradient, a low sun and a ground band, with nothing but
 * `node:zlib`. 256 px, because a plugin manifest's icon must be a PNG from 128 to 512 px.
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

const mix = (a: readonly number[], b: readonly number[], t: number): readonly number[] => [
  Math.round(a[0]! + (b[0]! - a[0]!) * t),
  Math.round(a[1]! + (b[1]! - a[1]!) * t),
  Math.round(a[2]! + (b[2]! - a[2]!) * t),
];

const ZENITH: readonly number[] = [0x1d, 0x3b, 0x6b];
const HORIZON: readonly number[] = [0xf2, 0xb6, 0x7a];
const SUN: readonly number[] = [0xff, 0xe9, 0xc4];
const GROUND: readonly number[] = [0x2b, 0x33, 0x2c];

/** A horizon at `size` px: sky gradient, a sun disc just above the ground line, a dark foreground band. */
export function horizonIcon(size = 256): Uint8Array {
  const groundTop = Math.round(size * 0.68);
  const sunX = Math.round(size * 0.62);
  const sunY = Math.round(size * 0.5);
  const radius = Math.round(size * 0.11);
  const raw = new Uint8Array(size * (1 + size * 4));
  let at = 0;
  for (let y = 0; y < size; y += 1) {
    raw[at] = 0;
    at += 1;
    for (let x = 0; x < size; x += 1) {
      let colour: readonly number[];
      if (y >= groundTop) {
        colour = mix(GROUND, [0x3a, 0x44, 0x38], (y - groundTop) / (size - groundTop));
      } else {
        colour = mix(ZENITH, HORIZON, y / groundTop);
        const distance = Math.hypot(x - sunX, y - sunY);
        if (distance <= radius) colour = mix(SUN, colour, distance / radius);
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
