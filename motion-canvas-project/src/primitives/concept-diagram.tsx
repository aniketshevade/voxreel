import { makeScene2D, Rect, Txt, Line, Circle } from "@motion-canvas/2d";
import {
  all,
  chain,
  createRef,
  delay,
  easeInOutCubic,
  easeOutCubic,
  waitFor,
} from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * concept-diagram primitive.
 *
 * Inputs (from scene config JSON):
 *   title:  string
 *   nodes:  Array<{ id: string, label: string, x: number, y: number }>
 *   edges:  Array<{ from: string, to: string, label?: string }>
 *   accent: AccentName (default "amber")
 *
 * Animation timeline:
 *   0.0  Title fades in
 *   0.6  Each node fades in + scales (staggered, 0.2s apart)
 *   N    Each edge draws between connected nodes (staggered, 0.3s apart)
 *   M    Edge labels fade in (after their edge draws)
 *   end  Hold for 1.5s
 */
export interface ConceptDiagramConfig {
  title: string;
  nodes: Array<{ id: string; label: string; x: number; y: number }>;
  edges: Array<{ from: string; to: string; label?: string }>;
  accent?: string;
}

export const conceptDiagramScene = (config: ConceptDiagramConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);

    // Cream background (overrides Motion Canvas dark default)
    view.fill(COLORS.bg);

    // Title (top safe area)
    const titleRef = createRef<Txt>();
    view.add(
      <Txt
        ref={titleRef}
        text={config.title}
        x={0}
        y={-760}
        fontSize={46}
        lineHeight={56}
        fontWeight={700}
        fontFamily="Inter, system-ui, sans-serif"
        fill={COLORS.ink}
        opacity={0}
        textAlign="center"
        textWrap={true}
        width={920}
      />,
    );

    // Nodes — circle + label
    const nodeRefs: Record<string, { circle: ReturnType<typeof createRef<Circle>>; label: ReturnType<typeof createRef<Txt>> }> = {};
    for (const n of config.nodes) {
      const cRef = createRef<Circle>();
      const lRef = createRef<Txt>();
      view.add(
        <>
          <Circle
            ref={cRef}
            x={n.x}
            y={n.y}
            width={180}
            height={180}
            fill="#fffbf2"
            stroke={accent}
            lineWidth={4}
            shadowColor="rgba(28, 24, 18, 0.15)"
            shadowBlur={20}
            shadowOffsetY={4}
            opacity={0}
            scale={0.6}
          />
          <Txt
            ref={lRef}
            text={n.label}
            x={n.x}
            y={n.y}
            fontSize={32}
            fontWeight={600}
            fontFamily="Inter, system-ui, sans-serif"
            fill={COLORS.ink}
            opacity={0}
            textAlign="center"
            width={160}
          />
        </>,
      );
      nodeRefs[n.id] = { circle: cRef, label: lRef };
    }

    // Edges — shrink endpoints to stop AT node edge (radius 90 + 8px padding),
    // offset labels perpendicular to line so they don't overlap nodes.
    const NODE_RADIUS = 90;       // half of 180px circle
    const ENDPOINT_PAD = 14;       // gap between line tip and node edge
    const LABEL_OFFSET = 36;       // perpendicular distance from line
    const edgeRefs: { line: ReturnType<typeof createRef<Line>>; label: ReturnType<typeof createRef<Txt>> | null }[] = [];
    for (const e of config.edges) {
      const fromNode = config.nodes.find((n) => n.id === e.from);
      const toNode = config.nodes.find((n) => n.id === e.to);
      if (!fromNode || !toNode) continue;

      // Unit vector from→to
      const dx = toNode.x - fromNode.x;
      const dy = toNode.y - fromNode.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const shrink = NODE_RADIUS + ENDPOINT_PAD;

      const startX = fromNode.x + ux * shrink;
      const startY = fromNode.y + uy * shrink;
      const endX = toNode.x - ux * shrink;
      const endY = toNode.y - uy * shrink;

      const lineRef = createRef<Line>();
      const labelRef = e.label ? createRef<Txt>() : null;
      view.add(
        <Line
          ref={lineRef}
          points={[
            [startX, startY],
            [endX, endY],
          ]}
          stroke={COLORS.inkDim}
          lineWidth={2}
          endArrow
          arrowSize={16}
          end={0}
        />,
      );
      if (labelRef && e.label) {
        // Midpoint, offset perpendicular to line direction
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;
        // Perpendicular vector (rotate 90° ccw)
        const px = -uy;
        const py = ux;
        // Choose the side that keeps label closer to the centre (smaller |label.x|)
        const sign = (midX + px * LABEL_OFFSET) ** 2 + (midY + py * LABEL_OFFSET) ** 2 <
                     (midX - px * LABEL_OFFSET) ** 2 + (midY - py * LABEL_OFFSET) ** 2
                     ? 1 : -1;
        view.add(
          <Txt
            ref={labelRef}
            text={e.label}
            x={midX + px * LABEL_OFFSET * sign}
            y={midY + py * LABEL_OFFSET * sign}
            fontSize={22}
            fontFamily="Inter, system-ui, sans-serif"
            fill={COLORS.inkDim}
            opacity={0}
            textAlign="center"
          />,
        );
      }
      edgeRefs.push({ line: lineRef, label: labelRef });
    }

    // Choreography (per docs/MOTION.md):
    //   1. Title fades in (frame setup)
    //   2. Pause — let viewer orient
    //   3. Nodes stagger in (rule 4)
    //   4. Edges draw + labels follow (rule 3 three-step)
    //   5. Hold proportional to complexity (rule 9)
    yield* titleRef().opacity(1, TIMING.ENTRANCE_FIRST, easeOutCubic);
    yield* waitFor(TIMING.HOLD_SIMPLE);

    // Nodes fade + scale in (staggered)
    for (let i = 0; i < config.nodes.length; i++) {
      const n = config.nodes[i];
      const { circle, label } = nodeRefs[n.id];
      const dur = i === 0 ? TIMING.ENTRANCE_FIRST : TIMING.ENTRANCE_DURATION;
      yield* all(
        circle().opacity(1, dur, easeOutCubic),
        circle().scale(1, dur, easeOutCubic),
        (function* () {
          yield* waitFor(TIMING.LABEL_DELAY);
          yield* label().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })(),
      );
      yield* waitFor(TIMING.STAGGER_INTERVAL);
    }

    yield* waitFor(TIMING.HOLD_SIMPLE);

    // Edges draw + labels follow (three-step reveal)
    for (const edge of edgeRefs) {
      yield* all(
        edge.line().end(1, TIMING.ENTRANCE_DURATION + 0.1, easeInOutCubic),
        (function* () {
          if (edge.label) {
            yield* waitFor(TIMING.LABEL_DELAY + 0.2);
            yield* edge.label().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
          }
        })(),
      );
      yield* waitFor(TIMING.STAGGER_INTERVAL);
    }

    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
