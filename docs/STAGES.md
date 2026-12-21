# Seven stages: picture references first, voice last

This is how the Curious Fox Shorts are made since December 2026 (the Apollo 8 film in [`films/apollo8`](../films/apollo8) is the complete example). It changes one thing in [the recipe](RECIPE.md): the narrator is a paid voice, so it is recorded **last**, once the pictures and the music are approved, and each recorded line is placed into a shot that already exists.

Every stage ends with something the author looks at and approves. Nothing is paid for before a yes, and nothing is published without a yes for that exact version.

| Stage | What you make | What the author approves | In `films/apollo8` |
|---|---|---|---|
| 1. Topic | one true story and its facts, each with a source you opened | the topic and the facts | `CREDITS.md`, "Facts used" |
| 2. Script and storyboard | the script, one shot per line with seconds, picture references | the script, the shot list, the frames | `STORYBOARD.md` |
| 3. World | each part of the world as its own composition (`a-…`), compared with the references | a sheet of stills | `src/space.tsx`, `src/craft.tsx` … |
| 4. Shots | one composition and one file per shot | the shots joined, without sound | `src/shots.tsx`, `SHOTS` in `src/index.tsx` |
| 5. Music and sound | the score and the effects, written in code | the shots with music | `music.py` |
| 6. Assembly | the film without the voice | the assembled film | `edit.json` |
| 7. Voice | the narration placed into the shots, then subtitles | the final film | `place.py`, `src/subs.ts`, `edit-final.json` |

Then a publishing draft (title, description with sources, time, privacy, the altered-content answer), and only on a yes, the upload.

## 2. Script and storyboard

- Write the script at the narrator's real pace. Measure it on an earlier film with the same voice (Will reads about 2.7 words a second, counting the short pauses inside a line), and give each line a start and an end.
- Give each line one shot and fix the shot times now (`SHOTS`). The music and the voice are planned to these seconds later.

### Picture references

An image model (we use ChatGPT) draws one frame per shot. The frames decide composition, light and colour before any 3D is built. They are references only: none of them is in the film, and they stay out of the repository.

1. Open one new chat and paste a **style block** first, so every frame shares one look. The Apollo 8 block is in [STORYBOARD.md](../films/apollo8/STORYBOARD.md#3-picture-references). Its rules:
   - the frame format (9:16), the look and the palette, with one thing allowed to be the brightest (the Earth);
   - the era drawn accurately, but no logos, flags, insignia or readable writing;
   - people small, from behind or in shadow; never portraits or likenesses of real people;
   - no text in the image, and a calm middle third, where the subtitles go.
2. Then one prompt per frame: what the viewer sees, where the camera is, where the light comes from, and the mood. Ask for the first frame, check it, and only then go on, in the same chat.
3. Save them as `01.png` … `16.png` and put them on one sheet.

### Keep and change

Go through the frames one by one against the facts before you build. Image models get the look right and the history and the physics wrong. Write a table: frame, shot, what to keep, what changes in 3D. From Apollo 8:

| The reference showed | The film shows |
|---|---|
| a Saturn V with three engines | five engines, in morning sun (launch 7:51 a.m.) |
| the craft flying nose first while it brakes into lunar orbit | engine first: that burn **slows** it |
| the burn lighting the craters below | only the craft lit: at 110 km the flame does not light the ground |
| a wall clock at no particular time in Mission Control | just after midnight, Houston time: the burn home |
| a large ship near the splashdown | an aircraft carrier (USS Yorktown), before first light |
| the subject in the middle of the frame | the subject above or below the subtitle band |

## 3 and 4. Build from the references

- Build each part of the world as its own composition (`a-csm`, `a-earth`, `a-sea` …) and look at it alone before it goes into a shot.
- Match the reference's camera height and lens, the direction of the key light and the palette. Put each still next to its reference on one sheet and compare.
- Each shot is its own composition and is rendered to its own file; `edit.json` joins them. A note on one shot costs one shot: when the sea in S15 turned yellow, only its 117 frames were drawn again, not the film's 2,640.

## 5. Music and sound in code

The score and every sound are written in code (NumPy and SciPy, see `films/apollo8/music.py`) or made with open-source software. No downloaded or stock tracks. An old tune is used only when it is in the public domain ("Jingle Bells", Pierpont, 1857).

- Write three stems. `music.wav`, normalised, which the assembler fades in, ducks under the voice and fades out. `head.wav`, for anything in the first second (the assembler's 0.8 s fade-in would swallow a hit at 0.12 s). `fx.wav`, the effects at their final levels in dB, which the assembler neither fades nor ducks.
- Where the sound stops dead (a cut to silence), render each part separately, so reverb from before the cut cannot leak into the silence.
- Once the voice exists, run the score again: the effects step down line by line to at least 12 dB under the voice. Before this, the Saturn V launch was only 3.8 dB under the narration.

## 7. Voice last

- Record all lines in one job, one file per line, with the voice chosen earlier.
- Place each line at its start in the shot (`PLAN` in `place.py`): a tempo of at most 1.05, long pauses shortened to a cap, and a check that every line ends inside its own shot. Move a line's start before you change a shot.
- A line that quotes a real person (Lovell's radio call) gets a radio filter in code. Say in the description that the narrator reads it and that it is not the original recording.
- Subtitles come from the measured phrase times in `voice.json`. Use a non-breaking space to keep words together ("Saturn V"). Leave out the subtitle where the words are already on screen (the title, the quote), and move the subtitles where they would cover the subject (above the small Earth in S16).
- Render the subtitles alone, with alpha (`subs-render.mjs`), and lay them over the film with FFmpeg. A subtitle fix then takes about a minute and draws no shot again.

## The cover picture

Make the cover in the same chat style as the earlier covers: the same character, the same light, two short lines of title text. Check it like a storyboard frame: the cover for Apollo 8 must not show a lunar lander, because Apollo 8 had none.

## Traps we fell into

- A night sea reflects the sky. If the reflected sky is warm everywhere, the whole sea glows yellow. Keep the warmth to a narrow path under the light and limit the Fresnel reflection.
- A cut to silence with reverb on the music is not silent. Render the parts on each side of the cut separately.
- A hit in the first tenth of a second disappears under the music's fade-in. Put it on its own stem.
- A loud effect under a sentence hides the words even when the music ducks. Duck the effects too, against the real voice.
- A subtitle that splits a name ("Saturn | V") reads wrong. Join the words with a non-breaking space.
