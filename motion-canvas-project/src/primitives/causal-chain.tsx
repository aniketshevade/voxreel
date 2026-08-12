import { makeScene2D, Rect, Txt, Line } from "@motion-canvas/2d";
import {
  all,
  createRef,
  easeOutCubic,
  waitFor,
} from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * causal-chain primitive — sequential X → Y → Z chain.
 *
 * Inputs:
 *   title:     string
 *   accent:    AccentName
 *   direction: "horizontal" | "vertical" (default vertical)
 *   steps:     Array<{ label: string }>
 *
 * Animation:
 *   1. Title fades
 *   2. First step appears
 *   3. For each subsequent step: arrow draws → step appears (staggered)
 */
export interface CausalChainConfig {
  title: string;
  accent?: string;
  direction?: "horizontal" | "vertical";
  steps: Array<{ label: string }>;
}

export const causalChainScene = (config: CausalChainConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    const dir = config.direction ?? "vertical";
    view.fill(COLORS.bg);

    // Title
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

    const n = config.steps.length;
    // Vertical span shrunk to 940 (was 1100) so last step stays above the
    // caption strip's safe zone (~bottom 350px of the 1920 frame).
    const span = dir === "vertical" ? 940 : 880;
    const stride = span / Math.max(1, n - 1);
    const startCoord = -span / 2 + (dir === "vertical" ? -40 : 0);

    interface StepRef {
      box: ReturnType<typeof createRef<Rect>>;
      txt: ReturnType<typeof createRef<Txt>>;
    }
    const stepRefs: StepRef[] = [];
    const arrowRefs: ReturnType<typeof createRef<Line>>[] = [];

    config.steps.forEach((s, i) => {
      const x = dir === "horizontal" ? startCoord + i * stride : 0;
      const y = dir === "vertical" ? startCoord + i * stride : -50;
      const boxW = dir === "horizontal" ? 240 : 540;
      const boxH = 120;
      const box = createRef<Rect>();
      const txt = createRef<Txt>();
      view.add(
        <>
          <Rect
            ref={box}
            x={x}
            y={y}
            width={boxW}
            height={boxH}
            fill="#fffbf2"
            stroke={accent}
            lineWidth={3}
            radius={14}
            shadowColor="rgba(28, 24, 18, 0.12)"
            shadowBlur={18}
            shadowOffsetY={4}
            opacity={0}
          />
          <Txt
            ref={txt}
            text={s.label}
            x={x}
            y={y}
            fontSize={30}
            fontWeight={600}
            fontFamily="Inter, system-ui, sans-serif"
            fill={COLORS.ink}
            opacity={0}
            textAlign="center"
            textWrap={true}
            width={boxW - 40}
          />
        </>,
      );
      stepRefs.push({ box, txt });

      // Arrow from previous step to this one
      if (i > 0) {
        const arr = createRef<Line>();
        const prevX = dir === "horizontal" ? startCoord + (i - 1) * stride : 0;
        const prevY = dir === "vertical" ? startCoord + (i - 1) * stride : -50;
        const fromX = dir === "horizontal" ? prevX + boxW / 2 : prevX;
        const fromY = dir === "vertical" ? prevY + boxH / 2 : prevY;
        const toX = dir === "horizontal" ? x - boxW / 2 : x;
        const toY = dir === "vertical" ? y - boxH / 2 : y;
        view.add(
          <Line
            ref={arr}
            points={[[fromX, fromY], [toX, toY]]}
            stroke={accent}
            lineWidth={3}
            endArrow
            arrowSize={14}
            end={0}
          />,
        );
        arrowRefs.push(arr);
      }
    });

    // Animate
    yield* titleRef().opacity(1, TIMING.ENTRANCE_FIRST, easeOutCubic);
    yield* waitFor(TIMING.HOLD_SIMPLE);

    // First step
    yield* all(
      stepRefs[0].box().opacity(1, TIMING.ENTRANCE_FIRST, easeOutCubic),
      (function* () {
        yield* waitFor(TIMING.LABEL_DELAY);
        yield* stepRefs[0].txt().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
      })(),
    );

    // Subsequent: arrow → step
    for (let i = 1; i < stepRefs.length; i++) {
      yield* waitFor(TIMING.STAGGER_INTERVAL);
      yield* arrowRefs[i - 1]().end(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
      yield* all(
        stepRefs[i].box().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic),
        (function* () {
          yield* waitFor(TIMING.LABEL_DELAY);
          yield* stepRefs[i].txt().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })(),
      );
    }

    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
