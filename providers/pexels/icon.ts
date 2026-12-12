/**
 * PH18 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * Pexels is a photograph library whose name is a camera, so the icon is a camera: a body, a lens ring, a glass circle and a
 * flash. 256 px, because a plugin manifest's icon must be a PNG from 128 to 512 px; `framework/tooling/png.ts` writes it.
 */
import { grain, pngOf, type Rgb } from "../../framework/tooling/png.js";

const BODY: Rgb = [0x1f, 0x5f, 0x5a];
const BODY_DARK: Rgb = [0x16, 0x46, 0x42];
const RING: Rgb = [0xd9, 0xe6, 0xe4];
const GLASS: Rgb = [0x2a, 0x7f, 0x9a];
const GLASS_LIGHT: Rgb = [0x8f, 0xd0, 0xe2];
const FLASH: Rgb = [0xf4, 0xd9, 0x6a];
const BACKDROP: Rgb = [0x0d, 0x2b, 0x29];

/** A camera at `size` px: rounded body, lens, glass, flash, and the name's own green. */
export function cameraIcon(size = 256): Uint8Array {
  const pad = size * 0.1;
  const bodyTop = size * 0.32;
  const bodyBottom = size * 0.82;
  const lensX = size * 0.5;
  const lensY = size * 0.57;
  const lensR = size * 0.19;
  const glassR = size * 0.13;
  const flashX = size * 0.79;
  const flashY = size * 0.22;
  return pngOf(size, (x, y) => {
    const inBody = x >= pad && x < size - pad && y >= bodyTop && y < bodyBottom;
    const inBump = y >= bodyTop - size * 0.1 && y < bodyTop && x >= size * 0.36 && x < size * 0.64;
    if (!inBody && !inBump) {
      // `pngOf` takes a colour from every pixel, so the backdrop is drawn rather than skipped.
      const shade = 0.94 + grain(Math.floor(x / 7), Math.floor(y / 7), 5) * 0.1;
      return [Math.round(BACKDROP[0] * shade), Math.round(BACKDROP[1] * shade), Math.round(BACKDROP[2] * shade)];
    }
    const lensDistance = Math.sqrt((x - lensX) ** 2 + (y - lensY) ** 2);
    if (lensDistance < glassR) {
      // A light from the top left, so the glass reads as glass.
      const shine = (x - lensX + lensR) / (lensR * 2);
      const mix = Math.max(0, Math.min(1, shine * 0.8 + 0.1));
      return [
        Math.round(GLASS[0] * (1 - mix) + GLASS_LIGHT[0] * mix),
        Math.round(GLASS[1] * (1 - mix) + GLASS_LIGHT[1] * mix),
        Math.round(GLASS[2] * (1 - mix) + GLASS_LIGHT[2] * mix),
      ];
    }
    if (lensDistance < lensR) return RING;
    if (Math.sqrt((x - flashX) ** 2 + (y - flashY) ** 2) < size * 0.030) return FLASH;
    const shade = 0.94 + grain(Math.floor(x / 6), Math.floor(y / 6), 11) * 0.12;
    const base = y > size * 0.7 ? BODY_DARK : BODY;
    return [Math.round(base[0] * shade), Math.round(base[1] * shade), Math.round(base[2] * shade)];
  });
}
