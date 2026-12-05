# Poly Haven Materials — the second store

The proof that this plugin project is a framework and not one store's script. Everything here is a provider: a
`provider.json`, an adapter, an icon, a packaging entry point and one relay entry. Nothing in `framework/`, `relay/` or the
editor knows this store's name, and `tests/polyhaven-second-store.spec.ts` shows both stores installed side by side.

- Licence: **CC0 1.0** (`https://polyhaven.com/license`). "Assets from Poly Haven (polyhaven.com), CC0 1.0."
- One host, `polyhaven-materials.*`, because this store offers **textures only**.
- Search is an index over the store's whole catalogue (874 textures, 860,103 B, measured 2026-12-02), cached ten minutes; `category` and `sort`
  are answered by the adapter because the API has no search endpoint.
- A material import is one CDN file: `diff_png["1k"].jpg`, 1024×1024, 769 KB for `church_bricks_02`.
- **A texture is a set.** `/files/<id>` lists `nor_gl` (the glTF-convention normal), `Rough`, `AO` and the packed
  `arm`/`rough_ao` beside the colour map. `provider.json` declares `materialMaps: ["normalMap", "roughnessMap", "aoMap"]`;
  the relay serves each at `/v1/assets/{id}/map/{channel}?size=…`, and the editor imports whatever the panel asks for as
  one palette row. `nor_dx`, `arm` and `rough_ao` are **not** served: the first is DirectX tangent space, the other two
  publish no channel order (F36 in [docs/CAPABILITIES.md](../../docs/CAPABILITIES.md)). 2K normals exceed the per-image
  envelope and are refused by name. The measurements, the cost of a set and the panel work are
  [POLYHAVEN-ROADMAP.md](../../POLYHAVEN-ROADMAP.md) PH02–PH04.

## No skies, by measurement

Poly Haven's only LDR option is a full-resolution tone-mapped JPEG: 16,384×8,192 to 24,576×12,288, 6.65 MB to 37.6 MB. The
editor reads a sky at most 8,192 px wide and embeds at most 4,000,000 characters, so no Poly Haven sky fits. The provider
declares `kinds: ["material"]` and `adapter.ts`'s `sky()` says so in a sentence. Details in
[LICENCE.md](LICENCE.md) and [fixtures/TRANSPORT.md](fixtures/TRANSPORT.md).

## Build and run

```
cd .plugins/AmbientCG
npx esbuild providers/polyhaven/package.ts --bundle --platform=node --format=esm --outfile=.cache/build/package-polyhaven.mjs
node .cache/build/package-polyhaven.mjs --host <materials-host> --out .cache/package

npx esbuild providers/polyhaven/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/poly-worker.mjs
RELAY_PORT=8803 MATERIAL_HOST=<materials-host> node providers/polyhaven/dev.mjs
```

`npx vitest run --root .plugins/AmbientCG providers/polyhaven` runs this adapter's offline suite; the browser journey is
`npx playwright test tests/polyhaven-second-store.spec.ts`.
