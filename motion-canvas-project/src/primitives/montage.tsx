import { makeScene2D, Img, Rect, Gradient } from "@motion-canvas/2d";
import { createRefArray, easeOutCubic } from "@motion-canvas/core";
import { COLORS } from "../shared/colors";

/**
 * montage — many images, hard cuts at varying cadence, scale punch on each.
 * High-retention "can't look away" style.
 *
 * Inputs:
 *   images:     string[]   // ordered image paths (order them to match narration)
 *   durationS?: number     // injected by stage 5 = the scene's narration length.
 *                          // The montage fills EXACTLY this span (last image holds,
 *                          // so there is no blank tail and audio/visual stay synced).
 *   accent?:    string
 */
export interface MontageConfig {
  images: string[];
  durationS?: number;
  accent?: string;
  w?: number; // canvas width  (default 1080 vertical; YT passes 1920)
  h?: number; // canvas height (default 1920 vertical; YT passes 1080)
}

export const montageScene = (config: MontageConfig) =>
  makeScene2D(function* (view) {
    view.fill(COLORS.bg);

    const W = config.w ?? 1080, H = config.h ?? 1920;
    const imgs = createRefArray<Img>();
    config.images.forEach((src) =>
      view.add(<Img ref={imgs} src={src} x={0} y={0} width={W} height={H} scale={1} opacity={0} />),
    );

    // Cream caption scrim on top — captions stay readable over any image.
    view.add(
      <Rect width={W} height={H} fill={new Gradient({
        type: "linear", from: [0, -H * 0.18], to: [0, H / 2],
        stops: [
          { offset: 0, color: "rgba(244,237,226,0)" },
          { offset: 0.6, color: "rgba(244,237,226,0)" },
          { offset: 1, color: "rgba(244,237,226,0.95)" },
        ],
      })} />,
    );

    const n = config.images.length;
    const total = Math.max(1.5, config.durationS ?? n * 0.7);

    // Per-image holds: varied (the "vary the frequency" look) but normalized to
    // fill EXACTLY `total` so the montage spans the whole narration.
    const weights = config.images.map((_, i) => 0.7 + (((i * 37) % 10) / 10) * 0.5);
    const sumW = weights.reduce((a, b) => a + b, 0);

    for (let i = 0; i < n; i++) {
      const dur = (weights[i] / sumW) * total;
      imgs[i].opacity(1);
      imgs[i].scale(1.0);
      yield* imgs[i].scale(1.09, dur, easeOutCubic); // punch-in during the hold
      if (i < n - 1) imgs[i].opacity(0);             // hard cut; LAST image holds = no blank tail
    }
  });
