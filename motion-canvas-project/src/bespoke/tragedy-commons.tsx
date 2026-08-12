// BESPOKE scene for "Tragedy of the Commons" — NOT a reusable primitive.
// A shared field greens up, fills with sheep in calm waves, then the flock
// floods in and the grass collapses to dust. Hand-authored animation.
import { makeScene2D, Rect, Circle, Txt, Node, Layout } from "@motion-canvas/2d";
import {
  all, chain, createRef, createRefArray, easeOutBack, easeOutCubic, waitFor, range,
} from "@motion-canvas/core";
import { COLORS } from "../shared/colors";

const GREEN = "#5b8a3c";
const DULL = "#8f8a3a";
const BROWN = "#8a6a45";
const BARREN = "#ab8d65";
const WOOL = "#f6f1e7";
const HEAD = "#3a342b";

export default makeScene2D(function* (view) {
  view.fill(COLORS.bg);

  const title = createRef<Txt>();
  view.add(
    <Txt ref={title} text={"The Tragedy\nof the Commons"} y={-700} fill={COLORS.ink}
      fontFamily="Inter, system-ui, sans-serif" fontWeight={800} fontSize={64} lineHeight={72}
      opacity={0} textAlign="center" />,
  );

  // The shared field
  const field = createRef<Rect>();
  view.add(
    <Rect ref={field} y={150} width={860} height={620} radius={48} fill={GREEN} scale={0}
      shadowColor="rgba(28,24,18,0.20)" shadowBlur={44} shadowOffsetY={18} />,
  );

  // grass tufts along the field
  const grass = createRefArray<Rect>();
  const grassLayer = createRef<Layout>();
  view.add(<Layout ref={grassLayer} y={150} opacity={0} />);
  for (let i = 0; i < 16; i++) {
    grassLayer().add(
      <Rect ref={grass} x={-360 + i * 48} y={-282} width={9} height={40} radius={4}
        fill="#3e6b2a" offsetY={1} />,
    );
  }

  // sheep — body + head, added at scale 0
  const sheepLayer = createRef<Layout>();
  view.add(<Layout ref={sheepLayer} y={150} />);
  const sheep = createRefArray<Node>();

  const positions: [number, number][] = [];
  const cols = 7, rows = 5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jx = ((r * 13 + c * 7) % 11) - 5;
      const jy = ((r * 5 + c * 3) % 9) - 4;
      positions.push([-330 + c * 110 + jx * 4, -190 + r * 105 + jy * 4]);
    }
  }
  positions.forEach(([x, y]) =>
    sheepLayer().add(
      <Node ref={sheep} x={x} y={y} scale={0}>
        <Rect width={58} height={42} radius={27} fill={WOOL} />
        <Circle x={27} y={-7} size={26} fill={HEAD} />
        <Circle x={-20} y={16} width={8} height={14} fill={HEAD} />
        <Circle x={16} y={16} width={8} height={14} fill={HEAD} />
      </Node>,
    ),
  );

  const popIn = (a: number, b: number, dur: number) =>
    all(...range(b - a).map((k) =>
      chain(waitFor((k / Math.max(1, b - a)) * dur), sheep[a + k].scale(1, 0.35, easeOutBack)),
    ));

  // ── Story arc ──
  yield* all(title().opacity(1, 0.7, easeOutCubic), field().scale(1, 0.8, easeOutBack));
  yield* grassLayer().opacity(1, 0.4);

  // Phase 1 — a few sheep, the commons works
  yield* popIn(0, 4, 0.8);
  yield* waitFor(0.6);

  // Phase 2 — more arrive (self-interest), grass starts to dull
  yield* all(popIn(4, 12, 1.0), field().fill(DULL, 1.3));
  yield* waitFor(0.3);

  // Phase 3 — the flood + depletion
  yield* all(
    popIn(12, positions.length, 1.5),
    field().fill(BROWN, 1.7),
    ...grass.map((g) => g.height(7, 1.3, easeOutCubic)),
  );

  // Phase 4 — collapse: barren, the flock thins out
  yield* all(
    field().fill(BARREN, 1.2),
    ...grass.map((g) => g.opacity(0, 0.6)),
    ...sheep.slice(6).map((s, i) => chain(waitFor((i % 7) * 0.04), s.scale(0, 0.5, easeOutCubic))),
  );
  yield* waitFor(1.2);
});
