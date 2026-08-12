import { makeScene2D, Rect, Txt, Layout } from "@motion-canvas/2d";
import {
  all,
  chain,
  createRef,
  delay,
  easeOutCubic,
  easeOutQuint,
  tween,
  waitFor,
  Vector2,
} from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";

/**
 * data-bar primitive — horizontal-or-vertical bar chart with grow + count-up.
 *
 * Inputs:
 *   title:  string
 *   bars:   Array<{ label: string, value: number, color?: AccentName }>
 *   unit:   string (e.g. "%", " years", "$")
 *   source?: string (citation line)
 *   accent: AccentName (default fill if per-bar color missing)
 *
 * Animation:
 *   0.0  Title fades in
 *   0.4  Each bar grows from baseline + label fades + value counts 0 → target
 *        (staggered 0.25s)
 *   end  Source fades in, hold 1.5s
 */
export interface DataBarConfig {
  title: string;
  bars: Array<{ label: string; value: number; color?: string }>;
  unit?: string;
  source?: string;
  accent?: string;
}

export const dataBarScene = (config: DataBarConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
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

    // Bar chart layout — vertical bars centred horizontally
    const maxValue = Math.max(...config.bars.map((b) => b.value));
    const chartHeight = 1100;
    const chartWidth = 880;
    const barWidth = (chartWidth - 60) / config.bars.length - 30;
    const baselineY = 600;

    const barRefs = config.bars.map((_, i) => ({
      bar: createRef<Rect>(),
      label: createRef<Txt>(),
      value: createRef<Txt>(),
    }));

    // Baseline rule
    const baselineRef = createRef<Rect>();
    view.add(
      <Rect
        ref={baselineRef}
        x={0}
        y={baselineY}
        width={chartWidth}
        height={2}
        fill={COLORS.rule}
        opacity={0}
      />,
    );

    config.bars.forEach((b, i) => {
      const barColor = b.color ? accentColor(b.color) : accent;
      const targetHeight = (b.value / maxValue) * chartHeight;
      const xPos = -chartWidth / 2 + 30 + i * (barWidth + 30) + barWidth / 2;
      view.add(
        <>
          <Rect
            ref={barRefs[i].bar}
            x={xPos}
            y={baselineY}
            width={barWidth}
            height={0}
            fill={barColor}
            radius={[12, 12, 0, 0]}
            offsetY={1} // anchor bottom — height grows upward
            shadowColor="rgba(28, 24, 18, 0.18)"
            shadowBlur={24}
            shadowOffsetY={6}
          />
          <Txt
            ref={barRefs[i].label}
            text={b.label}
            x={xPos}
            y={baselineY + 50}
            fontSize={28}
            fontWeight={500}
            fontFamily="Inter, system-ui, sans-serif"
            fill={COLORS.ink}
            opacity={0}
            textAlign="center"
            width={barWidth + 30}
          />
          <Txt
            ref={barRefs[i].value}
            text="0"
            x={xPos}
            y={baselineY - targetHeight - 50}
            fontSize={42}
            fontWeight={700}
            fontFamily="Inter, system-ui, sans-serif"
            fill={barColor}
            opacity={0}
            textAlign="center"
          />
        </>,
      );
    });

    // Source attribution
    const sourceRef = createRef<Txt>();
    if (config.source) {
      view.add(
        <Txt
          ref={sourceRef}
          text={config.source}
          x={0}
          y={820}
          fontSize={22}
          fontFamily="Inter, system-ui, sans-serif"
          fill={COLORS.inkMuted}
          opacity={0}
          textAlign="center"
          width={900}
        />,
      );
    }

    // Animation
    yield* titleRef().opacity(1, 0.5, easeOutCubic);
    yield* baselineRef().opacity(1, 0.4, easeOutCubic);
    yield* waitFor(0.2);

    // Each bar: grow + label fade + count-up (staggered)
    for (let i = 0; i < config.bars.length; i++) {
      const b = config.bars[i];
      const targetHeight = (b.value / maxValue) * chartHeight;
      const ref = barRefs[i];
      yield* all(
        ref.bar().height(targetHeight, 0.7, easeOutQuint),
        (function* () {
          yield* waitFor(0.3);
          yield* all(
            ref.label().opacity(1, 0.3, easeOutCubic),
            ref.value().opacity(1, 0.3, easeOutCubic),
            tween(0.6, (t) => {
              const v = Math.round(b.value * easeOutCubic(t));
              ref.value().text(`${v}${config.unit ?? ""}`);
            }),
          );
        })(),
      );
      yield* waitFor(0.2);
    }

    if (config.source) {
      yield* sourceRef().opacity(1, 0.4, easeOutCubic);
    }
    yield* waitFor(1.5);
  });
