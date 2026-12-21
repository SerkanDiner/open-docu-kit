# The edit file

`npm run assemble -- films/my-film/edit.json` joins everything with FFmpeg. File names are relative to the edit file. Only `clips` is required.

```json
{
  "width": 1920, "height": 1080, "fps": 30,
  "clips": [
    { "file": "out/main.mp4", "seconds": 8 },
    { "file": "media/pexels-1234567.mp4", "from": 3.5, "seconds": 3 },
    { "file": "media/photo.jpg", "seconds": 2.5, "fadeIn": 0.4, "fadeOut": 0.4 }
  ],
  "voice":   { "file": "media/voice.wav", "at": 0.3, "volume": 1 },
  "music":   { "file": "media/music.mp3", "from": 0, "volume": 0.6 },
  "effects": [{ "file": "media/door.wav", "at": 6.2, "volume": 0.5 }],
  "subtitles": "media/voice.srt",
  "output": "out/film.mp4"
}
```

- Clips are cropped to fill the frame. The sound of clips is left out.
- A clip shorter than `seconds` holds its last picture for up to 2 seconds.
- Music goes down by itself while the voice speaks.
- The whole film is levelled to −14 LUFS, a common level for online video.
- For a Short, use `"width": 1080, "height": 1920`.
- For word-by-word subtitles drawn inside the film, see `films/apple-50/src/subs.ts`. Every word is followed by its start time.

## What is checked before FFmpeg starts

Every problem is listed at once, with the field it belongs to. The rules live in `scripts/lib/edit.mjs`.

| Field | Rule | Default |
|---|---|---|
| `clips` | at least one; each has a `file` and `seconds` greater than 0 | required |
| `width`, `height` | whole, even numbers from 16 to 8192 (even because of the yuv420p video) | 1920, 1080 |
| `fps` | greater than 0, at most 240. Decimals are passed to FFmpeg exactly as written (`29.97002997` stays that) | 30 |
| `from`, `at` | 0 or more | 0 |
| `fadeIn`, `fadeOut` | 0 or more. They may overlap; both are applied. A fade longer than the clip is allowed (only part of it is seen) with a note | none |
| `voice`, `music` | an object with `file`; `volume` 0 or more (no upper limit) | volume 1 and 0.6 |
| `effects` | a list; each needs `file` and `at` | volume 0.5 |
| `subtitles` | an `.srt`, `.ass`, `.ssa` or `.vtt` file that exists and looks like one | none |
| `output` | ends in `.mp4`, `.mov`, `.m4v` or `.mkv`, and is not one of the inputs. If it is a link, the file it points to is replaced and the link kept | `out/film.mp4` |

Unknown fields (a typo like `"subtitle"`) are reported as a note and ignored. An empty, `null` or `false` value for `voice`, `music`, `effects`, `subtitles` or `output` means "not used" (or the default output). A number written as text (`"seconds": "2.5"`) is read as the number, with a note; text that is not a number (`"-6dB"`) is an error. Subtitle files may be UTF-8 or UTF-16 (Windows Notepad's "Unicode"). Every file must exist; every clip must have a picture and every sound file must have sound (checked with ffprobe). A video clip may be up to 2 seconds shorter than it needs to be (its last frame is held, with a note); more than that is an error.

## Timing

The film is cut on whole frames. Each clip ends at the frame nearest to the sum of all `seconds` so far, so many short clips never drift: ten clips of 1.01 s make 10.1 s, not 10 s. Clips whose `seconds` are whole frames come out exactly as before. Narration, music and effects are cut to the same length as the picture.

## When something fails

FFmpeg writes to a temporary file next to the output. Only when ffprobe confirms the size, frame rate, length (within two frames or 0.1 s) and the presence or absence of sound does it replace `output`. If FFmpeg is missing, fails, or is stopped (Ctrl+C), the command says so, exits with an error, removes the temporary file and leaves an earlier film untouched. Two assemblies writing the same output at the same time do not mix; the last one to finish wins.

Subtitle files are copied under a plain name into a private temporary folder for FFmpeg, so any file name works: spaces, quotes, commas, colons and brackets included.
