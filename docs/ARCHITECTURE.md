# Architecture

How the pipeline is put together, for anyone extending it.

## The core idea

Every stage is a **separate process that reads files and writes files**. No
stage imports another. State lives in `out/<slug>/`, not in memory.

That constraint is deliberate. It means any stage can be run alone, re-run
after a crash, replaced with a different implementation, or debugged by
inspecting its output on disk. It is also why the pipeline can mix Python
(where the ML libraries are) and TypeScript (where the rendering is) without
an RPC layer between them.

```
scripts/<slug>.md
        │
        ▼
┌───────────────┐
│ 1  narrate    │  Python · Chatterbox    → narration.wav, scenes.json
│ 2  align      │  Python · WhisperX      → timings.json
│ 3  assets     │  Bun    · stock APIs    → assets.json + cached media
│ 4  music      │  Bun    · Pixabay       → music.mp3
│ 5  compose    │  Bun                    → index.html, styles.css
│    or render  │  Bun    · Motion Canvas → scene MP4s
│ 6  mix        │  FFmpeg                 → ducked audio bed
│ 7  composite  │  HyperFrames + FFmpeg   → reel.mp4
│ 8  gate       │  ffprobe                → pass / fail
└───────────────┘
        │
        ▼
out/<slug>/reel.mp4
```

## Artifacts

Everything a stage produces goes in `out/<slug>/`:

| File | Written by | Contains |
| ---- | ---------- | -------- |
| `narration.wav` | narrate | Full narration, scenes joined with 0.4s gaps |
| `scenes.json` | narrate | Per-scene text and start time |
| `timings.json` | align | Per-word start/end, from forced alignment |
| `assets.json` | assets | Resolved media path per scene |
| `music.mp3` | music | Trimmed, faded, level-matched bed |
| `index.html` | compose | The renderable document (photo-led path) |
| `reel.mp4` | composite | Final output |

Inspecting any of these tells you which stage misbehaved. A caption timing bug
is visible in `timings.json` long before it is visible in a render.

## Idempotency

Stages compare mtimes and skip work whose output is newer than its input. This
is what makes iteration bearable — changing the music mood should not re-run a
four-minute narration.

```bash
bun make <slug>              # skip everything already current
bun make <slug> --force      # rebuild all
bun make <slug> --skip=2,5   # skip specific stages
```

If you add a stage, honour this. Compare your output mtime against every input
you consume, and no-op when you are current.

## The two visual paths

They diverge only after alignment and converge again at compositing.

**Photo-led** (`make.ts`) composes an HTML document — templates from
`templates/<name>/` with a shared chrome layer — and HyperFrames renders it
frame by frame. Captions are pure CSS keyframes, which is why they survive
frame-accurate seeking.

**Vector** (`make-v3.ts`) writes a Motion Canvas scene per beat, drives the
Motion Canvas render UI headlessly with Playwright, and stitches the resulting
clips. Primitives live in `motion-canvas-project/src/primitives/`.

Both paths read the same `timings.json`, so caption behaviour is identical
across them.

## Adding a primitive

1. Create `motion-canvas-project/src/primitives/<name>.tsx`, exporting a
   generator function that accepts `{ durationS, ...data }`.
2. Keep animating for the whole `durationS` — see the no-freeze rule in
   [LONG-FORM.md](LONG-FORM.md).
3. Import timing values from `src/shared/motion.ts` and colours from
   `src/shared/colors.ts`. Do not hardcode either.
4. Register the data schema in `visual-primitives-manifest.json`.
5. Follow the choreography rules in [MOTION.md](MOTION.md) — staggered
   entrances, eased everything, labels after elements.

## Adding a template

Templates are `templates/<name>/`:

| File | Purpose |
| ---- | ------- |
| `composition.template.html` | Markup with `{{PLACEHOLDER}}` slots |
| `schema.ts` | Zod schema for the frontmatter `slots:` block |
| `styles.css` | Template-specific styling |

`templates/_base/` holds the shared chrome, caption CSS, and karaoke script
that every template inherits. Put anything reusable there rather than copying
it between templates.

## Captions

The compose stage groups words from `timings.json` into sentences (splitting on
`.!?`), then emits each word as a span carrying its own start time as an
`animation-delay`. A CSS keyframe fires exactly when the word is spoken.

There is no JavaScript timer involved, which is what makes captions correct
under frame-by-frame rendering.

**Do not rename `data-w-start` / `data-w-end`.** HyperFrames treats
`data-start` / `data-end` on any element as a timed-visibility directive, so
the deliberately different attribute names are load-bearing.

## Adding a TTS backend

Chatterbox is the default, not a commitment. A replacement needs to accept a
reference WAV path plus text, and return a float array with a sample rate.
Stage 1 owns silence trimming and scene concatenation, so a backend only has to
synthesise.

Synthesise **per scene**, not per sentence. Passing a whole scene at once gives
the model the context to produce natural prosody across sentence boundaries;
synthesising sentence by sentence and stitching produces audibly choppy joins.
