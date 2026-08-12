import { z } from "zod";

export const ArgumentCardSlots = z.object({
  eyebrow: z.string(),
  hook_question: z.string(),
  hook_subline: z.string(),
  claim_tag: z.string().default("Thesis"),
  claim_text: z.string(),
  evidence_headline: z.string(),
  evidence_card1_label: z.string(),
  evidence_card1_body: z.string(),
  evidence_card2_label: z.string(),
  evidence_card2_body: z.string(),
  counter_intro: z.string().default("But..."),
  counter_text: z.string(),
  counter_source: z.string().optional(),
  resolution_headline: z.string(),
  resolution_body: z.string(),
  resolution_quotable: z.string(),
});
