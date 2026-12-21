# The shared camera (`shared/camera/`)

Camera moves, lens math, focus and optional depth of field for Three.js scenes, computed from the frame number alone. Any frame can be drawn on its
own, in any order, and gives the same picture: there is no damping, no state and no clock. It is optional. A film can
keep setting its camera by hand, as the starter does with its own `Cam`.

The example film is [`films/cinematic-lab`](../films/cinematic-lab/src/index.tsx), a test film, not a showcase. It
has four 5-second beats, each with the camera grammar that serves it:

| Beat | Domain | Move | Lens | Why |
|---|---|---|---|---|
| Gear train: 12 teeth drive 24 | technology | `static` | 50 mm | the viewer must read labels; nothing moves but the gears |
| Arcade across a valley | history | `crane` up, target held | 24 mm | a reveal: from the river among the arches to the channel on top and the valley beyond |
| Leaf on a stream | nature | `truck` at the water's speed | 85 mm | tracking: the leaf keeps its place while the banks slide past |
| Leaf caught against a stone | nature | `static`, focus pulled from reeds to the leaf | 50 mm f/4, depth of field | attention moves without moving the camera |

```bash
pnpm render cinematic-lab still film 2 7.6 12.5 15.5 18.5   # stills
pnpm render cinematic-lab still rack-sharp 0.5 3.5          # the focus-pull beat without depth of field
pnpm render cinematic-lab vid film lab 0 20                  # the whole film, 20 s
```

## Use it in a scene

```tsx
import {fovFromFocalLength, type CameraMove} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';

const move: CameraMove = {
  kind: 'crane',
  from: {position: [10, 4.6, 27], target: [0, 13, 0], fovDegrees: fovFromFocalLength(24, 16 / 9)},
  height: 22,
  fromFrame: 18,
  toFrame: 128,
  ease: 'cubic-in-out',
};

<ThreeCanvas …>
  <ShotCamera move={move} />
  …
</ThreeCanvas>
```

`ShotCamera` uses the shot's own frame (`useCurrentFrame()`, which starts at 0 inside a `Sequence`). A move that cannot
work stops the render with the reason instead of drawing a wrong picture: a dolly through its target, a tilt over the
top, a field of view out of range, a number that is not finite.

## Poses

A pose is where the camera is, what it looks at, and its lens:

| Key | Meaning |
|---|---|
| `position`, `target` | points in scene units; they must differ |
| `up` | default `[0, 1, 0]`; must not point along the line of sight (for a view straight down, use `[0, 0, -1]`) |
| `fovDegrees` | vertical field of view, 1–170, as `THREE.PerspectiveCamera.fov` |
| `rollDegrees` | turns the camera around its line of sight, like `camera.rotateZ` |

Conventions are Three.js's own: right-handed, Y up, angles in degrees. The unit tests compare against a real
`THREE.PerspectiveCamera`.

## Moves

Every move starts from a pose and changes one thing, so its name says what happens. It runs from `fromFrame` (default
0) to `toFrame` and holds the start pose before and the end pose after. That gives the hold before and after a reveal.

| Move | Amount | What changes | Use it for |
|---|---|---|---|
| `static` | n/a | nothing | evidence, diagrams, labels to read |
| `pan` | `degrees`, left is positive | the camera turns around its up axis, in place | following a line across a scene, revealing what is beside |
| `tilt` | `degrees`, up is positive | the camera turns up or down, in place | height: a tower, a cliff, a tree |
| `dolly` | `distance`, towards the target is positive | the camera moves along its line of sight; the lens stays | approaching a detail; perspective changes |
| `zoom` | `toFovDegrees` | only the lens; the camera stays | reframing without changing perspective (not a dolly) |
| `truck` | `distance`, right is positive | camera and target move sideways together | tracking along a subject, parallax |
| `pedestal` | `distance`, up is positive | camera and target move up together | rising along a subject |
| `crane` | `height`, up is positive | the camera rises, still looking at the target | reveals: from inside a place to its context |
| `arc` | `degrees`, anticlockwise from above is positive | the camera circles the target | showing a form's other side; use it only when that reveals something |
| `path` | `keys: [{frame, pose}, …]` | eased from key to key | anything else: a combination, a route you design |

`ease` is one of `linear` (constant speed: tracking, machines), `sine-in-out` (the default: from rest to rest),
`cubic-in`, `cubic-out` or `cubic-in-out`. A path eases each segment from key to key, so it comes to rest at every
key unless the ease is `linear`.

Tracking a moving subject does not need a solver when its path is known. The lab's leaf moves at a constant speed, and
a `linear` truck with the same distance keeps it in place in the frame.

## Lenses

```ts
fovFromFocalLength(50, 16 / 9)   // 22.9°: a 16:9 frame cut from the full 36 mm width of a full-frame sensor
fovFromFocalLength(50, 9 / 16)   // 39.6°: the camera turned on its side for a vertical frame
fovFromFocalLength(50, 16 / 9, {fit: 'height'})   // 27.0°: the 24 mm sensor height spans the frame height
focalLengthFromFov(22.9, 16 / 9) // about 50 mm
```

The sensor defaults to full frame (36 × 24 mm) and can be given as `{sensor: {width, height}}`. `fit` says how the
frame is cut from it:
- `auto` (default): the sensor's long side spans the frame's long side.
- `width` or `height`: that side of the sensor spans the same side of the frame.

A focal length here is only framing. It does not blur, distort or change perspective; moving the camera changes
perspective. Blur comes only from `<DepthOfField>` (below).

### Lenses named by use

`LENSES` in `optics.ts` are starting points named by what the shot is for, on a full-frame sensor:

| Name | Lens | For |
|---|---|---|
| `wide-context` | 24 mm f/8 | a place and its surroundings, deep focus |
| `documentary-normal` | 35 mm f/5.6 | the everyday documentary view |
| `standard` | 50 mm f/5.6 | people and objects at a natural perspective |
| `detail` | 85 mm f/4 | a detail set apart from its background |
| `telephoto` | 135 mm f/5.6 | distant subjects, compressed depth |

Override any value: `{...LENSES.detail, fNumber: 2.8}`. `lensFov(name, aspect)` gives the field of view for the
camera. The apertures keep labels and diagrams readable; open them up only where the story needs a separated subject.

## Focus and depth of field

Depth of field is **off unless a scene adds it**. Put `<DepthOfField>` inside the canvas, after the camera:

```tsx
import {DepthOfField} from '../../../shared/camera/DepthOfField.tsx';
import {LENSES, type FocusPlan} from '../../../shared/camera/optics.ts';

const lens = {...LENSES.standard, fNumber: 4};
const focus: FocusPlan = {pull: {from: {point: [3.97, 0.62, 2.8]}, to: {point: leaf}, fromFrame: 48, toFrame: 88}};

<ShotCamera move={{kind: 'static', pose: {…, fovDegrees: lensFov(lens, 16 / 9)}}} />
<DepthOfField lens={lens} focus={focus} />
```

`<DepthOfField>` is the scene's final pass with depth of field only. To grade the same picture, use
`<FinalPass depthOfField={{lens, focus}} grade={…}>` instead ([looks.md](looks.md)): a scene has one final pass.

Focus is one target or a pull between two, like a camera move:
- **Targets:** `{distance}` in scene units, or `{point}`, which is measured along the line of sight (the plane of
  focus is flat, as with a real lens).
- **Pulls:** a pull holds before `fromFrame` and after `toFrame`. It eases in dioptres (1 / distance), as a focus
  ring turns, so the blur changes evenly.
- **Moving subjects:** pass the subject's point at the current frame.

The blur of each pixel is the thin-lens blur disc for its depth: `f² / (N (s − f)) · |d − s| / d`. That is the formula
depth-of-field tables use. `depthOfField(lens, focus)` gives the near and far limits of acceptable sharpness and the
hyperfocal distance. Things to know:
- **Scale:** the blur depends on real distances. Say how long a scene unit is with `metresPerUnit` (default 1).
- **Focal length:** give the camera the field of view of the lens's focal length (`lensFov`). With another field of
  view, the blur is that of a different sensor size.
- **Maximum blur:** `maxBlur` (default 0.012 of the frame height, 13 px at 1080p) caps the blur radius. Beyond it,
  everything blurs equally, so choose an aperture whose blur stays under it. The cost grows with its square:
  measurements are in [the slice 10 report](phase-3b-optics-report.md).
- **HTML is never blurred:** captions and labels are drawn over the canvas.
- **A frame stands alone:** the blur reads only this frame's colour and depth, sampled on a fixed spiral (Gustafsson's
  single-pass gather). A sharp object keeps its edge against a blurred background.
- **Transparent surfaces:** water and glass write depth, so what is seen through them is blurred at the surface's
  distance.
- **No silent fallback:** it needs WebGL 2 with float render targets. Without them it stops the render with the
  reason instead of drawing a sharp frame.

The f-number only sets the depth of field. Exposure, shutter speed and motion blur are not simulated, and there is no
shutter setting: a parameter that changed nothing would mislead. Bokeh shape, aberrations, focus breathing and
vignetting are not modelled either.

The pass draws the frame with R3F's `useFrame` at priority 1, its only way to replace the draw step. It reads no
clock and keeps nothing between frames. Films should still not animate with `useFrame`.

## Labels that follow objects

`projectToScreen(pose, point, aspect)` gives where a point of the scene appears: `x` and `y` from 0 to 1, plus
`visible`. The lab's `Label` component uses it with the same move as the camera, so a label stays on its object while
the camera moves and disappears when the object leaves the picture. Labels drawn this way are HTML: they stay sharp
and are never blurred or lit by the scene.

## Orthographic views

For diagrams, plans and isometric dioramas, where sizes should compare anywhere in the picture, give a pose a
`viewHeight`: the picture is that many scene units tall at any distance, and `fovDegrees` is not used. This is the
roadmap's "orthographic explanation" lens (L5).

```tsx
// An isometric view, 35.26° down from the south-east, 11.5 units tall.
const move: CameraMove = {
  kind: 'arc',
  from: {position: [17.3, 14.1, 17.3], target: [0, 0, 0], fovDegrees: 30, viewHeight: 11.5},
  degrees: -20,
  toFrame: 180,
};
// The canvas must be made orthographic: <ThreeCanvas orthographic …> (the lab's <Stage orthographic>).
<ShotCamera move={move} near={0.1} far={100} />
```

- **Moves:** pan, tilt, arc, truck, pedestal and crane work as usual. A dolly moves the camera, but an orthographic
  picture does not change size with distance.
- **Size changes:** use a path whose keys have different `viewHeight` values; it eases between them. A `zoom` is
  refused, because there is no field of view to change.
- **One kind per path:** a path cannot mix orthographic and perspective keys.
- **The canvas must match:** `ShotCamera` stops the render when the move and the canvas camera are of different
  kinds.
- **Labels:** `projectToScreen` handles both kinds of view, so labels stay on their objects.
- **Depth of field:** it needs a perspective camera, and the final pass refuses it here.

The lab's `styles` composition (12–18 s) uses an orthographic view.

## Not in this version

- Moves on a curve through keys (splines), a camera that follows a target whose path is not known in advance, and
  seeded handheld shake. These are the roadmap's tier B; they will come when a film needs them.
- A camera in JSON project films: the built-in JSON scene types are 2D (`title`, `image-caption`, `stat`), so there is
  no 3D scene to point it at yet. A custom scene type can use `ShotCamera` today.
- Motion blur (roadmap L4). The roadmap asks for it only after a measured need, and none of the lab's beats needs it
  yet. Done properly, it means drawing several sub-frames per frame.
- Depth of field in an orthographic view: the final pass refuses it.
- Lens distortion, anamorphic squeeze and bokeh shapes.
- Collision checks against the scene. Check the stills, as AGENTS.md asks.
