/**
 * FX12 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * Poly Haven is a panorama name, so the icon is a horizon: a sky gradient, a low sun and a ground band. 256 px, because a
 * plugin manifest's icon must be a PNG from 128 to 512 px; `framework/tooling/png.ts` writes the file.
 */
import { pngOf, type Rgb } from "../../framework/tooling/png.js";

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

const ZENITH: Rgb = [0x1d, 0x3b, 0x6b];
const HORIZON: Rgb = [0xf2, 0xb6, 0x7a];
const SUN: Rgb = [0xff, 0xe9, 0xc4];
const GROUND: Rgb = [0x2b, 0x33, 0x2c];
const SHADE: Rgb = [0x3a, 0x44, 0x38];

/** A horizon at `size` px: sky gradient, a sun disc just above the ground line, a dark foreground band. */
export function horizonIcon(size = 256): Uint8Array {
  const groundTop = Math.round(size * 0.68);
  const sunX = Math.round(size * 0.62);
  const sunY = Math.round(size * 0.5);
  const radius = Math.round(size * 0.11);
  return pngOf(size, (x, y) => {
    if (y >= groundTop) return mix(GROUND, SHADE, (y - groundTop) / (size - groundTop));
    const sky = mix(ZENITH, HORIZON, y / groundTop);
    const distance = Math.hypot(x - sunX, y - sunY);
    return distance <= radius ? mix(SUN, sky, distance / radius) : sky;
  });
}
