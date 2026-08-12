import { makeScene2D, Img, Rect, Txt, Gradient } from "@motion-canvas/2d";
import { all, createRef, easeOutCubic, waitFor } from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * photo-ken-burns — full-bleed photograph with slow zoom + pan.
 *
 * Inputs:
 *   src:       string                  // local path or http URL to image
 *   pan?:      "left"|"right"|"up"|"down"|"center"  (default center)
 *   zoom?:     number                  // 1.0..1.20 (default 1.08)
 *   eyebrow?:  string                  // optional small label top-left
 *   accent?:   AccentName
 *
 * Animation: image scales 1.0 → zoom over scene duration, with optional pan.
 */
export interface PhotoKenBurnsConfig {
  src: string;
  pan?: "left" | "right" | "up" | "down" | "center";
  zoom?: number;
  eyebrow?: string;
  accent?: string;
}

export const photoKenBurnsScene = (config: PhotoKenBurnsConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    view.fill(COLORS.bg);

    const finalZoom = Math.max(1.02, Math.min(1.25, config.zoom ?? 1.08));
    const pan = config.pan ?? "center";
    const panOffset = 60; // pixels of x/y drift

    // Pan target offsets
    const dx = pan === "left" ? -panOffset : pan === "right" ? panOffset : 0;
    const dy = pan === "up"   ? -panOffset : pan === "down"  ? panOffset : 0;

    // Image — fills 1080x1920, anchored centre, slowly scales + drifts
    const imgRef = createRef<Img>();
    view.add(
      <Img
        ref={imgRef}
        src={config.src}
        x={0}
        y={0}
        width={1200}     // slightly wider than 1080 so zoom doesn't reveal edges
        height={2100}    // wider/taller than 1920 by ~9% — covers any pan
        scale={1.0}
      />,
    );

    // Cream caption scrim — bottom ~45% fades to brand cream so the dark-ink
    // karaoke captions (added at composite) stay legible on any photo, and the
    // photo reads as a framed brand card rather than raw full-bleed stock.
    view.add(
      <Rect
        x={0}
        y={0}
        width={1080}
        height={1920}
        fill={new Gradient({
          type: "linear",
          from: [0, -180],
          to: [0, 960],
          stops: [
            { offset: 0.0, color: "rgba(244,237,226,0)" },
            { offset: 0.55, color: "rgba(244,237,226,0)" },
            { offset: 0.85, color: "rgba(244,237,226,0.94)" },
            { offset: 1.0, color: "#f4ede2" },
          ],
        })}
      />,
    );

    // NOTE: the eyebrow chip is stamped by the composite (chrome) stage on
    // every scene. The photo primitive must NOT render its own, or it
    // double-stamps (the ghosted overlap bug). Chrome handles it.

    // Ken Burns over the full scene budget. We render for ~6s by default;
    // the composite stage pads to narration scene duration via tpad if needed.
    const duration = 6.0;
    yield* all(
      imgRef().scale(finalZoom, duration, easeOutCubic),
      imgRef().x(dx, duration, easeOutCubic),
      imgRef().y(dy, duration, easeOutCubic),
    );
  });
