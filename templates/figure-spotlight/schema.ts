/**
 * figure-spotlight schema — image-led, karaoke-captioned (refactored).
 *
 * Use when the note centres on a thinker / historical figure.
 *
 *   s1 Title    — typographic gradient (no asset, fallback)
 *   s2 Portrait — Wikimedia bust / painting, Ken Burns
 *   s3 Idea     — Lottie metaphor for the central idea
 *   s4 Quote    — period image background, quote overlays
 *   s5 Legacy   — the figure's enduring artifact (book, monument, etc.)
 *
 * Captions come from the script's scene bodies via the karaoke renderer.
 * Most rich-text slots from the legacy schema (idea_headline, quote_text,
 * legacy_body, etc.) are removed — the captions handle that content.
 *
 * The chrome-level slots that remain are the eyebrow chip and the brand mark
 * shown over the persistent top-left / bottom-right regions of every scene.
 */
import { z } from "zod";

export const FigureSpotlightSlots = z.object({
  eyebrow: z.string().default("").describe("Top-left chip, e.g. 'Thinkers · No. 01'"),
  outro_brand: z.string().default("").describe("Bottom-right brand mark"),

  // Optional: legacy fields kept for backward compatibility with existing
  // marcus-aurelius.md frontmatter — ignored by the image-led composition.
  name_html: z.string().optional(),
  dates: z.string().optional(),
  descriptor: z.string().optional(),
  portrait_image: z.string().optional(),
  portrait_caption: z.string().optional(),
  idea_headline: z.string().optional(),
  idea_body_html: z.string().optional(),
  quote_text: z.string().optional(),
  quote_attribution: z.string().optional(),
  legacy_headline: z.string().optional(),
  legacy_body: z.string().optional(),
});
