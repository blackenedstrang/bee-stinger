# Bee voices: how to make them again

The game plays `public/voice/<id>.wav`. `tools/make_voices.py` makes these files and
`src/audio/voice-lengths.json` from the texts in `src/audio/lines.ts`.
Run all commands in PowerShell from the project folder. All tool files stay in
`.voice-tools/`, which git ignores.

## Set up (once, needs about 300 MB and a network connection)

```powershell
$env:UV_CACHE_DIR = "$PWD\.voice-tools\uv-cache"
uv venv --python 3.12 .voice-tools\venv
uv pip install --python .voice-tools\venv\Scripts\python.exe piper-tts==1.9.2 pyworld==0.3.5 numpy==2.5.5 onnxruntime==1.32.0
.voice-tools\venv\Scripts\python.exe -m piper_tts.download_voices en_US-joe-medium --data-dir .voice-tools\voices
```

Python 3.15 does not work. Use 3.12.

## Make the files

```powershell
.voice-tools\venv\Scripts\python.exe tools\make_voices.py
```

The same texts and package versions give the same files again. After the run you can
delete `.voice-tools\uv-cache`.

## Change something

- Text: edit `src/audio/lines.ts` (one `id: "text",` per line) and run the script.
- A word is read wrongly: add the line to `SAY` in the script. `[[...]]` holds phonemes.
- Sound of a bee: `BEES` (pitch, voice size, vibrato, buzz) and `SPEED` in the script.
  A voice size far above 1.1 makes the words hard to understand.
- Which bee says a line: `ELDER` and `TINY` in the script; all other lines use `scout`.
- `--plain --out <folder> --lengths <file>` writes the voice without the bee effect,
  to compare.

## What the effect does

Piper speaks 10 % faster. The WORLD vocoder (pyworld) raises the pitch by 40 to 50 %
and the formants by only 4 to 9 %. Then: light vibrato, a little more treble, gentle
compression, a 30 Hz wing flutter, a quiet buzz that follows the voice, trimmed
silence, and a peak of 0.85.
