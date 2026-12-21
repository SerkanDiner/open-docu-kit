# Apollo 8: "There is a Santa Claus": the plan

The Curious Fox · Short for 25 December 2026 · 1080×1920 · 88 s · narrator recorded last

This is the plan the film was built from, in the order it was made (see [docs/STAGES.md](../../docs/STAGES.md)):
the script, the shot list with seconds, the prompts that made **picture references** in ChatGPT, and what each
reference kept and what changed when the shot was built in 3D. The references guided composition, light and colour;
none of them is in the film or in this repository. Every shot is drawn by the code in `src/`.

## 1. Script (189 words)

Times are the narration as placed in the film by `place.py` (start and end of the spoken line, in film seconds).
Each line ends inside its own shot.

| # | Time (s) | Narration |
|---|---|---|
| 1 | 0.25–2.73 | Christmas Day, 1968. |
| 2 | 3.30–7.94 | Three men are behind the Moon. One engine must bring them home. |
| 3 | 8.25–9.89 | Come on, let's open the book. |
| 4 | 11.00–17.31 | December 21st. For the first time, a Saturn V rocket lifts off with people on board. |
| 5 | 17.90–22.24 | Frank Borman, Jim Lovell and Bill Anders are flying to the Moon. |
| 6 | 22.80–27.23 | On Christmas Eve, they slip behind it and fire their engine to stay in orbit. |
| 7 | 28.20–34.98 | Hours later, Bill Anders sees what no one has ever seen: the Earth, rising over the Moon. |
| 8 | 35.30–37.91 | Now it's Christmas, and time to go home. |
| 9 | 38.80–43.78 | Behind the Moon, out of contact, they must fire the same engine again. |
| 10 | 44.20–49.52 | Only this engine can take them out of lunar orbit. If it fails, they stay there. |
| 11 | 50.20–53.38 | In Houston, Mission Control can only wait. |
| 12 | 53.80–58.95 | Three minutes and twenty-three seconds of fire, that no one on Earth can see. |
| 13 | 59.65–62.02 | Then, a voice from behind the Moon: |
| 14 | 62.50–65.69 | "Please be informed, there is a Santa Claus." |
| 15 | 66.10–69.03 | Two days later, they splash down in the Pacific. |
| 16 | 70.10–76.34 | Bill Anders said later: they went to explore the Moon, and what they really discovered was the Earth. |
| — | 77.4–82.0 | *(music only, title card)* |
| 17 | 82.50–85.48 | Tomorrow, another book. See you in the treehouse. |

Line 14 is Lovell's own words, read by the narrator through a radio filter (`place.py`, `RADIO`), and shown on screen as a quote, so it has no subtitle.

## 2. Shot list

One shot per line; the shots and their seconds are fixed before anything is built (`SHOTS` in `src/index.tsx`).
S3 and S18 are the channel's fox pictures (not in this repository, see `photos.json`).

| Shot | Time (s) | Line | What we see | Camera and light |
|---|---|---|---|---|
| S1 Far side | 0.0–3.2 | 1 | The tiny Apollo spacecraft over the dark far side of the Moon, a thin rim of sunlight on the edge, stars | slow push-in, cold rim light |
| S2 Three men | 3.2–8.0 | 2 | Inside the cramped capsule: three astronauts in white suits, amber glow of the instrument panel, the window shows only black | over-the-shoulder, slow drift |
| S3 The fox | 8.0–10.8 | 3 | The fox opens the old book in the treehouse | *our existing fox picture* |
| S4 Liftoff | 10.8–17.7 | 4 | Saturn V on the pad in early-morning sun (launch was 7:51 a.m., about 40 minutes after sunrise); ignition, five engines, fire and steam, it clears the red tower | low angle, tilt up as it rises |
| S5 Leaving Earth | 17.7–22.6 | 5 | The whole blue Earth shrinking behind the spacecraft | camera trails the spacecraft, Earth falls away |
| S6 Behind the Moon | 22.6–28.2 | 6 | The spacecraft slides into the Moon's shadow; its engine glows to brake into orbit | side tracking shot, engine light on the hull |
| S7 Earthrise | 28.2–35.0 | 7 | Half-lit Earth rising over the grey lunar horizon, seen through the capsule window | from inside the cabin, slow push to the window |
| S8 Christmas in orbit | 35.0–38.5 | 8 | Low over the cratered surface at lunar sunrise, long shadows | gliding, warm sunlight on grey |
| S9 Losing the signal | 38.5–44.0 | 9 | The spacecraft heads behind the Moon's edge; the Earth sinks out of sight behind it | wide, Earth sets behind the limb |
| S10 One engine | 44.0–50.0 | 10 | Close-up of the single engine nozzle at the back of the service module, cold metal, stars reflected | slow orbit around the nozzle, tense |
| S11 Houston | 50.0–53.6 | 11 | Mission Control, 1968: rows of consoles with green screens, men in white shirts sitting still, a wall clock | slow dolly along the rows, quiet |
| S12 The burn | 53.6–59.2 | 12 | The engine fires: a blue-white flame lights the spacecraft on the dark far side | wide then closer, flame light flickers |
| S13 A voice | 59.2–62.3 | 13 | The spacecraft comes out from behind the Moon into sunlight; the Earth appears above the edge | camera waits at the limb, spacecraft rises into view |
| S14 Santa Claus | 62.3–65.9 | 14 | The spacecraft heading home toward a small bright Earth, with room for the quote as text | calm, warm, slow push |
| S15 Splashdown | 65.9–69.8 | 15 | The capsule under three red-and-white parachutes over the dark Pacific before dawn, a ship's lights far away | low over the water, looking up |
| S16 The Earth | 69.8–77.4 | 16 | Pull back from the spacecraft until the Earth is a small blue marble alone in black, the Moon's edge below | long slow pull-back |
| S17 Title | 77.4–82.0 | — | Earthrise wide, with room for "Apollo 8 · 21–27 December 1968" | still, gentle star drift |
| S18 Fox end | 82.0–88.0 | 17 | The fox in the treehouse, Like and Subscribe | *our existing end card* |

## 3. Picture references

Made in one ChatGPT chat, so every frame shares one look: paste the style block first, then one frame at a time.
Check the first frame before asking for the rest. Save the answers as `01.png` … `16.png`.

### Style block (paste first)

```
For this whole chat, every image is a frame from the same short animated film. Rules for every image:
- Vertical 9:16 portrait frame.
- Look: cinematic stylized-realistic 3D animation, like a high-end animated feature; soft global illumination, gentle film grain, shallow depth of field.
- Palette: deep space black and navy, cool moon greys, warm amber cabin light; the Earth is the one bright blue thing in the film.
- Era: December 1968, Apollo-era spacecraft, rocket and mission control drawn accurately, but no logos, flags, insignia or readable writing anywhere.
- People are small, seen from behind or in soft shadow; never portraits or likenesses of real people.
- No text, captions, borders or watermarks in the image.
- Keep the middle third of the frame calm and uncluttered, because subtitles will sit there.
Reply "ready" and wait for my first frame.
```

### Frames

**01 — Far side (S1)**
```
Frame 1: The tiny Apollo command and service module drifts above the dark far side of the Moon. Only a thin crescent of sunlight glows along the Moon's curved edge; the rest is deep shadow and craters. Stars fill the sky. No Earth in view. Cold, lonely, quiet. Camera slightly below the spacecraft, looking up at it against the stars.
```

**02 — Three men (S2)**
```
Frame 2: Inside the cramped Apollo capsule, seen over the shoulder of one astronaut. Three men in white 1960s flight suits sit side by side, faces in soft shadow, lit by the warm amber glow of a dense instrument panel full of switches and dials. Through the small triangular window: only black space and the grey edge of the Moon. Tense, quiet.
```

**03 — Liftoff (S4)**
```
Frame 3: A Saturn V rocket lifting off from its launch pad in early-morning sunlight, low sun from the side, pale blue sky. Huge white rocket with black bands and five engines, the red launch tower beside it, enormous orange fire and billowing white steam at the base. Very low camera angle from the ground, looking up, the rocket rising out of the frame top.
```

**04 — Leaving Earth (S5)**
```
Frame 4: Seen from behind the Apollo spacecraft as it coasts away from home: the whole round Earth, blue oceans and white clouds, small and far behind it in the black. The spacecraft in the foreground, the Earth shrinking in the background. First people ever to see the whole Earth from far away. Awe, silence.
```

**05 — Behind the Moon (S6)**
```
Frame 5: The Apollo spacecraft passes behind the Moon into its shadow, very close above grey craters. Its single rear engine glows with a pale blue flame as it brakes into orbit, lighting the metal of the service module. The Moon's horizon curves across the lower part of the frame. Side view, dramatic rim light.
```

**06 — Earthrise (S7)**
```
Frame 6: Earthrise. From inside the capsule, looking out of a small window: the half-lit blue and white Earth rising above the grey, cratered horizon of the Moon, against pure black space. The window frame and a little of the amber-lit cabin edge the picture. Wonder and stillness. (Our own composition, not a copy of the famous photograph.)
```

**07 — Christmas in orbit (S8)**
```
Frame 7: The Apollo spacecraft gliding low over the Moon at lunar sunrise. Warm golden sunlight skims across the grey craters and throws long black shadows. Calm, gentle, almost peaceful. Camera behind and slightly above the spacecraft, the surface sliding by below.
```

**08 — Losing the signal (S9)**
```
Frame 8: Wide view: the tiny Apollo spacecraft heading toward the dark edge of the Moon. Behind the Moon's curved edge, the blue Earth is sinking out of sight, only half of it still visible. The feeling that the link to home is about to be cut. Cold blue light.
```

**09 — One engine (S10)**
```
Frame 9: Close-up of the single large bell-shaped engine nozzle at the back of the Apollo service module. Cold dark metal, faint reflections of stars on its surface, the grey Moon far below. Nothing burning yet. Tense, waiting. Slight low angle so the nozzle looks big and important.
```

**10 — Houston (S11)**
```
Frame 10: Mission Control in Houston, December 1968, late at night. Rows of grey consoles with small green screens, men in white short-sleeved shirts and ties sitting very still, some with headsets, seen from behind. A large wall clock and big dim display screens at the front (no readable writing). Haze in the air, warm low light. Nobody moves.
```

**11 — The burn (S12)**
```
Frame 11: On the dark far side of the Moon, the Apollo spacecraft fires its engine: a bright blue-white flame streams from the nozzle and lights up the whole spacecraft and a few nearby crater rims. Deep black all around. Nobody on Earth can see this moment. Wide, powerful, silent.
```

**12 — A voice (S13)**
```
Frame 12: The Apollo spacecraft rises out from behind the Moon's curved edge into bright sunlight. Above the lunar horizon, the blue Earth has just come back into view. Relief and hope. Camera waits just above the Moon's edge as the spacecraft climbs into the frame.
```

**13 — Santa Claus (S14)**
```
Frame 13: The Apollo spacecraft heading home, small in the lower part of the frame, the bright blue Earth ahead of it, with a soft warm glow around the Earth like a Christmas light. Lots of calm black space in the upper half (a line of text will go there later). Warm, joyful, peaceful.
```

**14 — Splashdown (S15)**
```
Frame 14: The cone-shaped Apollo capsule hanging under three big red-and-white striped parachutes, coming down to the dark Pacific Ocean just before dawn. A deep blue sky with the first light on the horizon; the lights of a large ship far away on the water. Low camera just above the waves, looking up.
```

**15 — The Earth (S16)**
```
Frame 15: A tiny blue and white Earth, alone and fragile in vast black space; the grey curve of the Moon's edge along the very bottom of the frame. Lots of empty black around the Earth. Quiet, humbling, beautiful.
```

**16 — Title (S17)**
```
Frame 16: A wide, calm Earthrise: the half-lit Earth just above a long grey lunar horizon, stars faint in the black. Leave the top third empty for a title. Still, timeless, the last image of the story.
```

## 4. From reference to 3D: what each frame kept and what changed

Go through the frames one by one before building, against the facts: what the reference gets right (composition, light,
colour, mood) and what it gets wrong (history, physics, the phone screen, room for subtitles).

| Frame | Shot | Keep | Change in 3D |
|---|---|---|---|
| 01 | S1 Far side | lonely spacecraft, thin rim of light, empty middle | slightly brighter Moon rim so it reads on a phone; crop to 9:16 |
| 02 | S2 Three men | amber panel light, triangular window, men seen from behind | real Apollo layout: three men lying back in reclined couches; darker middle for subtitles |
| 03 | S4 Liftoff | low angle, red tower, fire and steam | **morning sun** (launch 7:51 a.m.), pale blue sky; **five** engines, not three |
| 04 | S5 Leaving Earth | engine-first flight, windows facing Earth (accurate) | camera drifts back past the engine as the Earth shrinks |
| 05 | S6 Behind the Moon | side view, faint blue exhaust | the craft moves toward its engine side: this burn **slows** it into orbit |
| 06 | S7 Earthrise | seen through the cabin window | seen from orbit height (long gently curved horizon), not from a hill; Earth rises during the shot |
| 07 | S8 Christmas in orbit | low sunrise light, long shadows | grey ground, only the light warm |
| 08 | S9 Losing the signal | Earth half hidden behind the Moon's edge | the Earth sinks fully out of sight; music dips as it goes |
| 09 | S10 One engine | nozzle close-up, foil, thruster clusters | slow orbit around the nozzle |
| 10 | S11 Houston | clock, big screens, consoles, white shirts, headsets | clock reads just after **midnight** (the burn was about 00:10 Houston time) |
| 11 | S12 The burn | bright blue-white flame | **new angle**, not a repeat of frame 05: low camera angle with the crater field far below (at 110 km up the flame lights only the craft, not the ground); the craft moves **nose-first** (this burn speeds it up) |
| 12 | S13 A voice | sunlit nose glint, Earth back over the edge | the craft climbs into the frame as the Earth appears |
| 13 | S14 Santa Claus | warm glow on the Earth, empty top half | the quote goes in the top half (no subtitle under it); Earth slightly lower |
| 14 | S15 Splashdown | three orange-and-white chutes, scorched capsule | darker, before first light; the ship is an **aircraft carrier** (USS Yorktown) |
| 15 | S16 The Earth | tiny Earth, Moon's edge at the bottom | end of a long pull-back from the spacecraft |
| 16 | S17 Title | Earth over the horizon, empty top for the title | orbit height and grey ground, as in frame 06 |

## 5. Where each part is built

| Part | File | Composition to check it alone |
|---|---|---|
| Command and service module, engine flame | `src/craft.tsx` | `a-csm`, `a-back`, `a-burn` |
| Moon (far side, limb, sunrise), Earth, stars | `src/space.tsx` | `a-limb`, `a-sunrise`, `a-earthrise`, `a-earth` |
| Saturn V, tower, fire and steam | `src/launch.tsx` | `a-launch` |
| Cabin, couches, panel, crew | `src/cabin.tsx`, `src/people.tsx` | `a-cabin`, `a-window` |
| Mission Control 1968 | `src/mocr.tsx` | `a-mocr` |
| Pacific at night, parachutes, carrier | `src/sea.tsx` | `a-sea` |
| The 18 shots | `src/shots.tsx` | `s01-farside` … `s18-fox` |
| Subtitles | `src/subs.ts`, `Subs` in `src/lib.tsx` | `subs` |

The facts and their sources are in [CREDITS.md](CREDITS.md).
