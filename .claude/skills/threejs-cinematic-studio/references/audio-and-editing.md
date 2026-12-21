# Audio and editorial finish

Use when a film includes narration, music, SFX or captions. Build a cue sheet on the same timeline as picture. Convert frame boundaries to seconds using exact fps/timebase; avoid independently rounded segment durations that accumulate drift. Keep one source of truth for timing.

Narration drives explanation: place the relevant image before or during the phrase, allow time for difficult diagrams. Choose music by emotional and editorial role, not generic cinematic intensity. Use licensed tracks and document rights. Use restrained, physical sounds on contacts and actions; reserve strong effects for narrative peaks. Silence is valid. Do not synthesize or imitate copyrighted tracks or voices without appropriate rights/consent.

Mix narration intelligibility first, then music and effects. Duck competing sounds when needed, avoid abrupt gain changes and clipping. Measure loudness and true peak against delivery spec (if unspecified, choose a reasonable online target and report it; -16 LUFS integrated and -1 dBTP are possible starting points, not universal). Do not normalize each tiny effect independently to full scale. Check transitions, fades, tail, intentional silence and sync at beginning/middle/end. Verify channel layout and sample rate with ffprobe or project tool.

Caption timing must follow speech, with readable line breaks, contrast, safe areas and sufficient dwell. Keep labels and subtitles distinct. Review actual encoded output for mux duration, A/V sync, readability and artifacts. If narration/music unavailable, deliver silent preview with clear limitation instead of pretending final audio exists.
