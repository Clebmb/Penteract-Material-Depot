/**
 * PH13 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * 3DTextures.me publishes square tiles of scanned materials with visible grout, so the icon is a 3×3 grid of tiles in
 * the store's own greys and tans. 256 px, because a plugin manifest's icon must be a PNG from 128 to 512 px;
 * `framework/tooling/png.ts` writes the file.
 */
import { grain, pngOf, type Rgb } from "../../framework/tooling/png.js";

const TILES: readonly Rgb[] = [
  [0x9a, 0x8f, 0x82],
  [0x84, 0x7a, 0x6e],
  [0xa8, 0x9c, 0x8c],
  [0x77, 0x6f, 0x66],
  [0x8f, 0x84, 0x77],
  [0x9e, 0x92, 0x83],
  [0x6f, 0x68, 0x60],
  [0xa2, 0x96, 0x87],
  [0x8a, 0x80, 0x74],
];

const GROUT: Rgb = [0x35, 0x32, 0x2e];

/** Nine tiles at `size` px, with grout between them and a grain inside each. */
export function stampIcon(size = 256): Uint8Array {
  const grout = Math.max(2, Math.round(size * 0.015));
  const cell = (size - grout * 2) / 3;
  return pngOf(size, (x, y) => {
    const column = Math.min(2, Math.floor(x / (cell + grout)));
    const row = Math.min(2, Math.floor(y / (cell + grout)));
    if (x % (cell + grout) >= cell || y % (cell + grout) >= cell) return GROUT;
    const base = TILES[row * 3 + column]!;
    const shade = 0.82 + grain(Math.floor(x / 3), Math.floor(y / 3), row * 3 + column) * 0.26;
    return [
      Math.min(255, Math.round(base[0] * shade)),
      Math.min(255, Math.round(base[1] * shade)),
      Math.min(255, Math.round(base[2] * shade)),
    ];
  });
}
