# Registered assets: models and textures by id and revision

A film lists the models and textures it uses in `films/NAME/assets.json`. A scene asks for an asset by **id and revision**, never by file name and never for "the latest". A changed model is a new revision, so a shot made with revision 1 keeps revision 1.

| Module | What it does |
|---|---|
| `shared/assets/manifest.ts` | the rules of `assets.json`; resolving an id and revision (pure: Node and the browser share it) |
| `src/assets/registry.ts` | checks the files on disk; makes generated models; the final-export checks; attribution |
| `src/assets/models.ts`, `glb.ts` | models the kit makes itself, written as glTF 2.0 binaries |
| `shared/assets/useModel.ts` | loads a model in a film, checked against its SHA-256, one copy per use |

## assets.json

```json
{
  "assets": [
    {
      "id": "amphora",
      "revision": 1,
      "kind": "model",
      "file": "models/amphora-r1.glb",
      "sha256": "44f06ae0b58cd923992399fb0dc0ca9c30321153df5e8ae2a314e2ca9847e2ec",
      "bytes": 197684,
      "variants": ["clean", "weathered"],
      "licence": {"status": "own", "author": "open-docu-kit (made by src/assets/models.ts)"},
      "generator": "amphora"
    }
  ]
}
```

The fields:
- **`id`:** lower-case letters, digits and `-`.
- **`revision`:** a whole number from 1. The same id and revision may appear only once.
- **`kind`:** `model` (`.glb`) or `texture` (`.png`, `.jpg`, `.webp`).
- **`file`:** a path under `films/NAME/public/`. Only plain names separated by `/` are allowed: no `..`, no absolute path, no names that start with a dot. Each revision has its own file.
- **`sha256`, `bytes`:** the exact file. A file that differs is refused, both by the final-export check and by the browser when it loads it.
- **`variants`:** the names a scene may ask for (materials, states). Any other name is refused.
- **`licence.status`:**
  - `own`: made for the film or by the kit.
  - `approved`: needs `name` and `source`, and usually a `credit`.
  - `pending`: not cleared; usable in previews only.
  - `refused`: never usable, not even in a preview.
- **`generator`:** set when the kit makes the file itself. `pnpm run setup` (after every install) writes it if it is missing. If the generator would make different bytes from the pinned ones, setup refuses and asks for a new revision.

Model files are not committed (`.gitignore`: `films/*/public/models/`): generated ones are remade by setup, and supplied ones are the author's to provide.

## In a film

```tsx
import {assetManifest, useModel} from '../../../shared/assets/useModel.ts';
import manifestJson from '../assets.json';

const MANIFEST = assetManifest(manifestJson);

const Amphora = ({variant}) => {
  const object = useModel(MANIFEST, {id: 'amphora', revision: 1, variant}, (mesh, material, v) => {
    mesh.castShadow = true;
    if (v === 'weathered') material.roughness = 0.97;
  });
  return object ? <primitive object={object} /> : null;
};
```

What `useModel` does:
- **Readiness:** it holds the frame (`delayRender`) until the file has loaded and its SHA-256 matches the manifest. A missing or changed file stops the render with the reason.
- **Copies:** each call returns its own copy, so changing one shot's pose or materials never changes another's.
  - Materials are cloned per copy, owned by it, and disposed with it.
  - Geometry is shared and kept for the whole render.
  - Skinned meshes are cloned with their skeletons (three's `SkeletonUtils`). No skinned asset exists yet, so that path is not exercised.
- **Animations and cameras in a file:** ignored, with a warning. Poses and cameras come from the scene, by frame.
- **Small objects without a registry:** a scene can still build them in code (three's geometries). The registry is for files.

## Final export

`pnpm render FILM … --strict-assets` (or `STRICT_ASSETS=1`) refuses, before the browser starts, a film whose registered assets are:
- missing;
- not the pinned bytes;
- a link out of `public/`;
- not cleared (licence not `own` or `approved`).

It never downloads anything: it says what to fix. The photo checks are unchanged.

Every video piece (`pnpm render FILM vid …`) of a film with `assets.json` also writes `films/FILM/out/ATTRIBUTION.md`, which credits every registered asset. The kit never publishes it.

## Not here yet

- **Textures in films:** the registry accepts, checks and credits textures, but there is no texture loader in films yet. It comes when a film uses a texture file.
- **JSON projects (`pnpm project`):** their scenes are 2D and use no models. Their cache already hashes every asset file a project names.
