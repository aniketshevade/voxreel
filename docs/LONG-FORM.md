# YouTube long-form

Long-form is not a reel on its side. Different canvas, different subtitles,
different chrome, and one animation rule that matters far more than it does in
a 45-second clip.

Set `format: youtube-longform` in script frontmatter. Output lands in
`out/<slug>/`.

## Canvas

- **1920×1080 at 30fps.**
- Title-safe inset ~5% (96px) on all sides; action-safe ~3.5%.
- Do not reuse vertical scenes. Author horizontal variants — see the note on
  variants in [TRANSITIONS.md](TRANSITIONS.md).

## Subtitles

Long-form subtitles are quieter than reel karaoke, because the diagram is
doing the work and the viewer is not scrolling past.

- Lower third, centred, at most two lines, roughly 42–48px.
- Fewer words on screen. Let the visual carry the beat.
- No large karaoke pill. Emphasise the current word subtly — a slight weight or
  colour shift — not the bouncing reel treatment.
- White text with a soft shadow, on a faint scrim **only** where it crosses a
  photo. No scrim over clean vector scenes.

## Chrome

- **Header:** a small chapter label, top-left, monospace, low opacity — e.g.
  `THE COMMONS · 02`. Not the reel's filled pill.
- **Footer:** brand mark bottom-right at low opacity, from `BRAND_MARK`. An
  optional progress hairline can run along the very bottom edge.
- Both must clear the title-safe inset.

## Never freeze

This is the rule that separates long-form that holds attention from long-form
that does not.

**Every scene must stay visually alive for its entire narration span.** Scenes
are duration-aware — the render stage injects `durationS` — so the pattern is:
play the main beat, then continue with ambient motion until the scene ends.
Drift, bob, shimmer, a slow push. Never a held clone frame.

In a reel, a 1.5-second freeze is survivable. Across eleven minutes, freezes
are why viewers leave.

Everything else follows the general rules: motion every 2–4 seconds, a pattern
interrupt every 20–30 seconds, hard cuts by default, dip-to-colour only at
chapter breaks, and cuts landing on stressed words.

## Pipeline

Narration (Chatterbox) and alignment (WhisperX) are shared with the vertical
path — only rendering and compositing differ. Scenes render at 1920×1080 and
composite with the horizontal chrome and the cleaner subtitle treatment.
