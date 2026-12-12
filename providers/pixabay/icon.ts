/**
 * PH17 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * Pixabay is a photograph library, so the icon is a picture in a frame: a matte border, a sky, a hill and a sun. 256 px,
 * because a plugin manifest's icon must be a PNG from 128 to 512 px; `framework/tooling/png.ts` writes the file.
 */
import { grain, pngOf, type Rgb } from "../../framework/tooling/png.js";

const FRAME: Rgb = [0x2f, 0x6b, 0x5e];
const SKY: Rgb = [0x9d, 0xc8, 0xd8];
const HILL: Rgb = [0x3f, 0x76, 0x4a];
const SUN: Rgb = [0xf4, 0xd9, 0x6a];

/** A framed photograph at `size` px: a border, sky above, two hills, and a sun off centre. */
export function frameIcon(size = 256): Uint8Array {
  const border = size * 0.09;
  const inner = size - border;
  const horizon = size * 0.62;
  const sunX = size * 0.68;
  const sunY = size * 0.36;
  const sunR = size * 0.085;
  return pngOf(size, (x, y) => {
    if (x < border || y < border || x >= inner || y >= inner) {
      const shade = 0.92 + grain(Math.floor(x / 5), Math.floor(y / 5), 7) * 0.16;
      return [Math.round(FRAME[0] * shade), Math.round(FRAME[1] * shade), Math.round(FRAME[2] * shade)];
    }
    const sunDistance = Math.sqrt((x - sunX) ** 2 + (y - sunY) ** 2);
    if (sunDistance < sunR) return SUN;
    // Two hills: a wide one at the horizon and a taller one to the left.
    const hillA = horizon - Math.sin(((x - border) / (inner - border)) * Math.PI) * size * 0.16;
    const hillB = horizon + size * 0.05 - Math.cos(((x - border) / (inner - border)) * Math.PI * 1.4) * size * 0.1;
    if (y > hillA || y > hillB) {
      const shade = 0.9 + grain(Math.floor(x / 6), Math.floor(y / 6), 13) * 0.2;
      return [Math.round(HILL[0] * shade), Math.round(HILL[1] * shade), Math.round(HILL[2] * shade)];
    }
    const shade = 0.96 + grain(Math.floor(x / 8), Math.floor(y / 8), 3) * 0.08;
    return [Math.round(SKY[0] * shade), Math.round(SKY[1] * shade), Math.round(SKY[2] * shade)];
  });
}
