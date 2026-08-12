# Transitions, rhythm, and finish

How scenes join, how often things move, and the final pass that makes mixed
content look like one video.

## Cut rhythm

- **Something moves, enters, or transforms every 2–4 seconds.** Dead frames are
  where viewers leave.
- **Pattern interrupt every 20–30 seconds** in long-form: a sudden push-in, a
  colour flash, the motif reappearing.
- **Vary shot length deliberately.** Long contemplative holds of 4–6s against
  stacked reveals of 0.5–1s. Uniform shot length is monotonous regardless of
  how good each shot is.

## Sync cuts to stressed words

This is the strongest professional-edit signal available, and this pipeline
gets it almost for free: WhisperX produces per-word timings in
`out/<slug>/timings.json`.

Land every cut and reveal **on a stressed narration word**, never mid-clause.
A cut that lands two syllables early reads as sloppy even to viewers who cannot
say why.

## Transition catalogue

Hard cuts should be roughly 80% of your transitions. Reach for anything else
only with a reason.

| Transition | Use when | Motion Canvas | FFmpeg |
| ---------- | -------- | ------------- | ------ |
| **Hard cut** (default) | New idea, on the beat | next scene, no transition | `concat`, no xfade |
| **Match cut** (premium) | Continuous topic, changed form | reuse the same node, tween props | align frames, hard cut |
| **Morph** (hero moments) | One shape becomes another | tween SVG path / polygon points | render in MC |
| **Mask / wipe** | Lists and progressive reveals | parent under a clip `Rect`, tween mask | `xfade=wipeleft`, `circleopen` |
| **Motif carry-over** | Cohesion across a cut | project-scope the node into both scenes | `overlay` the same PNG |
| **Push / pull zoom** | Entering a screen, changing scale of argument | tween camera or parent scale | `zoompan` (stills) |
| **Fade through colour** | Chapter breaks only | `fadeTransition()` | `xfade=fadeblack` / `fadewhite` |
| **Dissolve** | Time jumps and reflective beats only | `all(a.opacity(0,d), b.opacity(1,d))` | `xfade=dissolve` |
| **Slide** | Sequential steps | `slideTransition(Direction.Left, 0.6)` | `xfade=slideleft` |
| **Cube, star, clock wipe, page curl** | Never | — | — |

Never use a dissolve on crisp logical steps; it muddies causation. Save it for
time passing or a change of register.

If you do use an FFmpeg `xfade`, apply easing to it via the xfade-easing
extension (`easing=ease-in-out`). An un-eased xfade has the same linear
problem as an un-eased tween.

## Anti-template: lock the system, vary the scene

The reason template-built videos look template-built is that the *composition*
repeats. The fix is not more templates — it is fewer, at a different level:

- **Fix globally:** palette, typography, finish, motion grammar. These live in
  `src/shared/colors.ts` and `src/shared/motion.ts`.
- **Reinvent per scene:** composition, staging, which primitive carries the
  idea.

That combination is how professional channels stay recognisable without
reusing layouts. Variation across scenes is also the specific signal platforms
reward when distinguishing craft from mass-produced output.

## Motifs

Define one recurring motif per video as a reusable component. Seed it in the
hook, bring it back with a *different state* each time, use it as the
carry-over element across cuts, and resolve it at the close.

A motif that returns unchanged is wallpaper. A motif that returns changed is
narrative.

## Finish layer

An optional final pass over each clip unifies footage from different sources —
vector scenes, stock photos, charts — into one look:

- Subtle film grain and a light vignette.
- Optional 12fps-on-24fps stutter on the graphics layer for a hand-made
  feel (`fps=12` before compositing into the 24fps master).

Apply it to everything or nothing. A grain pass on some scenes and not others
is worse than no grain at all.

## Vertical and horizontal are variants, not crops

| | Vertical (1080×1920) | Horizontal (1920×1080) |
| --- | --- | --- |
| Safe zone | ~900×1200 centred | 5% title-safe inset |
| Avoid | bottom ~380px (captions), top ~20% and right ~15% (platform UI) | 3.5% action-safe edges |
| Captions | Bold, high contrast, word-by-word or 2–3 word chunks | Cleaner, smaller, lower third, max two lines |

**Author both, never crop one into the other.** A composition designed for a
tall frame has its subject where the wide frame has empty space, and cropping
puts your captions under the platform's own UI.
