import { makeScene2D, Line, Txt, Circle } from "@motion-canvas/2d";
import { all, createRef, easeInOutCubic, easeOutCubic, waitFor } from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * line-graph — animated axes + plotted line(s), the 3Blue1Brown graph look.
 *
 * For econ / data / trend beats: growth over time, supply-vs-demand, before-vs-after.
 *
 * Inputs:
 *   title:   string
 *   xLabel?, yLabel?: string
 *   yMax?:   number            // axis max (auto-derived from data if omitted)
 *   accent?: AccentName        // default line color
 *   lines:   Array<{ label, color?, points: number[] }>   // points = y-values, evenly spaced on x
 *   highlight?: { line, point, label? }                    // optional marker (e.g. a crossover)
 *
 * Animation: title → draw axes → draw each line (staggered) + label → highlight dot.
 * Caption-safe: all content sits in y ∈ [-780, +430]; bottom is reserved for captions.
 */
export interface LineGraphConfig {
  title: string;
  xLabel?: string;
  yLabel?: string;
  yMax?: number;
  accent?: string;
  lines: Array<{ label: string; color?: string; points: number[] }>;
  highlight?: { line: number; point: number; label?: string };
}

export const lineGraphScene = (config: LineGraphConfig) =>
  makeScene2D(function* (view) {
    view.fill(COLORS.bg);
    const accent = accentColor(config.accent);

    // Plot frame (caption-safe: nothing below ~y +430)
    const originX = -400;
    const originY = 380;
    const plotW = 800;
    const plotH = 800;

    const allVals = config.lines.flatMap((l) => l.points);
    const yMax = config.yMax ?? (Math.max(...allVals) * 1.15 || 1);
    const X = (i: number, n: number) => originX + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
    const Y = (v: number) => originY - (v / yMax) * plotH;

    // Title
    const titleRef = createRef<Txt>();
    view.add(
      <Txt ref={titleRef} text={config.title} x={0} y={-780}
        fontSize={46} lineHeight={56} fontWeight={700}
        fontFamily="Inter, system-ui, sans-serif" fill={COLORS.ink}
        opacity={0} textAlign="center" textWrap width={920} />,
    );

    // Axes
    const xAxis = createRef<Line>();
    const yAxis = createRef<Line>();
    view.add(
      <>
        <Line ref={yAxis} points={[[originX, originY], [originX, originY - plotH]]}
          stroke={COLORS.ink} lineWidth={4} endArrow arrowSize={14} end={0} />
        <Line ref={xAxis} points={[[originX, originY], [originX + plotW, originY]]}
          stroke={COLORS.ink} lineWidth={4} endArrow arrowSize={14} end={0} />
      </>,
    );

    // Axis labels
    const xLabelRef = createRef<Txt>();
    const yLabelRef = createRef<Txt>();
    if (config.xLabel)
      view.add(<Txt ref={xLabelRef} text={config.xLabel} x={originX + plotW / 2} y={originY + 52}
        fontSize={30} fontFamily="Inter, system-ui, sans-serif" fill={COLORS.inkDim}
        opacity={0} textAlign="center" />);
    if (config.yLabel)
      view.add(<Txt ref={yLabelRef} text={config.yLabel} x={originX - 64} y={originY - plotH / 2}
        rotation={-90} fontSize={30} fontFamily="Inter, system-ui, sans-serif"
        fill={COLORS.inkDim} opacity={0} textAlign="center" />);

    // Data lines + end labels
    const lineRefs = config.lines.map(() => createRef<Line>());
    const labelRefs = config.lines.map(() => createRef<Txt>());
    config.lines.forEach((l, li) => {
      const color = l.color ? accentColor(l.color) : accent;
      const pts = l.points.map((v, i) => [X(i, l.points.length), Y(v)] as [number, number]);
      view.add(<Line ref={lineRefs[li]} points={pts} stroke={color} lineWidth={7}
        lineCap="round" lineJoin="round" end={0} />);
      // Direct line labels. A flat line (constant baseline) gets its label toward
      // the LEFT so it never collides with the right-side end cluster / highlight;
      // rising/varying lines label at their end, above-right.
      const flat = (Math.max(...l.points) - Math.min(...l.points)) < 0.08 * yMax;
      const anchor = flat ? pts[Math.max(1, Math.floor(pts.length * 0.22))] : pts[pts.length - 1];
      view.add(<Txt ref={labelRefs[li]} text={l.label}
        x={flat ? anchor[0] : anchor[0] - 24} y={anchor[1] - 42}
        offsetX={flat ? 0 : 1} fontSize={32} fontWeight={700}
        fontFamily="Inter, system-ui, sans-serif" fill={color} opacity={0}
        textAlign={flat ? "center" : "right"} />);
    });

    // Optional highlight marker (e.g., a crossover point)
    const dotRef = createRef<Circle>();
    const dotLabelRef = createRef<Txt>();
    if (config.highlight) {
      const { line, point } = config.highlight;
      const l = config.lines[line];
      const px = X(point, l.points.length);
      const py = Y(l.points[point]);
      view.add(<Circle ref={dotRef} x={px} y={py} size={26} fill={COLORS.coral} opacity={0} />);
      if (config.highlight.label)
        view.add(<Txt ref={dotLabelRef} text={config.highlight.label} x={px} y={py - 60}
          fontSize={28} fontWeight={700} fontFamily="Inter, system-ui, sans-serif"
          fill={COLORS.coral} opacity={0} textAlign="center" />);
    }

    // ── Animate ──
    yield* titleRef().opacity(1, 0.5, easeOutCubic);
    yield* all(
      yAxis().end(1, TIMING.AXIS_DRAW_DURATION, easeOutCubic),
      xAxis().end(1, TIMING.AXIS_DRAW_DURATION, easeOutCubic),
    );
    if (config.xLabel) yield* xLabelRef().opacity(1, 0.3, easeOutCubic);
    if (config.yLabel) yield* yLabelRef().opacity(0.9, 0.3, easeOutCubic);

    for (let li = 0; li < config.lines.length; li++) {
      yield* all(
        lineRefs[li]().end(1, 1.1, easeInOutCubic),
        (function* () {
          yield* waitFor(0.6);
          yield* labelRefs[li]().opacity(1, 0.3, easeOutCubic);
        })(),
      );
      yield* waitFor(0.2);
    }

    if (config.highlight) {
      yield* dotRef().opacity(1, 0.3, easeOutCubic);
      if (config.highlight.label) yield* dotLabelRef().opacity(1, 0.3, easeOutCubic);
    }
    yield* waitFor(1.2);
  });
