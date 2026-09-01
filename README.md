# voxreel

**Write a markdown script. Get back a narrated, animated video in your own voice.**

voxreel is a local, open-source pipeline for making faceless explainer videos —
vertical Reels/Shorts (1080×1920) and YouTube long-form (1920×1080). You write
the script; it clones your voice, animates the visuals, times the captions to
the spoken word, scores it with music, and renders an MP4.

No subscription. No render credits. No uploading your voice to anyone's server.
Everything runs on your machine.

```bash
bun make example-reel
# → out/example-reel/reel.mp4
```

---

## Why this exists

The tools for this are all free and all open — they are just tedious to wire
together. Commercial "AI video" services charge monthly for the wiring, and
most of them produce the same recognisable template slop that YouTube has been
demonetising since 2026.

voxreel is the wiring, plus an opinionated craft layer: real motion-design
principles, word-level caption timing, and a documented house style — the
choreography and pacing rules that separate an explainer that holds attention
from one that does not (see [docs/](#documentation)).

| | voxreel | Typical SaaS |
| --- | --- | --- |
| Cost | Free | $20–100/month |
| Voice | Cloned locally, never uploaded | Uploaded to vendor |
| Output | You own it | Often watermarked / licence-limited |
| Style | Yours, in code | Their templates |
| Offline | Yes (after model download) | No |

---

## What you get

- **Your voice, cloned locally** — [Chatterbox TTS](https://github.com/resemble-ai/chatterbox)
  from a single 30-second reference clip.
- **Karaoke captions** — [WhisperX](https://github.com/m-bain/whisperX) forced
  alignment gives per-word timings, so each word lights up exactly as spoken.
- **Two visual engines** — photo-led templates for fast turnaround, or
  [Motion Canvas](https://motioncanvas.io/) vector animations (the code-driven
  sibling of 3Blue1Brown's Manim) for explainer-grade motion.
- **Automatic assets** — stock photos, portraits, icons and background music
  pulled from free APIs and cached locally.
- **A local web studio** — write, render, preview and caption at
  `localhost:3000`.

---

## Requirements

| Tool | Why | Install |
| ---- | --- | ------- |
| [Bun](https://bun.sh) ≥ 1.1 | Orchestration, compose, render stages | `curl -fsSL https://bun.sh/install \| bash` |
| Python 3.10–3.12 | TTS + alignment | [python.org](https://www.python.org/downloads/) |
| [FFmpeg](https://ffmpeg.org) | Audio mixing, compositing | `brew install ffmpeg` / `apt install ffmpeg` |

A GPU is optional but strongly recommended. On CPU, expect narration of a
60-second script to take several minutes; on CUDA it is near real time.
Apple Silicon works via `--device mps`.

First run downloads ~2–3 GB of model weights (Chatterbox + WhisperX). That is
a one-time cost; after it, the pipeline runs fully offline apart from asset
fetching.

---

## Install

```bash
git clone https://github.com/aniketshevade/voxreel.git
cd voxreel

bun install

python3.12 -m venv .venv           # 3.13 is not supported — see note below
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -e .

# Vector-animation engine has its own dependencies
cd motion-canvas-project && npm install && cd ..
```

> **Python 3.13 will fail to install.** The TTS and alignment stacks pin
> incompatible torch versions unless whisperx is held at 3.3.x, and that
> combination requires numpy 1.x, which publishes no 3.13 wheels. pip then
> tries to build numpy from source and dies. Use 3.10, 3.11 or 3.12.

Then add your API keys (all free tiers, all optional):

```bash
cp .env.example .env
```

| Key | Used for | Free tier |
| --- | -------- | --------- |
| `PEXELS_API_KEY` | Stock photos | [pexels.com/api](https://www.pexels.com/api/) |
| `UNSPLASH_ACCESS_KEY` | Photo fallback | [unsplash.com/developers](https://unsplash.com/developers) |
| `PIXABAY_API_KEY` | Background music | [pixabay.com/api/docs](https://pixabay.com/api/docs/) |
| `BRAND_MARK` | Corner brand text (optional) | — |

Without keys the pipeline still runs; you supply visuals yourself in
`assets/library/<slug>/`.

---

## Record your voice

This is the step that decides your output quality. Record 20–40 seconds of calm
speech and save it as `voices/my-voice-reference.wav`:

```bash
ffmpeg -i raw-recording.m4a -ac 1 -ar 24000 voices/my-voice-reference.wav
```

[voices/RECORDING_SCRIPT.md](voices/RECORDING_SCRIPT.md) has a passage to read,
mic technique, and the room advice that matters more than the microphone.

> **Clone your own voice, or one you have explicit permission to use.** Cloning
> someone's voice without consent is a serious harm and increasingly illegal.
> This repo deliberately ships no voice samples.

---

## Quick start

```bash
bun studio                     # web UI at localhost:3000
```

Or from the command line:

```bash
bun make example-reel          # photo-led vertical reel
bun make-v3 example-vector     # vector-animation reel
```

Both read `scripts/<slug>.md` and write to `out/<slug>/reel.mp4`.

Every stage is idempotent — re-running skips work whose output is newer than
its input. Use `--force` to rebuild, `--skip=2,5` to skip stages.

---

## Writing a script

A script is one markdown file: frontmatter defines the visuals, the body is
what gets narrated.

```yaml
---
title: "Survivorship Bias"
concept: example-reel
voice: my-voice          # → voices/my-voice-reference.wav
mood: thoughtful         # music search hint
template: claim-card
assets:
  s1: { type: photo,        subject: "vintage military aircraft on airfield" }
  s2: { type: illustration, subject: "aircraft diagram schematic outline" }
slots:
  eyebrow: "Thinking tools · No. 01"
---

# Scene 1 · Hook

In the Second World War, statisticians were asked a simple question. Where
should we add armour to our bombers?

# Scene 2 · The obvious answer

They mapped every bullet hole on the planes that came back. The damage
clustered on the wings and the tail.
```

Each scene **must** start with `# Scene N · Title`. The body text under it is
what is spoken and captioned.

Two runnable examples ship in [`scripts/`](scripts/):
`example-reel.md` (photo-led template) and `example-vector.md` (Motion Canvas
primitives). [docs/WRITING-SCRIPTS.md](docs/WRITING-SCRIPTS.md) covers what
makes a script work before it ever reaches the renderer.

---

## How it works

```
script.md
   ↓  Chatterbox TTS            narration.wav   (your cloned voice)
   ↓  WhisperX                  timings.json    (per-word start/end)
   ↓  asset fetch               photos, icons, portraits
   ↓  Pixabay + FFmpeg          music.mp3       (trimmed, ducked to −20 dB)
   ↓  Motion Canvas / templates per-scene visuals
   ↓  HyperFrames + FFmpeg      reel.mp4
   ↓  ffprobe quality gate      pass/fail
```

Run any stage alone:

| Stage | Command | Produces |
| ----- | ------- | -------- |
| 1 | `python pipeline/1-narrate.py scripts/<slug>.md` | `narration.wav`, `scenes.json` |
| 2 | `python pipeline/2-align.py <slug>` | `timings.json` |
| 3 | `bun run assets/fetch.ts <slug>` | `assets.json` + cached media |
| 4 | `bun run music/pixabay.ts <slug> <mood>` | `music.mp3` |
| 5 | `bun run pipeline/3-compose.ts <slug>` | `index.html`, `styles.css` |
| 6 | `bun run pipeline/4-render.ts <slug>` | `reel.mp4` |

---

## Two visual engines

**Photo-led (`bun make`)** — full-bleed stock photos with Ken Burns motion and
three shipping templates: `claim-card` (evidence → counter → payoff),
`figure-spotlight` (a thinker or historical figure), and `mechanism`
(colour-coded "X causes Y", two actors).

**Vector (`bun make-v3`)** — Motion Canvas animations on a cream palette, with
ten composable primitives:

| Primitive | Use when |
| --------- | -------- |
| `concept-diagram` | Nodes and edges — relations, feedback loops |
| `causal-chain` | Sequential X → Y → Z |
| `comparison` | Parallel input → output branches |
| `data-bar` | Numerical comparison, 2–5 categories |
| `data-reveal` | One big number with context |
| `line-graph` | A trend over time |
| `timeline` | Dated events on a spine |
| `quote-reveal` | Quote plus attribution |
| `principle-card` | A single bold statement |
| `list-bullets` | 3–5 points |
| `photo-ken-burns` | A real photograph, slow zoom |

Schemas live in [`visual-primitives-manifest.json`](visual-primitives-manifest.json).

---

## Documentation

The pipeline encodes opinions about craft. They are written down rather than
buried in code, so you can follow them or argue with them:

| Doc | What it covers |
| --- | --- |
| [WRITING-SCRIPTS.md](docs/WRITING-SCRIPTS.md) | Why machine-written scripts sound wrong, and the compression method that fixes it. Pace, structure, anchor points. |
| [MOTION.md](docs/MOTION.md) | Choreography rules every primitive follows — staggering, easing, label reveals, hold durations. |
| [TRANSITIONS.md](docs/TRANSITIONS.md) | Cut rhythm, the transition catalogue, motifs, and why vertical and horizontal are variants rather than crops. |
| [LONG-FORM.md](docs/LONG-FORM.md) | What changes for YouTube: canvas, subtitles, chrome, and the no-freeze rule. |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stage contract, artifacts, and how to add a primitive, template, or TTS backend. |

---

## Known issues

- The Bun orchestrator can hang at exit after a successful render. The MP4 is
  already on disk; kill the process.
- WhisperX occasionally mishears a word, and sometimes returns `null` timings
  for short numbers ("9", "1947"). The compose stage interpolates from
  neighbours; re-narrate if a word is badly wrong.
- HyperFrames warns about sparse keyframes and `missing_timeline_registry` on
  V3 composites. Both are non-blocking — captions use CSS keyframes, not GSAP.
- `data-start` / `data-end` attributes are auto-gated by HyperFrames as timed
  visibility. Captions use `data-w-start` / `data-w-end` to avoid this; do not
  rename them.

---

## Contributing

Issues and pull requests are welcome — especially new Motion Canvas primitives,
additional TTS backends, and Linux/Windows install fixes. See
[CONTRIBUTING.md](CONTRIBUTING.md).

---

## Licence and credits

MIT — see [LICENSE](LICENSE).

Standing on: [Chatterbox TTS](https://github.com/resemble-ai/chatterbox),
[WhisperX](https://github.com/m-bain/whisperX),
[Motion Canvas](https://motioncanvas.io/), [FFmpeg](https://ffmpeg.org),
[Bun](https://bun.sh), [Hono](https://hono.dev), and the free tiers of Pexels,
Unsplash, Wikimedia and Pixabay.

Fetched media stays under the licence of its source. The pipeline caches it
locally and does not redistribute it — check each source's terms before
publishing commercially.

Built for [Knowgyan](https://github.com/aniketshevade), and released in the
hope that "make a video in your own voice" stops being a subscription.
