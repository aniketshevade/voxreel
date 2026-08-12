# Motion and choreography

Rules the built-in primitives follow. Follow them in anything you add, and
scenes from different authors will still feel like one video.

Timing values live in one file — `motion-canvas-project/src/shared/motion.ts`.
Every primitive imports from it, so the feel of the whole system can be tuned
in one place rather than per scene.

## The single biggest tell

**Never use linear easing on organic motion.** It is the clearest amateur
signal in animated video. Default everything to ease-in-out; use `easeOutCubic`
for entrances and `easeInCubic` for exits.

The second biggest tell is everything appearing at once. Stagger sibling
reveals — always.

## Choreography rules

### 1. Visual leads, voice follows

Show an element 0.3–0.5s *before* the narration names it. The eye arrives, then
the voice explains. Animating after the words feels like the video is catching
up with itself.

### 2. Construct, don't switch

Prefer transformation to replacement. Morph, reposition, and recolour existing
elements rather than fading one out and another in. When a diagram gains a
node, the existing nodes stay put.

If replacement is unavoidable, overlap the crossfade by ~0.3s. Never allow a
blank frame.

*Anti-pattern:* scene one fades to black, scene two fades up from black.

### 3. Three-step label reveal

When annotating something, never show the element and its label at the same
instant:

1. Element appears — 0.3–0.5s
2. Indicator (brace, arrow, underline) — 0.2–0.3s delay, then 0.3s
3. Label text fades in beside it — 0.2s delay, then 0.3s

Budget ~1.2–1.5s per annotated item.

### 4. Staggered group entrances

For multiple siblings — bars, nodes, bullet points:

- Stagger 0.15–0.25s per item
- Use the same entrance animation for every sibling
- Make the first item slightly slower (0.4s vs 0.3s); it teaches the pattern

*Anti-pattern:* five bars growing simultaneously.

### 5. Emphasis through isolation

To highlight one of many, colour alone is not enough. Combine:

- Dim the others to ~0.35 opacity over 0.3s
- Scale the target to 1.05 over 0.3s
- Hold while the narration is about it
- Restore everything over 0.3s

### 6. Exit faster than entrance

Entrances need registration time (0.3–0.5s); exits do not (0.2–0.3s). The final
element of a scene may leave slowly (0.5–0.8s) as punctuation.

### 7. Colour encodes meaning

- A colour assigned to a concept keeps that concept for the whole video
- Concepts being compared get distinct colours from their first frame
- Never spend an accent colour on decoration — borders, rules, separators
- Grey (`#888`) means neutral or inactive

### 8. Frames before content

Build data visuals in this order:

1. Background/frame — 0.2s
2. Axes draw, left→right and bottom→top — 0.4s
3. Axis labels fade — 0.3s
4. **Pause 0.3s** so the viewer can orient
5. Data elements stagger in
6. Value labels last, per rule 3

That ~1.2s of setup is not wasted time; it teaches the viewer how to read what
is coming.

### 9. Hold proportional to complexity

After motion completes, hold the static frame:

| Complexity | Hold |
| ---------- | ---- |
| Simple (one label or bar) | 0.3s |
| Medium (annotated node) | 0.5s |
| Complex (full chart, multi-node diagram) | 0.8–1.0s |

Rushed transitions read as anxious.

### 10. Preserve spatial memory

If a scene builds on the previous one, slide the old content aside and build
the new content adjacent to it. If it is a genuinely new topic, use a clean
transition of 0.5–0.8s. Never teleport an element — animate the move.

## Motion vocabulary

| Pattern | Description |
| ------- | ----------- |
| `fade-in` | opacity 0 → 1 over `ENTRANCE_DURATION` |
| `slide-up` | y offset plus fade, eased |
| `draw-line` | SVG path stroke animation, duration proportional to length |
| `grow-bar` | height 0 → target, `easeOutQuint` |
| `connect-nodes` | line draws between two positioned elements |
| `highlight-word` | colour flash and lift, via CSS keyframe |
| `scale-reveal` | scale 0 → 1 from centre |
| `typewriter` | words appear sequentially at `TYPE_PER_WORD` |
| `counter` | numeric tween 0 → target, `easeOutCubic` |

Two techniques make motion feel alive rather than mechanical:

- **Anticipation** — a small reverse movement before the main move.
- **Overshoot and settle** — `easeOutBack`, or `scale(1.1, .25).to(1, .15)`.

Typical move duration is 0.5–3s, with ~1s as the default and 0.3–0.5s for
snappy emphasis.

## Timing constants

```typescript
TIMING.VISUAL_LEAD          // 0.4s
TIMING.ENTRANCE_DURATION    // 0.4s
TIMING.ENTRANCE_FIRST       // 0.5s — first sibling
TIMING.EXIT_DURATION        // 0.25s
TIMING.LABEL_DELAY          // 0.2s
TIMING.LABEL_FADE           // 0.3s
TIMING.STAGGER_INTERVAL     // 0.2s
TIMING.HOLD_SIMPLE          // 0.3s
TIMING.HOLD_MEDIUM          // 0.5s
TIMING.HOLD_COMPLEX         // 0.8s
TIMING.CROSSFADE_OVERLAP    // 0.3s
TIMING.DIM_OPACITY          // 0.35
TIMING.EMPHASIS_SCALE       // 1.05
TIMING.AXIS_DRAW_DURATION   // 0.4s
TIMING.SCENE_TRANSITION     // 0.6s
TIMING.TYPE_PER_WORD        // 0.13s
```
