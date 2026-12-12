/**
 * PH12 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * cgbookcase's shelves are scanned building materials, so the icon is four vertical planks with a grain, separated by dark
 * gaps. 256 px, because a plugin manifest's icon must be a PNG from 128 to 512 px; `framework/tooling/png.ts` writes the
 * file.
 */
import { grain, pngOf, type Rgb } from "../../framework/tooling/png.js";

const PLANKS: readonly Rgb[] = [
  [0x8a, 0x63, 0x3f],
  [0xa7, 0x7c, 0x52],
  [0x6f, 0x4e, 0x35],
  [0x93, 0x6d, 0x49],
];

const GAP: Rgb = [0x24, 0x1f, 0x1b];

/** Four planks at `size` px, with dark gaps between them and a vertical grain inside each. */
export function tileIcon(size = 256): Uint8Array {
  const gap = Math.max(2, Math.round(size * 0.02));
  const width = Math.round((size - gap * 3) / 4);
  return pngOf(size, (x, y) => {
    const plank = Math.min(3, Math.floor(x / (width + gap)));
    if (x % (width + gap) >= width || x >= size - gap) return GAP;
    const base = PLANKS[plank]!;
    // Grain runs along the plank, so it varies with x more than with y.
    const shade = 0.78 + grain(Math.floor(x / 2), y, plank + 1) * 0.3 + grain(x, 0, 7) * 0.08;
    return [
      Math.min(255, Math.round(base[0] * shade)),
      Math.min(255, Math.round(base[1] * shade)),
      Math.min(255, Math.round(base[2] * shade)),
    ];
  });
}
