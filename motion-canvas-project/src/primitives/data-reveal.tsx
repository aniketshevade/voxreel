import { makeScene2D, Txt, Rect } from "@motion-canvas/2d";
import { all, createRef, easeOutCubic, easeOutQuint, tween, waitFor } from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";
import { TIMING } from "../shared/motion";

/**
 * data-reveal — single big statistic with context.
 *
 * Inputs:
 *   eyebrow?: string                ("the data shows")
 *   value:    number                (target stat)
 *   prefix?:  string                ("$", "")
 *   suffix?:  string                ("%", " years", "x")
 *   label:    string                (what it means: "of customers churn")
 *   context?: string                (optional caveat / source)
 *   accent:   AccentName
 */
export interface DataRevealConfig {
  eyebrow?: string;
  value: number;
  prefix?: string;
  suffix?: string;
  label: string;
  context?: string;
  accent?: string;
}

export const dataRevealScene = (config: DataRevealConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    view.fill(COLORS.bg);

    // Accent rule
    const ruleRef = createRef<Rect>();
    view.add(<Rect ref={ruleRef} x={0} y={-540} width={120} height={6}
                   fill={accent} radius={3} opacity={0} />);

    // Eyebrow
    const eyebrowRef = createRef<Txt>();
    if (config.eyebrow) {
      view.add(<Txt ref={eyebrowRef} text={config.eyebrow.toUpperCase()}
                    x={0} y={-460} fontSize={26} fontWeight={500} letterSpacing={6}
                    fontFamily="ui-monospace, Menlo, monospace"
                    fill={accent} opacity={0} textAlign="center" />);
    }

    // Big number (counts up)
    const valueRef = createRef<Txt>();
    view.add(<Txt ref={valueRef} text="0" x={0} y={-60}
                  fontSize={280} fontWeight={900}
                  fontFamily="Inter, system-ui, sans-serif"
                  fill={accent} opacity={0} textAlign="center"
                  letterSpacing={-0.04 * 280} />);

    // Label
    const labelRef = createRef<Txt>();
    view.add(<Txt ref={labelRef} text={config.label} x={0} y={220}
                  fontSize={56} fontWeight={600}
                  fontFamily="Inter, system-ui, sans-serif"
                  fill={COLORS.ink} opacity={0} textAlign="center"
                  textWrap={true} width={880} />);

    // Context line
    const contextRef = createRef<Txt>();
    if (config.context) {
      view.add(<Txt ref={contextRef} text={config.context} x={0} y={500}
                    fontSize={26} fontStyle="italic"
                    fontFamily="Iowan Old Style, Charter, Georgia, serif"
                    fill={COLORS.inkMuted} opacity={0} textAlign="center"
                    textWrap={true} width={780} />);
    }

    // Animation
    yield* ruleRef().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
    if (config.eyebrow) {
      yield* eyebrowRef().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
    }
    yield* waitFor(TIMING.HOLD_SIMPLE);

    yield* valueRef().opacity(1, TIMING.ENTRANCE_DURATION, easeOutCubic);
    yield* tween(1.4, (t) => {
      const v = Math.round(config.value * easeOutQuint(t));
      valueRef().text(`${config.prefix ?? ""}${v}${config.suffix ?? ""}`);
    });

    yield* waitFor(TIMING.HOLD_SIMPLE);
    yield* labelRef().opacity(1, TIMING.LABEL_FADE, easeOutCubic);

    if (config.context) {
      yield* waitFor(TIMING.HOLD_SIMPLE);
      yield* contextRef().opacity(1, TIMING.LABEL_FADE, easeOutCubic);
    }

    yield* waitFor(TIMING.HOLD_COMPLEX);
  });
