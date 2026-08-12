import { makeScene2D, Txt, Circle, Rect } from "@motion-canvas/2d";
import { all, createRef, easeOutCubic, waitFor } from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * list-bullets — numbered list of points.
 *
 * Inputs:
 *   title:     string
 *   accent:    AccentName
 *   numbered?: boolean   (default true; false = bullet dots)
 *   items:     Array<{ heading: string, body?: string }>
 *
 * Animation: title fades, then items stagger in (number → heading → body).
 */
export interface ListBulletsConfig {
  title: string;
  accent?: string;
  numbered?: boolean;
  items: Array<{ heading: string; body?: string }>;
}

export const listBulletsScene = (config: ListBulletsConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    const numbered = config.numbered ?? true;
    view.fill(COLORS.bg);

    // Title
    const titleRef = createRef<Txt>();
    view.add(<Txt ref={titleRef} text={config.title} x={0} y={-720}
                  fontSize={50} fontWeight={700} lineHeight={62}
                  fontFamily="Inter, system-ui, sans-serif"
                  fill={COLORS.ink} opacity={0} textAlign="center"
                  textWrap={true} width={920} />);

    // Items
    const n = config.items.length;
    const blockTop = -460;
    const rowH = Math.min(280, 1100 / n);
    interface ItemRef {
      bullet: ReturnType<typeof createRef<Circle | Txt>>;
      heading: ReturnType<typeof createRef<Txt>>;
      body: ReturnType<typeof createRef<Txt>> | null;
    }
    const refs: ItemRef[] = [];

    // Layout: bullet at left margin, heading + body in column to right.
    // Use textAlign="start" so x is the LEFT edge, not centre.
    const BULLET_X = -440;
    const TEXT_X   = -340;   // left edge of heading/body block
    const TEXT_W   = 770;    // width of heading/body block

    config.items.forEach((it, i) => {
      const y = blockTop + i * rowH + rowH / 2;
      const bulletRef = createRef<Txt>();
      const headRef = createRef<Txt>();
      const bodyRef = it.body ? createRef<Txt>() : null;

      view.add(
        <Txt ref={bulletRef}
             text={numbered ? `${i + 1}` : "•"}
             x={BULLET_X}
             y={y - (it.body ? 30 : 0)}
             fontSize={numbered ? 64 : 80}
             fontWeight={800}
             fontFamily="Inter, system-ui, sans-serif"
             fill={accent}
             opacity={0}
             textAlign="center" />,
      );

      view.add(
        <Txt ref={headRef}
             text={it.heading}
             x={TEXT_X}
             y={y - (it.body ? 40 : 0)}
             offsetX={-1}
             fontSize={42}
             fontWeight={700}
             fontFamily="Inter, system-ui, sans-serif"
             fill={COLORS.ink}
             opacity={0}
             textWrap={true}
             width={TEXT_W} />,
      );

      if (it.body && bodyRef) {
        view.add(
          <Txt ref={bodyRef}
               text={it.body}
               x={TEXT_X}
               y={y + 50}
               offsetX={-1}
               fontSize={28}
               lineHeight={38}
               fontFamily="Inter, system-ui, sans-serif"
               fill={COLORS.inkDim}
               opacity={0}
               textWrap={true}
               width={TEXT_W} />,
        );
      }

      refs.push({ bullet: bulletRef as any, heading: headRef, body: bodyRef });
    });

    // Animate
    yield* titleRef().opacity(1, TIMING.ENTRANCE_FIRST, easeOutCubic);
    yield* waitFor(TIMING.HOLD_SIMPLE);

    for (let i = 0; i < refs.length; i++) {
      const r = refs[i];
      yield* all(
        (r.bullet() as any).opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic),
        (function* () {
          yield* waitFor(TIMING.LABEL_DELAY);
          yield* r.heading().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })(),
        r.body ? (function* () {
          yield* waitFor(TIMING.LABEL_DELAY * 2);
          yield* r.body!().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
        })() : (function* () {})(),
      );
      yield* waitFor(TIMING.STAGGER_INTERVAL);
    }

    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
