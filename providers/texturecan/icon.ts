/**
 * PH11 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * TextureCan is a texture store, so the icon is what a texture is before anything is mapped: four tiles, each with its own
 * grain, separated by dark grout. 256 px, because a plugin manifest's icon must be a PNG from 128 to 512 px; the file
 * itself is written by `framework/tooling/png.ts`.
 */
import { grain, pngOf, type Rgb } from "../../framework/tooling/png.js";

const TILES: readonly Rgb[] = [
  [0xb2, 0x8a, 0x6a],
  [0x8d, 0x93, 0x84],
  [0xa8, 0x9a, 0x86],
  [0x7e, 0x88, 0x93],
];

const GROUT: Rgb = [0x2f, 0x2c, 0x2a];

/** Four tiles at `size` px, with grout between them and a grain inside each. */
export function tileIcon(size = 256): Uint8Array {
  const grout = Math.max(2, Math.round(size * 0.02));
  const half = Math.round((size - grout) / 2);
  return pngOf(size, (x, y) => {
    const row = y < half ? 0 : 1;
    const column = x < half ? 0 : 1;
    const inGrout = x === half || y === half || x === half + 1 || y === half + 1 || x === size - 1 || y === size - 1;
    if (inGrout) return GROUT;
    const base = TILES[row * 2 + column]!;
    const shade = 0.82 + grain(x, y, row * 2 + column + 1) * 0.36;
    return [
      Math.min(255, Math.round(base[0] * shade)),
      Math.min(255, Math.round(base[1] * shade)),
      Math.min(255, Math.round(base[2] * shade)),
    ];
  });
}
