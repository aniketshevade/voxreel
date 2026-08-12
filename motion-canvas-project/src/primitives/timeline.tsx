import { makeScene2D, Txt, Circle, Line, Rect } from "@motion-canvas/2d";
import { all, createRef, easeOutCubic, waitFor } from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * timeline — vertical sequence of dated events.
 *
 * Inputs:
 *   title:  string
 *   accent: AccentName
 *   events: Array<{ date: string, label: string, body?: string }>
 *
 * Layout: vertical spine on left, dot per event, date + label to right.
 * Animation: spine draws → each dot+date+label staggers in.
 */
export interface TimelineConfig {
  title: string;
  accent?: string;
  events: Array<{ date: string; label: string; body?: string }>;
}

export const timelineScene = (config: TimelineConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    view.fill(COLORS.bg);

    // Title
    const titleRef = createRef<Txt>();
    view.add(<Txt ref={titleRef} text={config.title} x={0} y={-760}
                  fontSize={46} fontWeight={700} lineHeight={56}
                  fontFamily="Inter, system-ui, sans-serif"
                  fill={COLORS.ink} opacity={0} textAlign="center"
                  textWrap={true} width={920} />);

    // Spine — reserve bottom 350px of frame for caption strip
    const spineX = -360;
    const spineTop = -480;
    const spineBottom = 480;
    const spineRef = createRef<Line>();
    view.add(
      <Line ref={spineRef}
            points={[[spineX, spineTop], [spineX, spineBottom]]}
            stroke={accent} lineWidth={3} end={0} />,
    );

    // Events along spine
    const n = config.events.length;
    const stride = (spineBottom - spineTop) / Math.max(1, n - 1 || 1);
    interface EventRef {
      dot: ReturnType<typeof createRef<Circle>>;
      date: ReturnType<typeof createRef<Txt>>;
      label: ReturnType<typeof createRef<Txt>>;
      body: ReturnType<typeof createRef<Txt>> | null;
    }
    const refs: EventRef[] = [];

    config.events.forEach((e, i) => {
      const y = spineTop + (n === 1 ? (spineBottom - spineTop) / 2 : i * stride);
      const dot = createRef<Circle>();
      const date = createRef<Txt>();
      const label = createRef<Txt>();
      const body = e.body ? createRef<Txt>() : null;

      view.add(
        <>
          <Circle ref={dot} x={spineX} y={y} width={28} height={28}
                  fill={COLORS.bg} stroke={accent} lineWidth={4}
                  opacity={0} />
          <Txt ref={date} text={e.date} x={spineX + 50} y={y - (e.body ? 28 : 0)}
               offsetX={-1}
               fontSize={28} fontWeight={500} letterSpacing={4}
               fontFamily="ui-monospace, Menlo, monospace"
               fill={accent} opacity={0} />
          <Txt ref={label} text={e.label} x={spineX + 50} y={y + (e.body ? 16 : 36)}
               offsetX={-1}
               fontSize={36} fontWeight={700}
               fontFamily="Inter, system-ui, sans-serif"
               fill={COLORS.ink} opacity={0}
               textWrap={true} width={720} />
          {e.body && (
            <Txt ref={body!} text={e.body} x={spineX + 50} y={y + 70}
                 offsetX={-1}
                 fontSize={24} lineHeight={32}
                 fontFamily="Inter, system-ui, sans-serif"
                 fill={COLORS.inkDim} opacity={0}
                 textWrap={true} width={720} />
          )}
        </>,
      );
      refs.push({ dot, date, label, body });
    });

    // Animate
    yield* titleRef().opacity(1, TIMING.ENTRANCE_FIRST, easeOutCubic);
    yield* waitFor(TIMING.HOLD_SIMPLE);
    yield* spineRef().end(1, TIMING.AXIS_DRAW_DURATION + 0.2, easeOutCubic);
    yield* waitFor(TIMING.HOLD_SIMPLE);

    for (let i = 0; i < refs.length; i++) {
      const r = refs[i];
      yield* all(
        r.dot().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic),
        (function* () {
          yield* waitFor(TIMING.LABEL_DELAY);
          yield* r.date().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })(),
        (function* () {
          yield* waitFor(TIMING.LABEL_DELAY + 0.1);
          yield* r.label().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })(),
        r.body ? (function* () {
          yield* waitFor(TIMING.LABEL_DELAY + 0.3);
          yield* r.body!().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })() : (function* () {})(),
      );
      yield* waitFor(TIMING.STAGGER_INTERVAL);
    }

    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
