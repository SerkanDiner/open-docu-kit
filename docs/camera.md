# The shared camera (`shared/camera/`)

Camera moves and lens math for Three.js scenes, computed from the frame number alone. Any frame can be drawn on its
own, in any order, and gives the same picture: there is no damping, no state and no clock. It is optional. A film can
keep setting its camera by hand, as the starter does with its own `Cam`.

The example film is [`films/cinematic-lab`](../films/cinematic-lab/src/index.tsx), a test film, not a showcase. It
has three 5-second beats, each with the camera grammar that serves it:

| Beat | Domain | Move | Lens | Why |
|---|---|---|---|---|
| Gear train: 12 teeth drive 24 | technology | `static` | 50 mm | the viewer must read labels; nothing moves but the gears |
| Arcade across a valley | history | `crane` up, target held | 24 mm | a reveal: from the river among the arches to the channel on top and the valley beyond |
| Leaf on a stream | nature | `truck` at the water's speed | 85 mm | tracking: the leaf keeps its place while the banks slide past |

```bash
pnpm render cinematic-lab still film 2 7.6 12.5     # three stills
pnpm render cinematic-lab vid film lab 0 15          # the whole film, 15 s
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
perspective. Depth of field, motion blur and lens distortion are not part of this module.

## Labels that follow objects

`projectToScreen(pose, point, aspect)` gives where a point of the scene appears: `x` and `y` from 0 to 1, plus
`visible`. The lab's `Label` component uses it with the same move as the camera, so a label stays on its object while
the camera moves and disappears when the object leaves the picture. Labels drawn this way are HTML: they stay sharp
and are never blurred or lit by the scene.

## Not in this version

- Moves on a curve through keys (splines), a camera that follows a target whose path is not known in advance, and
  seeded handheld shake. These are the roadmap's tier B; they will come when a film needs them.
- A camera in JSON project films: the built-in JSON scene types are 2D (`title`, `image-caption`, `stat`), so there is
  no 3D scene to point it at yet. A custom scene type can use `ShotCamera` today.
- Depth of field, motion blur, lens distortion and orthographic presets (roadmap 3B, beyond the focal-length math).
- Collision checks against the scene. Check the stills, as AGENTS.md asks.
