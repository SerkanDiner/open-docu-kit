# Production Studio 1.2 — local testing

The original Three.js/Remotion film toolkit and browser-first Asset Studio stay intact. New workflows run separately and do not require API keys. Start with Node.js 20+; the optional REA version has newer requirements (see its guide). The core tests and sequencer run before installing the original rendering dependencies.

## 1. Quick local test

```sh
npm test
npm run assets
```

Open http://127.0.0.1:4178/. In a second terminal:

```sh
npm run music:studio
```

Open http://127.0.0.1:4179/. Edit the 16-step score, tempo and bars; preview and export WAV, MIDI or JSON. The default synthesis is local JavaScript; the WAV preview and CLI export use the same deterministic score. Nothing is sent to a music service. The UI has not been tested across desktop browsers yet.

## 2. Music command line

```sh
npm run music -- preset production-out/score.json
npm run music -- render production-out/score.json production-out/music
```

This writes a 44.1 kHz mono `score.wav` and a standard MIDI file. Import them using Asset Studio. Score JSON uses 16 binary steps per track, BPM, bars, MIDI note and velocity. See the preset for a starting point. Instrument choices: kick, hat, bass, pluck, pad. Musical quality is deliberately simple; a DAW can refine arrangements.

### Optional real instrument and Tone.js preview

Install FluidSynth from its official distribution and obtain a SoundFont you are permitted to use (don't commit the SoundFont or generated media). Then:

```sh
npm run music -- soundfont production-out/music/score.mid /path/to/instruments.sf2 production-out/music/instruments.wav
```

Set FLUIDSYNTH to the executable if needed. The optional command was not executed here because the binary was unavailable. Tone.js is optional: install it alongside the project's dependencies using `npm install --no-save --ignore-scripts tone` after reviewing the package. The Studio will try its local bundled browser build when the Tone preview button is clicked; versions/build layouts may vary. The dependency-free preview remains available. Tone preview is an adapter, not the WAV renderer. No runtime CDN requests. Tone adapter was not tested with Tone installed.

## 3. Blender engineering example

Install Blender from blender.org. Put its executable on PATH or set BLENDER (on Windows PowerShell, e.g. `$env:BLENDER = "C:\Program Files\Blender Foundation\Blender 4.3\blender.exe"`).

```sh
npm run blender -- engine model
npm run blender -- engine preview
```

The model command builds a real animated four-stroke cutaway, saving `production-out/engine/Engine_Four_Stroke.blend`. Preview also renders one PNG using Blender Workbench; headless rendering depends on supported graphics drivers. This is a simplified educational model, not CAD or an engineering design. All geometry is generated from code; the editable Blender file is a reusable project asset.

For the full 48-second animation, allow time/disk space:

```sh
npm run blender -- engine full
python examples/engineering/edit_engine.py --out production-out/engine
```

The second step requires Python, Pillow, NumPy, Node.js and FFmpeg with libflite, AAC and H.264 encoding. It composites labels and original audio and uses the existing assembly script. The video samples the animation at 6 visual frames/sec and encodes 24fps. Open the .blend directly for full motion. On Windows font files may not be discoverable; set DOCU_FONT_BOLD and DOCU_FONT_REGULAR to installed TTF paths. FFmpeg builds without libflite can render the Blender sequence but the example narration step needs a compatible FFmpeg build.

## 4. Education example: Earth seasons

```sh
python -m pip install pillow numpy
python examples/education/make_seasons.py --out production-out/seasons --preview
python examples/education/make_seasons.py --out production-out/seasons
```

The original demonstration is adapted for a portable output folder and configurable fonts. It produces six stills, mathematical sphere graphics, original music, local narration and an assembled 60-second MP4. Preview requires only Python dependencies; full requires FFmpeg with libflite and Node. All output is gitignored. Scientific source: https://spaceplace.nasa.gov/seasons/en/. Engineering reference: https://www.energy.gov/cmei/vehicles/articles/internal-combustion-engine-basics.

## 5. Video editing (MLT)

Install MLT/melt separately (bundled with some Linux distributions; Windows may require a different executable location). Set MELT if not on PATH.

```sh
npm run editor -- export films/my-film/edit.json production-out/visual-cut.mlt
npm run editor -- render production-out/visual-cut.mlt production-out/visual-cut.mp4
```

Export produces an MLT visual cut with absolute local media paths, source offsets and frame lengths, openable in compatible MLT workflows. This is NOT a native Kdenlive project or a guaranteed round-trip across editors. It intentionally excludes clip audio, fades, narration, music, effects, subtitles and exact cropping. For the final mixed production continue using the original `npm run assemble -- films/my-film/edit.json`. No editor API account is needed. Basic video clip export/render tested on Linux MLT 7.30.0.

## 6. Agent tools

```sh
npm run tools -- doctor
npm run tools -- hub list
npm run tools -- hub search blender
```

See [CLI-Anything setup](../integrations/cli-anything/README.md) and [REA guide](../integrations/rea/README.md). CLIs remain optional and no third-party tools are silently installed.

Optional local Whisper.cpp narration transcription:

```sh
npm run tools -- whisper path/to/model.bin path/to/mono-16khz.wav production-out/narration
```

Requires a compatible whisper-cli executable and independently downloaded model. Set WHISPER to the executable if needed. Writes SRT via the upstream CLI. Not exercised here. This is a transcription tool, not TTS.

## 7. What is verified

- Seven automated tests: existing catalogue/server workflows, deterministic WAV, MIDI structure and MLT timeline intervals.
- PCM WAV generated and inspected by FFprobe; MIDI file generated.
- Real Blender model generated; education stills generated.
- Real MLT basic cut exported and rendered.
- Optional FluidSynth, Tone.js, CLI-Hub and Whisper binaries were not available for end-to-end testing; the original showcase renders were not re-run.
