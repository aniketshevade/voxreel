/**
 * mechanism schema — image-led, karaoke-captioned, two-actor color coding.
 *
 * Use when the source note names a causal mechanism ("REM sleep enables
 * creativity by linking distant associations", broken-window fallacy, etc.).
 *
 *   s1 Question   — abstract setup of the puzzle
 *   s2 Actors     — introduce the two protagonists (color-coded)
 *   s3 Step 1     — actor A acts on actor B (the cause)
 *   s4 Step 2     — the second-order effect (often a chart or animation)
 *   s5 Implication — real-world manifestation of the mechanism
 *
 * The optional `actor_a_name` / `actor_b_name` slots let the caption renderer
 * tint matching words in those actors' colors automatically — useful for
 * 3Blue1Brown-style "follow the X variable" emphasis.
 */
import { z } from "zod";

export const MechanismSlots = z.object({
  eyebrow: z.string().default("").describe("Top-left chip, e.g. 'Mechanisms · No. 01'"),
  outro_brand: z.string().default("").describe("Bottom-right brand mark"),
  // Optional actor color-coding
  actor_a_name: z.string().optional(),
  actor_a_color: z.string().optional(),
  actor_b_name: z.string().optional(),
  actor_b_color: z.string().optional(),
});
