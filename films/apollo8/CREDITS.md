# Credits: Apollo 8, Christmas 1968

Every picture in this film is drawn in 3D in code: the Moon, the Earth, the stars and the spacecraft (`src/space.tsx`, `src/craft.tsx`, `src/assets.tsx`), the launch (`src/launch.tsx`), the cabin and the crew (`src/cabin.tsx`, `src/people.tsx`), Mission Control (`src/mocr.tsx`), the splashdown (`src/sea.tsx`) and the shots (`src/shots.tsx`). No photographs, stock clips, downloaded 3D models or downloaded textures are used. The storyboard frames the channel made in ChatGPT (prompts in `STORYBOARD.md`) were references for composition, light and colour only; none of them is in the film.

| Item | Source | Maker | Licence |
| --- | --- | --- | --- |
| 3D world and shots | `src/*.tsx`, this repository | made for this film | same as the repository |
| The fox in the treehouse (`public/fox-night.jpg`, `fox-sunrise.jpg`), **not in this repository** | listed in `photos.json`; `pnpm install` (scripts/setup.mjs) writes placeholders under these names | The Curious Fox channel (made with vidIQ image generation) | the channel's own |
| Film grain (`public/grain.png`) | the same file as `films/apple-50/public/grain.png` | the repository's shared grain texture | same as the repository |
| Land outlines (`public/land50.json`), for the Earth's continents and the Mission Control map | the same file as `films/apple-50/public/land50.json` | [Natural Earth](https://www.naturalearthdata.com) | public domain |
| Score and sounds (`media/music.wav`, `media/head.wav`, `media/fx.wav`) | `music.py`, synthesised with NumPy and SciPy; no samples or recordings; the sounds step down under the narration where needed | made for this film | same as the repository |
| The Earth theme | `music.py` | written for this film | same as the repository |
| Tune: "Jingle Bells" (opening phrase, on a music box, under the Santa Claus quote) | James Lord Pierpont, 1857 | arranged here | public domain |
| Radio beeps | plain sine tones at the Quindar frequencies NASA used (2525 Hz and 2475 Hz), synthesised in `music.py` | made for this film | same as the repository |
| Narration (`media/voice.wav`, **not in this repository**) | vidIQ voiceover, voice "Will", 21 Dec 2026, 28 credits; the 17 lines placed at their shot times with `place.py`; Lovell's words (line 14) given a radio filter in code | The Curious Fox channel (AI voice) | the channel's own |
| Subtitles | `src/subs.ts`, timed to the measured phrases of the narration (`media/voice.json`), rendered alone by `subs-render.mjs` and laid over the film | made for this film | same as the repository |
| Fonts | EB Garamond, Inter, Montserrat (subtitles), as in the other films | Georg Duffner and others; Rasmus Andersson; Julieta Ulanovsky and others | SIL Open Font License |

## Facts used (checked before writing)

- Launch 21 December 1968, the first crewed flight of the three-stage Saturn V; crew Frank Borman, Jim Lovell, Bill Anders. NASA, Apollo 8 summary (SP-4029).
- The risk: "total dependency upon the service propulsion engine for propelling the spacecraft from lunar orbit". Same NASA page.
- Behind the Moon on 24 December, the engine burn into lunar orbit, out of contact; Earthrise photographed by Anders on 24 December; at the end of the 10th orbit, out of contact, the 3 min 23 s burn home; Lovell: "Please be informed there is a Santa Claus"; it was then Christmas Day in Houston. NASA, "50 Years Ago: Apollo 8 in Lunar Orbit".
- 20 hours and 10 orbits around the Moon. NASA, "Dec. 27, 1968: Apollo 8 Returns from the Moon".
- Splashdown in the Pacific on 27 December, near USS Yorktown. NASA SP-4029.
- Anders on discovering the Earth. CBS News, 23 December 2018.

## Links for the description

- NASA, Apollo 8 summary: https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_08a_Summary.htm
- NASA, 50 Years Ago: Apollo 8 in Lunar Orbit: https://www.nasa.gov/history/50-years-ago-apollo-8-in-lunar-orbit/
- NASA, Dec. 27, 1968: Apollo 8 Returns from the Moon: https://www.nasa.gov/history/dec-27-1968-apollo-8-returns-from-the-moon
