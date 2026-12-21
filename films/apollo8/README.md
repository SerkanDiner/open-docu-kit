# Apollo 8, Christmas 1968

A Curious Fox Short, 1080×1920, 88 seconds, published 25 December 2026. Three men fire one engine behind the Moon, out of contact, to come home; Jim Lovell radios "Please be informed, there is a Santa Claus."

Everything you see is drawn in 3D by `src/`: the Saturn V, the spacecraft, the Moon and the Earth, the cabin, Mission Control and the splashdown. The score and the sounds are written in NumPy (`music.py`). The film was made in seven stages, each approved before the next: see [docs/STAGES.md](../../docs/STAGES.md). The plan it was built from, with the picture-reference prompts, is in [STORYBOARD.md](STORYBOARD.md); sources and licences are in [CREDITS.md](CREDITS.md).

Not in this repository: the narration (`media/voice.wav`, a paid AI voice) and the two fox pictures (`public/fox-night.jpg`, `public/fox-sunrise.jpg`, the channel's own). `pnpm install` writes placeholders for the pictures, so every shot still renders.

## Make it again

All commands from the repository root.

```bash
# 1. Look at the world, one part at a time, then at the shots
pnpm render apollo8 list
pnpm render apollo8 still a-earthrise 1.5
pnpm render apollo8 still s07-earthrise 1 3 6

# 2. Render every shot to its own file, so a fix costs one shot (names and lengths in SHOTS, src/index.tsx)
pnpm render apollo8 vid s01-farside s01-farside 0 99
pnpm render apollo8 vid s02-crew s02-crew 0 99      # … and so on to s18-fox

# 3. Score and sounds: media/music.wav, media/head.wav (the first hit and bell), media/fx.wav
cd films/apollo8 && python music.py && cd ../..

# 4. Assemble without the voice and watch it
pnpm assemble films/apollo8/edit.json               # out/apollo8-assembled.mp4
```

The voice comes last, once the pictures and the music are approved:

```bash
# 5. One voiceover job, one file per line: l00.mp3 … l16.mp3 in a folder of your choice.
#    place.py puts each line at its start (PLAN), keeps pauses up to a cap, filters Lovell's words like a 1968 radio
#    and checks that every line ends inside its own shot.
python films/apollo8/place.py path/to/lines films/apollo8/media/voice.wav   # also writes media/voice.json

# 6. Make the sounds again: they now step down under each line (at least 12 dB under the voice)
cd films/apollo8 && python music.py && cd ../..
pnpm assemble films/apollo8/edit-final.json         # out/apollo8-voice-nosubs.mp4

# 7. Subtitles alone, with alpha, laid over the film: no shot is drawn again for a subtitle change
node films/apollo8/subs-render.mjs                  # out/subs.mov (ProRes 4444)
cd films/apollo8/out && ffmpeg -i apollo8-voice-nosubs.mp4 -i subs.mov \
  -filter_complex "[0:v][1:v]overlay=0:0:format=auto,format=yuv420p" \
  -c:v libx264 -crf 18 -preset slow -c:a copy -movflags +faststart apollo8-final.mp4
```

If a line does not fit its shot, change the line's start or tempo in `PLAN` (`place.py`) first; render a shot again only when that is not enough. When the times change, update the rows in `src/subs.ts` from `media/voice.json`.

Check the result with `pnpm sheet films/apollo8/out/apollo8-final.mp4 2`, then listen with your eyes closed: 0–3 s (the first hit), 10.8–17.7 s (the launch under the voice), 59.2–66 s (the silence, the radio voice and the music box), 82–88 s (the end card).
