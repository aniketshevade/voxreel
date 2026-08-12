# Contributing

Thanks for looking. This project is useful to the degree that it works on
machines other than the one it was written on, so bug reports about install and
platform issues are as valuable as features.

## Setup

```bash
bun install
python -m venv .venv && source .venv/bin/activate
pip install -e .
cp .env.example .env
```

You will need FFmpeg on your PATH and a voice reference at
`voices/my-voice-reference.wav` — see [voices/RECORDING_SCRIPT.md](voices/RECORDING_SCRIPT.md).

## Where help is most wanted

- **Linux and Windows install paths.** The pipeline was developed on macOS.
  Anything that assumes `brew`, `mps`, or BSD `sed` is a bug.
- **New Motion Canvas primitives.** Add a `.tsx` file under
  `motion-canvas-project/src/primitives/`, register its schema in
  `visual-primitives-manifest.json`, and follow the easing and stagger rules in
  [docs/MOTION.md](docs/MOTION.md).
- **Alternative TTS backends.** Chatterbox is the default, not a commitment.
  A backend needs to accept a reference WAV and return a float array plus a
  sample rate.
- **Caption edge cases.** WhisperX returns `null` timings often enough that
  better interpolation is worth having.

## Ground rules for changes

- Each pipeline stage reads from and writes to `out/<slug>/` and must stay
  independently runnable. Do not couple stages through in-memory state.
- Stages are idempotent, keyed on file mtime. Keep it that way.
- Do not commit media. Voice references, fetched photos, music and rendered
  MP4s are all gitignored, and fetched assets usually may not be redistributed.
- Do not hardcode a brand. Branding comes from `BRAND_MARK` or script
  frontmatter.

## Pull requests

Say what you changed and how you checked it. If it touches rendering, the
useful proof is a rendered clip or a frame grab — motion bugs do not show up in
a diff.
