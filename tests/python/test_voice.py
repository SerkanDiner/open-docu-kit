"""T16: tools/voice.py without Kokoro or model files (a fake voice stands in).
Run: python3 -m unittest discover -s tests/python      (needs numpy only)"""
import os
import sys
import tempfile
import unittest

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'tools'))
import voice  # noqa: E402

SR = 24000


def tone(seconds, sr=SR, lead=0.1, tail=0.1):
    """A sine with silence before and after, like a voice clip."""
    t = np.arange(int(seconds * sr)) / sr
    s = 0.3 * np.sin(2 * np.pi * 220 * t).astype(np.float32)
    return np.concatenate([np.zeros(int(lead * sr), np.float32), s, np.zeros(int(tail * sr), np.float32)])


class Timing(unittest.TestCase):
    def test_srt_time_carries_exactly(self):
        self.assertEqual(voice.srt_time(0), '00:00:00,000')
        self.assertEqual(voice.srt_time(999), '00:00:00,999')
        self.assertEqual(voice.srt_time(1000), '00:00:01,000')
        self.assertEqual(voice.srt_time(59_999), '00:00:59,999')
        self.assertEqual(voice.srt_time(60_000), '00:01:00,000')
        self.assertEqual(voice.srt_time(3_600_000), '01:00:00,000')
        self.assertEqual(voice.srt_time(3_723_004), '01:02:03,004')
        with self.assertRaises(ValueError):
            voice.srt_time(-1)

    def test_old_float_formula_problem_is_gone(self):
        # The original summed float seconds and truncated: 0.7 + 0.1 = 0.7999999… printed as ",799".
        old_ts = lambda s: f'{int(s//3600):02}:{int(s//60%60):02}:{int(s%60):02},{int(s*1000%1000):03}'
        self.assertEqual(old_ts(0.7 + 0.1), '00:00:00,799')
        # Same clips through build(): 700 and 100 samples at 1000 Hz, no pause, full-level samples (nothing trimmed).
        lengths = iter([700, 100])
        _, sr, srt, seconds = voice.build(['a', 'b'], lambda line: (np.full(next(lengths), 0.5, np.float32), 1000), gap=0)
        self.assertEqual(sr, 1000)
        self.assertIn('00:00:00,700 --> 00:00:00,800', srt)
        self.assertEqual(seconds, 0.8)


class Build(unittest.TestCase):
    def test_times_follow_the_samples(self):
        lines = ['One true sentence.', 'And one picture.']
        audio, sr, srt, seconds = voice.build(lines, lambda line: (tone(1.0), SR))
        self.assertEqual(sr, SR)
        self.assertEqual(len(audio) / sr, seconds)
        blocks = srt.split('\n\n')
        self.assertEqual(len(blocks), 2)
        starts = [b.splitlines()[1].split(' --> ') for b in blocks]
        # The trimmed clip keeps LEAD samples before the first and TAIL after the last audible sample.
        clip = len(voice.trim(tone(1.0)))
        self.assertAlmostEqual(clip, SR + voice.LEAD + voice.TAIL, delta=SR * 0.01)
        self.assertEqual(starts[0][0], '00:00:00,000')
        self.assertEqual(starts[0][1], voice.srt_time(round(clip * 1000 / SR)))
        gap = round(voice.GAP * SR)
        self.assertEqual(starts[1][0], voice.srt_time(round((clip + gap) * 1000 / SR)))
        self.assertEqual(len(audio), 2 * (clip + gap))
        self.assertIn('And one picture.', blocks[1])

    def test_default_pause_is_unchanged(self):
        self.assertEqual(voice.GAP, 0.35)

    def test_silent_line_fails_with_its_number(self):
        with self.assertRaisesRegex(voice.VoiceError, r'line 2: no sound was made for "quiet"'):
            voice.build(['loud', 'quiet'], lambda line: (np.zeros(SR, np.float32) if line == 'quiet' else tone(0.5), SR))

    def test_empty_samples_fail(self):
        with self.assertRaisesRegex(voice.VoiceError, 'line 1: no sound'):
            voice.build(['x'], lambda line: (np.zeros(0, np.float32), SR))

    def test_sample_rate_must_match(self):
        rates = iter([SR, 22050])
        with self.assertRaisesRegex(voice.VoiceError, 'line 2: sample rate 22050 differs from 24000'):
            voice.build(['a', 'b'], lambda line: (tone(0.2), next(rates)))
        with self.assertRaisesRegex(voice.VoiceError, 'invalid sample rate'):
            voice.build(['a'], lambda line: (tone(0.2), 0))

    def test_non_finite_samples_fail(self):
        bad = tone(0.2)
        bad[100] = np.nan
        with self.assertRaisesRegex(voice.VoiceError, 'NaN or infinity'):
            voice.build(['a'], lambda line: (bad, SR))


class Files(unittest.TestCase):
    def test_empty_or_missing_input(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'lines.txt')
            with open(p, 'w', encoding='utf-8') as f:
                f.write('\n   \n\n')
            with self.assertRaisesRegex(voice.VoiceError, 'has no sentences'):
                voice.read_lines(p)
            with self.assertRaisesRegex(voice.VoiceError, 'Cannot read'):
                voice.read_lines(os.path.join(d, 'none.txt'))
            with open(p, 'w', encoding='utf-8') as f:
                f.write(' First. \n\nSecond.\n')
            self.assertEqual(voice.read_lines(p), ['First.', 'Second.'])

    def test_usage_and_missing_models(self):
        with self.assertRaisesRegex(voice.VoiceError, 'Usage'):
            voice.main([])
        with self.assertRaisesRegex(voice.VoiceError, r'must be a \.wav'):
            voice.main(['a.txt', 'b.mp3'])
        saved = voice.HERE
        try:
            with tempfile.TemporaryDirectory() as d:
                voice.HERE = d
                with self.assertRaisesRegex(voice.VoiceError, 'kokoro-v1.0.onnx is missing in tools/'):
                    voice.kokoro_synth('bm_george')
        finally:
            voice.HERE = saved

    def test_failed_write_leaves_old_file(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, 'voice.srt')
            with open(out, 'w') as f:
                f.write('old')

            def fail(tmp):
                with open(tmp, 'w') as f:
                    f.write('half')
                raise OSError('disk full')
            with self.assertRaises(OSError):
                voice.replace_atomically(out, fail)
            with open(out) as f:
                self.assertEqual(f.read(), 'old')
            self.assertEqual(sorted(os.listdir(d)), ['voice.srt'])


if __name__ == '__main__':
    unittest.main()
