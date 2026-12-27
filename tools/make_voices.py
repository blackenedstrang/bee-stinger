"""Make the bee voice files: public/voice/<id>.wav and src/audio/voice-lengths.json.

The texts come from src/audio/lines.ts. How to run it: tools/VOICES.md.
"""

import argparse
import json
import re
import wave
import zlib
from pathlib import Path

import numpy as np
import onnxruntime
import pyworld
from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parent.parent
VOICE = "en_US-joe-medium"
PEAK = 0.85
SPEED = 1.1  # how much faster the bee talks than the plain voice
MAX_TOTAL = 5_000_000

# What the engine gets when the caption text would be read wrongly.
# "Shhh" is otherwise spelled out letter by letter. [[...]] holds phonemes.
SAY = {"forest_quiet": "[[ʃːːːː]]. Do not wake the bear."}

# Three bees: pitch factor, voice-size factor, vibrato rate (Hz), buzz tone (Hz).
# The pitch makes the bee high. The voice size (formants) stays close to 1,
# because a plain "chipmunk" resample made the words very hard to understand.
BEES = {
    "scout": (1.45, 1.06, 6.0, 190.0),  # explains things and warns
    "elder": (1.40, 1.04, 5.0, 160.0),  # tells the story
    "tiny": (1.50, 1.09, 7.0, 220.0),  # jokes and cheers
}
ELDER = ("intro", "moon_hello", "moon_all", "moon_escape", "home_", "king_fall", "end")
TINY = ("joke", "forest_stuck", "lose", "door_open", "low_honey", "hive_sting", "cave_dark")


def bee_for(line_id: str) -> str:
    if line_id.startswith(ELDER):
        return "elder"
    if line_id.startswith(TINY):
        return "tiny"
    return "scout"


def read_lines() -> dict[str, str]:
    source = (ROOT / "src/audio/lines.ts").read_text(encoding="utf-8")
    found = re.findall(r'^\s*(\w+):\s*"((?:[^"\\]|\\.)*)",\s*$', source, re.M)
    return {key: json.loads(f'"{text}"') for key, text in found}


def speak(voice: PiperVoice, text: str, length_scale: float) -> tuple[np.ndarray, int]:
    """Plain speech, with a short breath between sentences."""
    config = SynthesisConfig(length_scale=length_scale)
    parts: list[np.ndarray] = []
    rate = voice.config.sample_rate
    for chunk in voice.synthesize(text, config):
        rate = chunk.sample_rate
        if parts:
            parts.append(np.zeros(int(0.12 * rate)))
        parts.append(trim(np.asarray(chunk.audio_float_array, dtype=np.float64), rate))
    return np.concatenate(parts), rate


def trim(x: np.ndarray, rate: int) -> np.ndarray:
    """Cut silence at both ends, keep a little air, fade the edges."""
    hop = int(0.005 * rate)
    loud = np.array([np.sqrt(np.mean(x[i : i + hop] ** 2)) for i in range(0, len(x), hop)])
    keep = np.nonzero(loud > loud.max() * 0.015)[0]
    start = max(0, keep[0] * hop - int(0.015 * rate))
    end = min(len(x), (keep[-1] + 1) * hop + int(0.05 * rate))
    y = x[start:end].copy()
    fade = int(0.008 * rate)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    return y


def make_small(x: np.ndarray, rate: int, pitch: float, size: float) -> np.ndarray:
    """Raise the pitch and, a little, the formants, with the WORLD vocoder."""
    f0, times = pyworld.harvest(x, rate, f0_floor=60, f0_ceil=450)
    spectrum = pyworld.cheaptrick(x, f0, times, rate)
    noise = pyworld.d4c(x, f0, times, rate)
    bins = np.arange(spectrum.shape[1])

    def stretch(frames: np.ndarray) -> np.ndarray:
        return np.ascontiguousarray([np.interp(bins / size, bins, row) for row in frames])

    return pyworld.synthesize(f0 * pitch, stretch(spectrum), np.clip(stretch(noise), 0, 1), rate)


def envelope(x: np.ndarray, rate: int) -> np.ndarray:
    window = np.hanning(int(0.03 * rate))
    return np.sqrt(np.maximum(np.convolve(x**2, window / window.sum(), mode="same"), 0))


def beeify(x: np.ndarray, rate: int, vibrato_hz: float, buzz_hz: float) -> np.ndarray:
    n = len(x)
    t = np.arange(n) / rate
    # Vibrato: a small moving delay, about 1.8 % pitch wobble.
    depth = 0.018 / (2 * np.pi * vibrato_hz)
    y = np.interp(t + depth * np.sin(2 * np.pi * vibrato_hz * t), t, x)
    # Brighten a little, so consonants stay clear on small speakers.
    y = y + 0.25 * np.diff(y, prepend=y[0])
    # Gentle compression: quiet consonants come up.
    env = envelope(y, rate)
    ref = np.percentile(env, 95)
    y *= np.clip((env / ref + 0.02), 0.08, None) ** -0.22
    # Wing flutter.
    y *= 1 - 0.13 * (0.5 - 0.5 * np.cos(2 * np.pi * 30 * t))
    # Buzz: a soft saw tone that is only there while the bee talks.
    phase = 2 * np.pi * np.cumsum(buzz_hz * (1 + 0.03 * np.sin(2 * np.pi * 3.1 * t))) / rate
    buzz = sum(np.sin(k * phase) / k for k in range(1, 9))
    follow = envelope(y, rate)
    y += buzz * follow * 0.11
    y -= y.mean()
    y = trim(y, rate)
    return y * (PEAK / np.max(np.abs(y)))


def write_wav(path: Path, x: np.ndarray, rate: int) -> None:
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(np.round(x * 32767).astype("<i2").tobytes())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", default=VOICE)
    parser.add_argument("--voices-dir", type=Path, default=ROOT / ".voice-tools/voices")
    parser.add_argument("--out", type=Path, default=ROOT / "public/voice")
    parser.add_argument("--lengths", type=Path, default=ROOT / "src/audio/voice-lengths.json")
    parser.add_argument("--plain", action="store_true", help="no bee effect (for comparing)")
    args = parser.parse_args()

    lines = read_lines()
    args.out.mkdir(parents=True, exist_ok=True)
    model = args.voices_dir / f"{args.voice}.onnx"
    lengths: dict[str, int] = {}
    total = 0
    for line_id, text in lines.items():
        text = SAY.get(line_id, text)
        pitch, size, vibrato_hz, buzz_hz = BEES[bee_for(line_id)]
        # The seed is fixed for each line, so a second run gives the same sound.
        onnxruntime.set_seed(zlib.crc32(line_id.encode()) & 0x7FFFFFFF)
        voice = PiperVoice.load(model)
        if args.plain:
            audio, rate = speak(voice, text, 1.0)
            audio = audio * (PEAK / np.max(np.abs(audio)))
        else:
            audio, rate = speak(voice, text, 1 / SPEED)
            audio = beeify(make_small(audio, rate, pitch, size), rate, vibrato_hz, buzz_hz)
        path = args.out / f"{line_id}.wav"
        write_wav(path, audio, rate)
        lengths[line_id] = round(len(audio) * 1000 / rate)
        total += path.stat().st_size

    for old in args.out.glob("*.wav"):
        if old.stem not in lines:
            old.unlink()
    args.lengths.write_text(json.dumps(lengths, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(lengths)} files, {total / 1e6:.2f} MB, {sum(lengths.values()) / 1000:.0f} s of speech")
    if total >= MAX_TOTAL:
        raise SystemExit("The voice files are too big.")


if __name__ == "__main__":
    main()
