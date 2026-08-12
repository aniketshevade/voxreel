import { makeScene2D, Txt, Rect, Line } from "@motion-canvas/2d";
import { all, createRef, easeOutCubic, waitFor } from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * principle-card — single bold principle on cream card.
 *
 * Inputs:
 *   eyebrow?: string     (small label above)
 *   principle: string    (the headline statement)
 *   subtext?:  string    (optional clarification line)
 *   accent:    AccentName
 */
export interface PrincipleCardConfig {
  eyebrow?: string;
  principle: string;
  subtext?: string;
  accent?: string;
}

export const principleCardScene = (config: PrincipleCardConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    view.fill(COLORS.bg);

    // Accent rule (top-centred)
    const ruleRef = createRef<Rect>();
    view.add(
      <Rect ref={ruleRef} x={0} y={-460} width={120} height={6} fill={accent}
            radius={3} opacity={0} />,
    );

    // Eyebrow
    const eyebrowRef = createRef<Txt>();
    if (config.eyebrow) {
      view.add(
        <Txt ref={eyebrowRef} text={config.eyebrow.toUpperCase()} x={0} y={-380}
             fontSize={26} fontWeight={500} letterSpacing={6}
             fontFamily="ui-monospace, Menlo, monospace"
             fill={accent} opacity={0} textAlign="center" />,
      );
    }

    // Principle headline
    const headlineRef = createRef<Txt>();
    view.add(
      <Txt ref={headlineRef} text={config.principle} x={0} y={-50}
           fontSize={84} lineHeight={102} fontWeight={800}
           fontFamily="Inter, system-ui, sans-serif"
           fill={COLORS.ink} opacity={0} textAlign="center"
           textWrap={true} width={920} letterSpacing={-0.02 * 84} />,
    );

    // Subtext
    const subtextRef = createRef<Txt>();
    if (config.subtext) {
      view.add(
        <Txt ref={subtextRef} text={config.subtext} x={0} y={420}
             fontSize={36} lineHeight={48} fontStyle="italic"
             fontFamily="Iowan Old Style, Charter, Georgia, serif"
             fill={COLORS.inkDim} opacity={0} textAlign="center"
             textWrap={true} width={840} />,
      );
    }

    // Animation
    yield* ruleRef().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
    if (config.eyebrow) {
      yield* eyebrowRef().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
    }
    yield* waitFor(TIMING.HOLD_SIMPLE);
    yield* headlineRef().opacity(1, TIMING.ENTRANCE_FIRST + 0.2, easeOutCubic);
    if (config.subtext) {
      yield* waitFor(TIMING.HOLD_SIMPLE);
      yield* subtextRef().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
    }
    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
