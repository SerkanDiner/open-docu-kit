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
