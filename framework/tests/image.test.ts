import { describe, expect, it } from "vitest";
import { checkMaterialImage, checkSkyImage, readImageHeader } from "../src/image.js";
import { EXR, HDR, HTML, jpeg, png } from "./fixtures.js";

describe("FX05 image reader (the editor's own rules, mirrored)", () => {
  it("reads a PNG and a JPEG header without decoding pixels", () => {
    expect(readImageHeader(png(1024, 1024))).toEqual({ ok: true, header: { format: "png", width: 1024, height: 1024 } });
    expect(readImageHeader(jpeg(2048, 1024))).toEqual({ ok: true, header: { format: "jpeg", width: 2048, height: 1024 } });
  });

  it("names HDR and EXR by magic, and a web page as not-an-image", () => {
    expect(readImageHeader(HDR)).toMatchObject({ ok: false, message: expect.stringContaining("HDR panorama (.hdr)") });
    expect(readImageHeader(EXR)).toMatchObject({ ok: false, message: expect.stringContaining("HDR panorama (.exr)") });
    expect(readImageHeader(HTML)).toMatchObject({ ok: false, message: expect.stringContaining("not PNG, WebP or JPEG") });
  });

  it("applies the material bounds: 64–4096 a side", () => {
    expect(checkMaterialImage({ format: "png", width: 64, height: 64 })).toMatchObject({ ok: true });
    expect(checkMaterialImage({ format: "png", width: 32, height: 32 })).toMatchObject({ ok: false });
    expect(checkMaterialImage({ format: "png", width: 4096, height: 4096 })).toMatchObject({ ok: true });
    expect(checkMaterialImage({ format: "jpeg", width: 4097, height: 2048 })).toMatchObject({
      ok: false,
      message: expect.stringContaining("at most 4096"),
    });
  });

  it("applies the sky shape: 2:1 within 2 %, 1024–8192 wide", () => {
    expect(checkSkyImage({ format: "png", width: 2048, height: 1024 })).toMatchObject({ ok: true });
    expect(checkSkyImage({ format: "png", width: 1024, height: 520 })).toMatchObject({ ok: true });
    expect(checkSkyImage({ format: "jpeg", width: 2048, height: 2048 })).toMatchObject({
      ok: false,
      message: expect.stringContaining("1.00:1"),
    });
    expect(checkSkyImage({ format: "png", width: 2048, height: 512 })).toMatchObject({ ok: false });
    expect(checkSkyImage({ format: "png", width: 9000, height: 4500 })).toMatchObject({
      ok: false,
      message: expect.stringContaining("at most 8192"),
    });
    expect(checkSkyImage({ format: "png", width: 1, height: 1 })).toMatchObject({
      ok: false,
      message: expect.stringContaining("at least 1024"),
    });
  });
});
