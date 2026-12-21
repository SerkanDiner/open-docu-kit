"""Free offline English narration with Kokoro (Apache-2.0).
  pip install kokoro-onnx soundfile
  Put kokoro-v1.0.onnx and voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx, Releases) in tools/
  python3 tools/voice.py films/starter/lines.txt films/starter/media/voice.wav bm_george
One sentence per line. Writes the WAV and a .srt with the start and end of every sentence.
Nothing is downloaded: the model files must already be there.

Timing is counted in whole samples and turned into whole milliseconds once, so subtitle times never
drift and never read 999 ms where 1000 is meant."""
import os
import sys

import numpy as np

GAP = 0.35  # seconds of quiet after every sentence
THRESHOLD = 0.012  # samples quieter than this count as silence when trimming
LEAD, TAIL = 500, 2500  # samples kept before the first and after the last sound
HERE = os.path.dirname(os.path.abspath(__file__))
MODEL, VOICES = 'kokoro-v1.0.onnx', 'voices-v1.0.bin'


class VoiceError(Exception):
    """A problem with the input or setup, reported without a traceback."""


def read_lines(path):
    """The non-empty, stripped lines of a UTF-8 text file."""
    try:
        with open(path, encoding='utf-8') as f:
            lines = [line.strip() for line in f]
    except OSError as e:
        raise VoiceError(f'Cannot read {path}: {e.strerror or e}') from e
    except UnicodeDecodeError as e:
        raise VoiceError(f'{path} is not UTF-8 text.') from e
    lines = [line for line in lines if line]
    if not lines:
        raise VoiceError(f'{path} has no sentences. Write one sentence per line.')
    return lines


def trim(a):
    """The sound with leading and trailing silence cut (keeping LEAD/TAIL samples), or None if all silent."""
    n = np.where(np.abs(a) > THRESHOLD)[0]
    if len(n) == 0:
        return None
    return a[max(0, n[0] - LEAD):n[-1] + TAIL]


def srt_time(ms):
    """Whole milliseconds as an SRT time: 01:02:03,004."""
    ms = int(ms)
    if ms < 0:
        raise ValueError('negative time')
    h, rest = divmod(ms, 3_600_000)
    m, rest = divmod(rest, 60_000)
    s, ms = divmod(rest, 1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'


def build(lines, synth, gap=GAP):
    """Speaks every line with synth(line) -> (samples, sample_rate) and joins them.

    Returns (audio, sample_rate, srt_text, seconds). Fails with the line number when a line gives no
    sound, a different sample rate, or samples that are not finite numbers."""
    parts, srt, sr, pos = [], [], None, 0
    for i, line in enumerate(lines, 1):
        a, rate = synth(line)
        a = np.asarray(a, dtype=np.float32).reshape(-1)
        if not isinstance(rate, (int, np.integer)) or rate <= 0:
            raise VoiceError(f'line {i}: the voice gave an invalid sample rate {rate!r}.')
        if sr is None:
            sr = int(rate)
        elif int(rate) != sr:
            raise VoiceError(f'line {i}: sample rate {rate} differs from {sr} of the first line.')
        if not np.all(np.isfinite(a)):
            raise VoiceError(f'line {i}: the voice gave invalid samples (NaN or infinity).')
        t = trim(a)
        if t is None:
            raise VoiceError(f'line {i}: no sound was made for "{line}". Rewrite or remove the line.')
        start = pos
        pos += len(t)
        srt.append(f'{i}\n{srt_time(round(start * 1000 / sr))} --> {srt_time(round(pos * 1000 / sr))}\n{line}\n')
        silence = np.zeros(int(round(gap * sr)), t.dtype)
        parts += [t, silence]
        pos += len(silence)
    return np.concatenate(parts), sr, '\n'.join(srt), pos / sr


def replace_atomically(path, write):
    """Calls write(tmp_path) and moves the result to path only if it succeeded."""
    d, base = os.path.split(path)
    stem, ext = os.path.splitext(base)
    tmp = os.path.join(d, f'.{stem}.{os.getpid()}.partial{ext}')
    try:
        write(tmp)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def kokoro_synth(voice):
    """A synth function backed by Kokoro, with clear messages for missing parts."""
    for f in (MODEL, VOICES):
        if not os.path.exists(os.path.join(HERE, f)):
            raise VoiceError(f'{f} is missing in tools/. Download it from github.com/thewh1teagle/kokoro-onnx (Releases); see the top of tools/voice.py.')
    try:
        from kokoro_onnx import Kokoro
    except ImportError as e:
        raise VoiceError('kokoro-onnx is not installed. Run: pip install kokoro-onnx soundfile') from e
    k = Kokoro(os.path.join(HERE, MODEL), os.path.join(HERE, VOICES))
    lang = 'en-gb' if voice[0] == 'b' else 'en-us'
    return lambda line: k.create(line, voice=voice, speed=1.0, lang=lang)


def main(argv, synth_factory=kokoro_synth):
    if len(argv) < 2 or len(argv) > 3:
        raise VoiceError('Usage: python3 tools/voice.py LINES.txt OUT.wav [voice, default bm_george]')
    src, out = argv[0], argv[1]
    voice = argv[2] if len(argv) > 2 else 'bm_george'
    if not out.lower().endswith('.wav'):
        raise VoiceError(f'The output must be a .wav file, got {out}.')
    lines = read_lines(src)
    try:
        import soundfile as sf
    except ImportError as e:
        raise VoiceError('soundfile is not installed. Run: pip install soundfile') from e
    audio, sr, srt, seconds = build(lines, synth_factory(voice))
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    replace_atomically(out, lambda tmp: sf.write(tmp, audio, sr))

    def write_srt(tmp):
        with open(tmp, 'w', encoding='utf-8') as f:
            f.write(srt)
    replace_atomically(os.path.splitext(out)[0] + '.srt', write_srt)
    print(out, round(seconds, 2), 's')


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except VoiceError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
