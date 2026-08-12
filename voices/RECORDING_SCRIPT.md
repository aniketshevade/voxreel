# Recording your voice reference

Chatterbox clones a voice from **one short reference clip**. Quality of that clip
decides quality of every video you make. Ten minutes of care here is worth more
than any parameter tuning later.

## What the file must be

| Property | Value |
| -------- | ----- |
| Path     | `voices/<name>-reference.wav` |
| Format   | WAV, mono, 24 kHz or higher |
| Length   | 20–40 seconds of continuous speech |
| Content  | Calm, natural reading — the register you want narrated back |

`<name>` is what you put in script frontmatter as `voice:`. A file named
`voices/my-voice-reference.wav` matches `voice: my-voice`.

## How to record

Phone earbuds are fine. A USB mic is better. What matters far more than the
mic is the **room**: hard walls and echo cannot be removed later.

1. Record in a small, soft room — a closet with clothes, or a bed with a duvet
   nearby, kills reflections better than any plugin.
2. Sit about a hand's width from the mic, slightly off-axis so plosives
   ("p", "b") do not thump.
3. Turn off fans, AC, and anything with a compressor. Chatterbox will happily
   clone a background hum into every video you ever render.
4. Read the passage below at your normal narration pace. Do not perform. The
   model copies your energy level, so read the way you want to sound.
5. Record two or three takes and keep the most relaxed one.

## Passage to read

Read this straight through. It is phonetically varied on purpose — it covers
the vowel and consonant range the model needs to generalise from.

> The question is not whether the system works, but who it works for. Every
> rule written to solve one problem quietly creates another somewhere else.
> When we measure the wrong thing, we get exactly what we measured. A bridge
> judged only by its length will be built long and weak. Five or six careful
> observations beat a thousand loud opinions. So before changing the policy,
> ask a simpler question: what would have to be true for this to fail?

## Converting to WAV

Anything ffmpeg can read can become a valid reference:

```bash
ffmpeg -i raw-recording.m4a -ac 1 -ar 24000 voices/my-voice-reference.wav
```

## Checking it worked

```bash
python pipeline/1-narrate.py scripts/<your-script>.md
```

Listen to `out/<slug>/narration.wav`. If it sounds thin, muffled, or picks up
room echo, re-record — no downstream stage can fix a bad reference.

## A note on consent

Clone your own voice, or a voice whose owner has explicitly agreed. Cloning
someone's voice without their permission is a serious harm and, in a growing
number of jurisdictions, illegal. This repository ships no voice samples for
exactly that reason.
