# The recipe

## 1. Script

- Open with the strangest true moment, as an event. The Apple film opens with "He owned ten percent of Apple. He sold it for eight hundred dollars."
- Plant a question early and answer it later. In the same film the man's name comes 22 seconds after the hook.
- One idea per sentence. About 2.5 spoken words per second.
- Keep a source next to every fact. Say it when something is legend or disputed.
- Decide what you will **not** show. The Yusuf film shows no prophet: footprints, a shirt, a light and an empty throne tell the story. It uses no synthetic Quran recitation.

## 2. Voice, then clock

Make the narration first and transcribe it with word times. The picture follows the voice, never the other way round.

Write down the start and end of every sentence. That table is your shot list.

## 3. Shot list

For every sentence, finish this line: *"The viewer sees ___, which proves ___."*

Rules that came from real viewer notes:

| Note from the viewer | Rule |
|---|---|
| "Brothers", and we saw one man | Count the people in the sentence, then in the picture |
| "Years later in a palace", and a tourist walked by | No modern clothes, cars, drones or logos in old stories |
| A pizza oven in ancient Egypt | Watch each stock clip to the end before using it |
| Same well, same desert again | Never use an asset twice. Keep a list |
| The title was jerky | Draw titles inside the scene, not as an image on top |
| The dream was only stars | Show the thing that is said: eleven stars, the sun, the moon |

Change the shot every 2 to 6 seconds. Alternate near and far, still and moving, warm and cold.

## 4. Scenes

Each scene is one React component with one GSAP timeline:

```tsx
const s = useGsap({x: -4, title: 0}, (tl, s) => {
  tl.to(s, {x: 3, duration: 4, ease: 'sine.inOut'}, 0)
    .to(s, {title: 1, duration: 1, ease: 'power3.out'}, 0.7);
});
```

The timeline is paused and moved to the current frame. So every frame can be drawn alone, in any order, and always looks the same. Never use `Math.random()`, `Date` or `useFrame`; use Remotion's `random('seed')` and `useCurrentFrame()`.

Building blocks to borrow:

| What | Where |
|---|---|
| Night sky, tents, caravan, palace hall, chests, fire, crowd | `films/yusuf/src/kit.tsx` |
| Map with a route that draws itself | `MapRoute` in `films/yusuf/src/p12.tsx` |
| Chapter line at the bottom of the screen | `Story` in `films/yusuf/src/scenes.tsx` |
| Flat photo turned into 3D with a depth map | `useObj` in `films/apple-50/src/scenes.tsx` |
| Flight from space down to one street | `MapScene` in `films/apple-50/src/scenes.tsx` |
| Year ruler, word-by-word subtitles | `Ruler` in `films/apple-50/src/index.tsx`, `src/subs.ts` |
| Like and follow ending | `Outro` in `films/yusuf/src/p7.tsx` |

Things that make cheap 3D look good: one strong light and a weak second one, fog or haze, dust in the air, film grain, a slow camera that never stops, and silhouettes instead of faces.

Traps we fell into:

- `pow()` of a negative number in a shader gives black holes. Clamp first.
- Do not name shader variables `h` or `n` if your noise functions use those names.
- Faces in shadow look like holes. Wrap them in a scarf.
- Wait for fonts and textures with `delayRender`, or the first frames are wrong.

## 5. Look before you render

```bash
npm run render -- my-film still film 1 3.5 8
```

Check stills at full size, then render in pieces, so one mistake costs one piece. Expect around one second per Full HD frame on two CPU cores.

## 6. Stock footage

Use it for what is hard in 3D: hands, water, animals, fire, real faces in crowds. The finished Yusuf film has 11 stock clips; the rest is code. See [PEXELS.md](PEXELS.md).

## 7. Sound

- Music sits well below the voice and ducks under every sentence.
- Leave half a second of quiet before the biggest reveal.
- One small effect per important moment: a door, a coin, wind.
- `films/apple-50/music.py` shows how to write an original score in NumPy.

## 8. A talking host (optional)

The Curious Fox appears at the start, middle and end of the Apple film.

1. Make one picture of the host, and reuse it every time.
2. Generate a clip from that picture as the first frame, about 5 seconds, with the exact line.
3. Replace the clip's voice with your narrator, so host and narrator sound the same.
4. Do not stretch words to fit the lips. "Vaaan" sounds strange. Make the clip again instead.

## 9. Assemble and check

Make a contact sheet and go through it sentence by sentence. Ask of each frame: would this picture make sense with the sound off?

Then listen once with your eyes closed: names, numbers, loud words, gaps.

## 10. Publish

- Put sources and photo credits in the description.
- Tell viewers when voices or characters are made with AI, and answer YouTube's altered content question honestly.
- Read title, description and date once more before you press the button.
