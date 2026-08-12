// BESPOKE montage scene — "the commons collapses everywhere".
// Many real images, HARD cuts at VARYING cadence + a scale punch on each =
// the high-retention, can't-look-away montage style.
import { makeScene2D, Img, Rect, Gradient } from "@motion-canvas/2d";
import { createRefArray, waitFor, easeOutCubic } from "@motion-canvas/core";
import { COLORS } from "../shared/colors";

// Images fetched by: bun run pipeline/fetch-montage.ts toc "<subjects>"
const IMAGES = [1, 2, 3, 4, 5, 6, 7, 8].map(
  (n) => `/photos/toc-montage/${String(n).padStart(2, "0")}.jpg`,
);
// Varying hold per image (seconds) — fast flashes then a hold = rhythm.
const CADENCE = [0.6, 0.42, 0.32, 0.55, 0.3, 0.7, 0.38, 0.6];

export default makeScene2D(function* (view) {
  view.fill(COLORS.bg);

  const imgs = createRefArray<Img>();
  IMAGES.forEach((src) =>
    view.add(<Img ref={imgs} src={src} x={0} y={0} width={1080} height={1920} scale={1} opacity={0} />),
  );

  // Cream caption scrim on top so captions stay readable over any image.
  view.add(
    <Rect width={1080} height={1920} fill={new Gradient({
      type: "linear", from: [0, -180], to: [0, 960],
      stops: [
        { offset: 0, color: "rgba(244,237,226,0)" },
        { offset: 0.6, color: "rgba(244,237,226,0)" },
        { offset: 1, color: "rgba(244,237,226,0.95)" },
      ],
    })} />,
  );

  for (let i = 0; i < IMAGES.length; i++) {
    imgs[i].opacity(1);
    imgs[i].scale(1.0);
    yield* imgs[i].scale(1.1, CADENCE[i], easeOutCubic); // punch-in during the hold
    imgs[i].opacity(0); // hard cut to next
  }
  yield* waitFor(0.2);
});
