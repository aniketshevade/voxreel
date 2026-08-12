/**
 * claim-card schema — image-led, karaoke-captioned.
 *
 * The five scenes follow the falsifiable-claim arc:
 *   s1 Hook         — striking image of the topic
 *   s2 Setup        — animation of the mechanism in question
 *   s3 Evidence     — animated chart from script's data block
 *   s4 Counter      — illustration of the steelman idea
 *   s5 Resolution   — closer image, takeaway caption
 *
 * Per-scene captions come from the script's scene bodies via the karaoke
 * caption renderer — there are no per-scene body slots in this schema.
 *
 * Only the chrome is configurable here.
 */
import { z } from "zod";

export default z.object({
  eyebrow: z.string().default("").describe("Top-left chip, e.g. 'Policy claims · No. 01'"),
  outro_brand: z.string().default("").describe("Bottom-right brand mark"),
});
