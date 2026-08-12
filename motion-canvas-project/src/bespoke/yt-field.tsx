// YouTube (1920x1080) bespoke scene — the field motif, DURATION-AWARE + NO-FREEZE.
// Runs the main arc (green → overgrazed → dust), then keeps the flock gently
// milling as AMBIENT motion until the full narration span (durationS) is filled.
// It never holds a frozen frame.
import { makeScene2D, Rect, Circle, Txt, Node, Layout } from "@motion-canvas/2d";
import {
  all, chain, createRef, createRefArray, easeInOutSine, easeOutBack, easeOutCubic, waitFor, range,
} from "@motion-canvas/core";
import { COLORS } from "../shared/colors";

const GREEN = "#5b8a3c", DULL = "#8f8a3a", BROWN = "#8a6a45", BARREN = "#ab8d65", WOOL = "#f6f1e7", HEAD = "#3a342b";

export interface YtFieldConfig {
  durationS?: number; // injected by stage 5 = narration span; the scene fills it
}

export function ytFieldScene(config: YtFieldConfig = {}) {
  return makeScene2D(function* (view) {
    view.fill(COLORS.bg);
    const total = Math.max(9, config.durationS ?? 14);

    const title = createRef<Txt>();
    view.add(<Txt ref={title} text={"The Tragedy of the Commons"} x={0} y={-430} fill={COLORS.ink}
      fontFamily="Inter, system-ui, sans-serif" fontWeight={800} fontSize={66} opacity={0} textAlign="center" />);

    // Wide field (16:9)
    const field = createRef<Rect>();
    view.add(<Rect ref={field} y={80} width={1200} height={620} radius={44} fill={GREEN} scale={0}
      shadowColor="rgba(28,24,18,0.20)" shadowBlur={48} shadowOffsetY={18} />);

    // Sheep grid spread across the wide field
    const sheepLayer = createRef<Layout>();
    view.add(<Layout ref={sheepLayer} y={80} />);
    const sheep = createRefArray<Node>();
    const positions: [number, number][] = [];
    const cols = 9, rows = 4;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const jx = ((r * 13 + c * 7) % 11) - 5, jy = ((r * 5 + c * 3) % 9) - 4;
      positions.push([-470 + c * 118 + jx * 4, -180 + r * 120 + jy * 4]);
    }
    positions.forEach(([x, y]) => sheepLayer().add(
      <Node ref={sheep} x={x} y={y} scale={0}>
        <Rect width={56} height={40} radius={26} fill={WOOL} />
        <Circle x={26} y={-7} size={24} fill={HEAD} />
      </Node>,
    ));

    const popIn = (a: number, b: number, dur: number) =>
      all(...range(b - a).map((k) =>
        chain(waitFor((k / Math.max(1, b - a)) * dur), sheep[a + k].scale(1, 0.35, easeOutBack))));

    // ── MAIN ARC (~6.2s) ──
    yield* all(title().opacity(1, 0.7, easeOutCubic), field().scale(1, 0.8, easeOutBack)); // 0.8
    yield* popIn(0, 6, 0.9);                                  // 0.9  calm
    yield* waitFor(0.5);                                      // 0.5
    yield* all(popIn(6, 18, 1.1), field().fill(DULL, 1.3));   // 1.3  more arrive
    yield* all(popIn(18, positions.length, 1.4), field().fill(BROWN, 1.6)); // 1.6 flood
    yield* field().fill(BARREN, 1.1);                         // 1.1  dust
    const ARC = 6.2;

    // ── AMBIENT FILL — never freeze: the flock keeps milling until `total` ──
    let elapsed = ARC;
    const cycle = 1.4;
    while (elapsed < total - 0.05) {
      const d = Math.min(cycle, total - elapsed);
      yield* all(...sheep.map((s, si) => {
        const y0 = s.position.y();
        const dir = si % 2 === 0 ? -5 : 5;
        return s.position.y(y0 + dir, d / 2, easeInOutSine).to(y0, d / 2, easeInOutSine);
      }));
      elapsed += d;
    }
  });
}
