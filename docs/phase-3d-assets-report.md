# Slice 12: asset registry and continuity

Roadmap items A1–A5 ([roadmap-status.md](roadmap-status.md)). The guide is [assets.md](assets.md).

## What was built

- **A1:** `films/NAME/assets.json` and its rules (`shared/assets/manifest.ts`). Assets resolve by exact id and revision. The manifest is refused for:
  - unsafe paths;
  - a duplicate id and revision;
  - a file shared between revisions;
  - a bad hash, size or kind;
  - unknown variants;
  - an approved licence without its name and source.
- **A2:** `useModel` loads a registered model:
  - it waits for the file before drawing;
  - it checks the file's SHA-256 in the browser;
  - each use gets its own copy, with materials of its own;
  - skinned meshes are cloned with their skeletons.
- **A3:**
  - Native TSX asks for assets by id and revision.
  - The kit can make a model itself: a manifest `generator`, written by `pnpm run setup`. A small glTF 2.0 writer gives the same bytes on every run, so the manifest can pin them.
  - The first generated model is a simplified Dressel 1 amphora, 1 m tall.
- **A4:** `--strict-assets` also refuses registered assets that are missing, changed, linked out of `public/`, or not cleared. It never downloads.
- **A5:**
  - The lab's `continuity` composition uses the same amphora, revision 1, in two shots:
    - weathered, on its side in a trench, under daylight, with a dolly on 35 mm;
    - clean, in a museum stand, under studio light, with an arc on 85 mm.
  - Every video piece writes `out/ATTRIBUTION.md`.

## Checks

| Check | Result |
|---|---|
| Unit tests | manifest rules, registry on disk (missing, changed, a link out of `public/`, licence), the generated model's pinned bytes and glTF structure, setup making it once, attribution text |
| The model in a real browser | three's `GLTFLoader` loads the generated file in both shots, which independently checks the glTF writer |
| Strict render, good file | renders |
| Strict render, one byte appended | refused before the browser starts, with the hash and size |
| Preview render, the same changed file | refused by the browser's SHA-256 check, with the same reason |
| Setup after deleting the file | remakes a byte-identical file |
| Video piece | writes `ATTRIBUTION.md` crediting the amphora |
| Repeatability | continuity frames byte-identical in another render order; GPU and CPU frames 54.4 dB apart |

## The two shots, inspected

- **Silhouette and size:** both shots show the same object, with the same long neck, two handles, carinated shoulder and spike toe, at the same 1 m scale. In the trench the scale bar sits beside it; in the museum it sits in a stand.
- **Variants:** the weathered variant takes on the soil's colour and loses its sheen; the clean one is the fired-clay colour.
- **Corrections made after the first render:**
  - The find was meant to be partly buried but lay on the ground. It now sits about a third deep.
  - The weathered variant barely differed from the clean one. It is now earthier.
  - The amphora hid the scale bar. The bar now lies beside it.
  - The museum framing cut off the neck and put the caption over the amphora. The camera is now further back.
  - White captions over a white plinth could not be read. The plinth and floor are now dark.
  - The scale bar's black was refused by the material check (1.1 % reflectance, darker than any paint). It is now 3 %.

## Not done, and why

- **Textures in films:** the registry checks and credits them, but no film uses a texture file yet, so there is no texture loader.
- **Skinned meshes:** the cloning path is in place but not exercised, because no skinned asset exists yet.
- **JSON projects:** their scenes are 2D and use no models. Their cache already hashes the bytes of every asset they name.
