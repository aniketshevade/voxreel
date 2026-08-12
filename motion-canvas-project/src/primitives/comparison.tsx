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
 * comparison primitive — N parallel branches showing input → outcome.
 *
 * Inputs:
 *   title:    string
 *   accent:   AccentName (default amber)
 *   branches: Array<{
 *     input:   string,         // e.g. "Pay on volume"
 *     arrow?:  string,         // e.g. "→" (default)
 *     output:  string,         // e.g. "they sell anything"
 *     color?:  AccentName      // per-branch tint, defaults to title accent
 *   }>
 *
 * Animation:
 *   1. Title fades in
 *   2. For each branch (staggered):
 *      a. input box appears (fade + slide-up)
 *      b. arrow draws toward output
 *      c. output text fades in
 *   3. Hold complex
 */
export interface ComparisonConfig {
  title: string;
  accent?: string;
  branches: Array<{
    input: string;
    arrow?: string;
    output: string;
    color?: string;
  }>;
}

export const comparisonScene = (config: ComparisonConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    view.fill(COLORS.bg);

    // Title (top)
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

    // Layout: vertical stack of branches
    const branches = config.branches;
    const totalH = 1100;                // vertical span for all branches
    const rowH = totalH / Math.max(1, branches.length);
    const startY = -totalH / 2 + rowH / 2 + 60;

    interface BranchRef {
      inputBox: ReturnType<typeof createRef<Rect>>;
      inputTxt: ReturnType<typeof createRef<Txt>>;
      arrow: ReturnType<typeof createRef<Line>>;
      outputTxt: ReturnType<typeof createRef<Txt>>;
    }
    const refs: BranchRef[] = [];

    branches.forEach((b, i) => {
      const y = startY + i * rowH;
      const branchColor = b.color ? accentColor(b.color) : accent;
      const inputX = -260;
      const outputX = 260;
      const ib = createRef<Rect>();
      const it = createRef<Txt>();
      const ar = createRef<Line>();
      const ot = createRef<Txt>();
      view.add(
        <>
          {/* Input box (left) */}
          <Rect
            ref={ib}
            x={inputX}
            y={y}
            width={420}
            height={120}
            fill="#fffbf2"
            stroke={branchColor}
            lineWidth={3}
            radius={14}
            shadowColor="rgba(28, 24, 18, 0.12)"
            shadowBlur={18}
            shadowOffsetY={4}
            opacity={0}
          />
          <Txt
            ref={it}
            text={b.input}
            x={inputX}
            y={y}
            fontSize={32}
            fontWeight={600}
            fontFamily="Inter, system-ui, sans-serif"
            fill={COLORS.ink}
            opacity={0}
            textAlign="center"
            width={400}
          />
          {/* Arrow (middle) */}
          <Line
            ref={ar}
            points={[[inputX + 220, y], [outputX - 240, y]]}
            stroke={branchColor}
            lineWidth={3}
            endArrow
            arrowSize={14}
            end={0}
          />
          {/* Output text (right) */}
          <Txt
            ref={ot}
            text={b.output}
            x={outputX}
            y={y}
            fontSize={32}
            fontStyle="italic"
            fontFamily="Iowan Old Style, Charter, Georgia, serif"
            fill={branchColor}
            opacity={0}
            textAlign="center"
            textWrap={true}
            width={460}
          />
        </>,
      );
      refs.push({ inputBox: ib, inputTxt: it, arrow: ar, outputTxt: ot });
    });

    // Animate
    yield* titleRef().opacity(1, TIMING.ENTRANCE_FIRST, easeOutCubic);
    yield* waitFor(TIMING.HOLD_SIMPLE);

    for (let i = 0; i < refs.length; i++) {
      const r = refs[i];
      const dur = i === 0 ? TIMING.ENTRANCE_FIRST : TIMING.ENTRANCE_DURATION;
      yield* all(
        r.inputBox().opacity(1, dur, easeOutCubic),
        (function* () {
          yield* waitFor(TIMING.LABEL_DELAY);
          yield* r.inputTxt().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })(),
      );
      yield* r.arrow().end(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
      yield* r.outputTxt().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
      yield* waitFor(TIMING.STAGGER_INTERVAL);
    }

    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
