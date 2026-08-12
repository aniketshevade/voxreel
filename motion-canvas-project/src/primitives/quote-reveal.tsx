import { makeScene2D, Txt, Rect, Line } from "@motion-canvas/2d";
import {
  all,
  chain,
  createRef,
  delay,
  easeOutCubic,
  tween,
  waitFor,
} from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";

/**
 * quote-reveal primitive — typewriter quote with attribution underline.
 *
 * Inputs:
 *   quote:        string (the full quote, no surrounding "")
 *   attribution:  string (e.g. "Bastiat, 1850")
 *   accent:       AccentName (default "amber")
 *
 * Animation:
 *   0.0   Big quotation mark fades in (accent color)
 *   0.3   Quote text types in word-by-word
 *   end   Underline draws under attribution → attribution fades in
 *         Hold 1.5s
 */
export interface QuoteRevealConfig {
  quote: string;
  attribution: string;
  accent?: string;
}

export const quoteRevealScene = (config: QuoteRevealConfig) =>
  makeScene2D(function* (view) {
    const accent = accentColor(config.accent);
    view.fill(COLORS.bg);

    // Giant opening quote mark (decorative)
    const quoteMarkRef = createRef<Txt>();
    view.add(
      <Txt
        ref={quoteMarkRef}
        text="“"
        x={-360}
        y={-380}
        fontSize={420}
        fontWeight={700}
        fontFamily="Iowan Old Style, Charter, Georgia, serif"
        fill={accent}
        opacity={0}
      />,
    );

    // Quote body (will type word by word)
    const quoteRef = createRef<Txt>();
    view.add(
      <Txt
        ref={quoteRef}
        text=""
        x={0}
        y={-50}
        fontSize={64}
        lineHeight={88}
        fontStyle="italic"
        fontFamily="Iowan Old Style, Charter, Georgia, serif"
        fill={COLORS.ink}
        textAlign="center"
        textWrap={true}
        width={920}
      />,
    );

    // Attribution underline
    const underlineRef = createRef<Line>();
    view.add(
      <Line
        ref={underlineRef}
        points={[
          [-200, 480],
          [200, 480],
        ]}
        stroke={accent}
        lineWidth={3}
        end={0}
      />,
    );

    // Attribution text
    const attrRef = createRef<Txt>();
    view.add(
      <Txt
        ref={attrRef}
        text={config.attribution.toUpperCase()}
        x={0}
        y={540}
        fontSize={26}
        fontWeight={500}
        letterSpacing={6}
        fontFamily="ui-monospace, Menlo, monospace"
        fill={COLORS.inkDim}
        opacity={0}
        textAlign="center"
      />,
    );

    // Animation: quote-mark fades, then typewriter, then underline + attribution
    yield* quoteMarkRef().opacity(0.85, 0.5, easeOutCubic);
    yield* waitFor(0.2);

    // Typewriter — split on words, reveal one at a time
    const words = config.quote.split(/\s+/);
    const totalDur = Math.min(4.0, Math.max(1.5, words.length * 0.12));
    const perWord = totalDur / words.length;

    for (let i = 0; i < words.length; i++) {
      quoteRef().text(words.slice(0, i + 1).join(" "));
      yield* waitFor(perWord);
    }

    yield* waitFor(0.3);
    yield* all(
      underlineRef().end(1, 0.5, easeOutCubic),
      (function* () {
        yield* waitFor(0.2);
        yield* attrRef().opacity(1, 0.4, easeOutCubic);
      })(),
    );
    yield* waitFor(1.5);
  });
