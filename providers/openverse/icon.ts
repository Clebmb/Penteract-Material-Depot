/**
 * PH16 — the plugin's icon, generated rather than drawn, so a rebuild produces the same bytes.
 *
 * Openverse is a search front end over other people's photographs, so the icon is a magnifier over a picture: a warm
 * frame, a photo-grey field and a dark ring with a handle. 256 px, because a plugin manifest's icon must be a PNG from 128
 * to 512 px; `framework/tooling/png.ts` writes the file.
 */
import { grain, pngOf, type Rgb } from "../../framework/tooling/png.js";

const PHOTO: Rgb = [0x7d, 0x86, 0x91];
const RING: Rgb = [0xf2, 0xf4, 0xf7];
const GLASS: Rgb = [0x4a, 0x6f, 0x8a];

/** A magnifier at `size` px: a ring centred a little above and left of centre, with a handle to the bottom right. */
export function lensIcon(size = 256): Uint8Array {
  const centre = size * 0.42;
  const outer = size * 0.29;
  const inner = size * 0.235;
  const handleFrom = centre + outer * 0.72;
  const handleTo = size * 0.86;
  const thickness = size * 0.075;
  return pngOf(size, (x, y) => {
    const dx = x - centre;
    const dy = y - centre;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // The handle: a thick segment along the diagonal, only outside the ring.
    if (x > handleFrom && y > handleFrom && x < handleTo && y < handleTo) {
      const off = Math.abs((x - y) * 0.7071);
      if (off < thickness) return RING;
    }
    if (distance <= inner) {
      const shade = 0.86 + grain(Math.floor(x / 4), Math.floor(y / 4), 11) * 0.24;
      return [Math.round(GLASS[0] * shade), Math.round(GLASS[1] * shade), Math.round(GLASS[2] * shade)];
    }
    if (distance <= outer) return RING;
    const shade = 0.9 + grain(Math.floor(x / 6), Math.floor(y / 6), 3) * 0.18;
    return [Math.round(PHOTO[0] * shade), Math.round(PHOTO[1] * shade), Math.round(PHOTO[2] * shade)];
  });
}
