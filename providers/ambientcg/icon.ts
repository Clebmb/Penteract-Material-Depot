/**
 * FX08 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * A plugin manifest's `icon` must be a PNG from 128 to 512 px (the editor's own rule, `PLUGIN_ICON_MIN`/`MAX`); this
 * draws a 256 px material swatch — four tiles in two stone tones on a dark plate — and `framework/tooling/png.ts` writes
 * the file. There is no image library in this repository and an icon is not worth adding one for.
 */
import { pngOf, type Rgb } from "../../framework/tooling/png.js";

const PLATE: Rgb = [0x22, 0x26, 0x2c];
const TILES: readonly Rgb[] = [
  [0xc9, 0xa2, 0x7a],
  [0xe4, 0xc9, 0xa8],
  [0xe4, 0xc9, 0xa8],
  [0xc9, 0xa2, 0x7a],
];

/** A 256 px (or `size`) material swatch: two tones in a 2×2 checker, a dark plate, a 4 px gutter. */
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
  return pngOf(size, (x, y) => {
    for (const [index, tile] of tiles.entries()) {
      if (x >= tile.x && x < tile.x + half && y >= tile.y && y < tile.y + half) {
        // A one-pixel bevel keeps the tiles legible at 32 px, where a flat checker turns into a grey square.
        const bevel = x === tile.x || y === tile.y || x === tile.x + half - 1 || y === tile.y + half - 1;
        const base = TILES[index]!;
        return bevel
          ? [(base[0] + PLATE[0]) >> 1, (base[1] + PLATE[1]) >> 1, (base[2] + PLATE[2]) >> 1]
          : base;
      }
    }
    return PLATE;
  });
}
