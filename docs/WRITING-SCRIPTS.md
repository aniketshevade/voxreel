# Writing scripts that don't sound automated

The pipeline will faithfully render a bad script. Most of the quality gap
between an automated video and a studio one is decided here, before any
rendering happens.

This is the part no tool can do for you. What follows is the set of rules the
templates and primitives were built to serve.

## The core problem with machine-written scripts

A language model writes at final length on the first pass. That produces prose
where **every line is a standalone assertion** — a stack of aphorisms with no
connective tissue. Human explainer writing sounds different because it is the
residue of compression: written long, then cut repeatedly.

The fix is mechanical:

1. Over-write 5–8× your target length as exploratory thinking. Do not try to
   be good; try to be complete.
2. Compress in passes. Established channels do thirty to fifty passes to get
   from ~8,000 words down to ~1,000.
3. Enforce one hard rule while compressing: **every paragraph must open by
   referencing the previous idea.** "So…", "But…", "Which means…", "The
   problem with that…". If a paragraph can be moved anywhere without damage,
   it is an aphorism, not an argument. Cut it.
4. State the spine before writing: *"This argues X, because A → B → C,
   therefore Y."* Cut any line that does not advance A → B → C.

## Structure

Use the three-act arc that explainer video has converged on:

| Act | Job |
| --- | --- |
| **Hook** | A tension or counter-intuitive promise. Something is wrong, or is not what it seems. |
| **Escalation** | Each idea *causes* the next. Not a list — a chain. |
| **Payoff** | A reframe that recontextualises the hook. The viewer should reread the opening in their head. |

Rule of three works for examples and steps. Two feels incomplete; four drags.

## Length and pace

| Metric | Target |
| ------ | ------ |
| Narration pace | 110–140 words per minute for explanatory content |
| Word count | minutes × ~130 |
| Visual beat | something changes every 4–7 seconds |
| Pattern interrupt | every 20–30 seconds in long-form |

Narrate slowly. The most common failure in an animated explainer is a script
too dense for its visuals — the animation cannot finish before the next
sentence arrives. **When a beat cannot land in time, cut words. Never speed up
the animation.**

## Write for anchor points, not topics

Once the narration is locked, go through it and mark every concrete noun,
number, and emotional word. Each one is a required visual beat.

The visual must **embody** the word, not merely relate to the topic. For
"loneliness", a figure receding into empty space embodies it; a stock photo of
someone holding a phone merely relates to it. That distinction is most of the
perceived quality difference between amateur and professional work.

Prefer a metaphor to a chart. Reach for a chart only when the data itself is
the point.

## One motif per video

Pick a single recurring visual idea — a shape, a place, a character, a
diagram that keeps returning. Seed it in the hook, bring it back three or four
times *with variation*, and resolve it at the close. Cohesion comes from the
motif, not from using the same template everywhere.

## The scene format

Each scene is a `# Scene N · Title` header. The body under it is spoken and
captioned verbatim.

Keep one idea per scene. If a scene's narration runs past ~25 seconds, it is
two scenes. If it is under ~4 seconds, it is a fragment — merge it.

```markdown
# Scene 3 · The response

Citizens responded rationally. They started breeding snakes at home, because
more snakes meant more bounties.
```

Write full sentences with terminal punctuation. The compose stage groups words
into caption lines by splitting on `.!?` — run-on scenes produce caption blocks
too long to read.

Avoid in narration text, because the aligner and the captioner both handle
them badly:

- Digits and symbols — write "nineteen forty-seven", not "1947"; "per cent",
  not "%". Word-level alignment frequently returns null timings on bare
  numerals.
- Parentheticals and em-dash asides. They read as stumbles in synthesised speech.
- Acronyms you would not say aloud letter by letter.

## The honest cost note

Auteur-quality animation runs 50–100 human hours per video at the top end.
There is no automated path to that tier — the fully automated path *is* the
low-quality tier that platforms began demonetising in 2026.

What this pipeline removes is the mechanical labour: narration, alignment,
caption timing, asset fetching, compositing, encoding. What it cannot remove is
editorial judgement at every anchor point. That judgement is the entire
difference. Use the tool to make the craft affordable, not to skip it.
