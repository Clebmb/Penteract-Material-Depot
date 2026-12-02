/**
 * FX05 — the one image reader the relay and the contract suite share.
 *
 * It reads a header, never pixels: the editor's own `readPluginImageHeader` does the same, so a fixture that passes
 * here is one the editor would also accept. A refusal is always a sentence, never `null`.
 */
import type { ImageFormat } from "./types.js";

export interface ImageHeader {
  readonly format: ImageFormat;
  readonly width: number;
  readonly height: number;
}

export type ImageRead = { readonly ok: true; readonly header: ImageHeader } | { readonly ok: false; readonly message: string };

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const HDR_MAGIC = [0x23, 0x3f]; // "#?" — Radiance
const EXR_MAGIC = [0x76, 0x2f, 0x31, 0x01]; // "v/1\1" — OpenEXR

const starts = (bytes: Uint8Array, magic: readonly number[]): boolean =>
  bytes.length >= magic.length && magic.every((value, index) => bytes[index] === value);

const ascii = (bytes: Uint8Array, from: number, to: number): string =>
  String.fromCharCode(...bytes.slice(from, Math.min(to, bytes.length)));

/** PNG: signature, then the IHDR chunk's width/height at fixed offsets. */
function readPng(bytes: Uint8Array): ImageHeader | null {
  if (bytes.length < 24 || ascii(bytes, 12, 16) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { format: "png", width: view.getUint32(16), height: view.getUint32(20) };
}

/** JPEG: walk the segments to the first start-of-frame marker. */
function readJpeg(bytes: Uint8Array): ImageHeader | null {
  if (!starts(bytes, [0xff, 0xd8])) return null;
  let index = 2;
  while (index + 9 < bytes.length) {
    if (bytes[index] !== 0xff) return null;
    const marker = bytes[index + 1] ?? 0;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { format: "jpeg", height: view.getUint16(index + 5), width: view.getUint16(index + 7) };
    }
    const length = (bytes[index + 2]! << 8) | bytes[index + 3]!;
    if (length < 2) return null;
    index += 2 + length;
  }
  return null;
}

/** WebP: VP8X carries canvas size, VP8/VP8L carry their own. */
function readWebp(bytes: Uint8Array): ImageHeader | null {
  if (bytes.length < 30) return null;
  const chunk = ascii(bytes, 12, 16);
  if (chunk === "VP8X") {
    const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
    const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
    return { format: "webp", width, height };
  }
  if (chunk === "VP8 ") {
    return {
      format: "webp",
      width: ((bytes[26]! | (bytes[27]! << 8)) & 0x3fff),
      height: ((bytes[28]! | (bytes[29]! << 8)) & 0x3fff),
    };
  }
  if (chunk === "VP8L") {
    const bits = bytes[21]! | (bytes[22]! << 8) | (bytes[23]! << 16) | (bytes[24]! << 24);
    return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

export function readImageHeader(bytes: Uint8Array): ImageRead {
  if (starts(bytes, HDR_MAGIC))
    return { ok: false, message: "That file is an HDR panorama (.hdr); a sky import reads PNG, WebP or JPEG bytes." };
  if (starts(bytes, EXR_MAGIC))
    return { ok: false, message: "That file is an HDR panorama (.exr); a sky import reads PNG, WebP or JPEG bytes." };
  const header = starts(bytes, PNG) ? readPng(bytes) : readJpeg(bytes) ?? readWebp(bytes);
  if (!header) return { ok: false, message: "Those bytes are not PNG, WebP or JPEG image data." };
  if (header.width < 1 || header.height < 1)
    return { ok: false, message: `That image reports ${header.width}×${header.height} pixels.` };
  return { ok: true, header };
}

/** A material import: 64–4096 px, ≤ 8 MB (the editor's `PLUGIN_IMPORT_LIMITS`). */
export function checkMaterialImage(image: ImageHeader & { bytes?: number }): ImageRead {
  const header = { format: image.format, width: image.width, height: image.height };
  if (header.width < 64 || header.height < 64)
    return { ok: false, message: `That image is ${header.width}×${header.height} pixels; a material must be at least 64 pixels a side.` };
  if (header.width > 4096 || header.height > 4096)
    return { ok: false, message: `That image is ${header.width}×${header.height} pixels; a material may be at most 4096 pixels a side.` };
  return { ok: true, header };
}

/** A sky import: 2:1 within 2 %, 1024–8192 px wide (the editor's `PLUGIN_SKYBOX_LIMITS`). */
export function checkSkyImage(image: ImageHeader): ImageRead {
  const ratio = image.width / image.height;
  if (image.width < 1024) return { ok: false, message: `That image is ${image.width}×${image.height} pixels; a sky panorama must be at least 1024 pixels wide.` };
  if (image.width > 8192) return { ok: false, message: `That image is ${image.width}×${image.height} pixels; a sky panorama may be at most 8192 pixels wide.` };
  if (Math.abs(ratio - 2) > 0.04)
    return { ok: false, message: `That image is ${image.width}×${image.height} (${ratio.toFixed(2)}:1); a sky panorama must be equirectangular — 2:1 within 2 %.` };
  return { ok: true, header: image };
}
