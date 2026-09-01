/**
 * Bespoke scenes for the OpenAI collectives story.
 *
 * The recurring motif is a *population*: dots that gather, get wiped, and
 * re-form larger from the remains. It is seeded in the cold open, returns in
 * the sandbox scene as individual agents, and resolves in the reinforcement
 * loop. Everything else on screen is scaffolding around that population.
 *
 * Every scene fills its whole narration span (`durationS`) with motion — the
 * population keeps drifting after the scripted beats land, so nothing ever
 * freezes mid-sentence.
 */

import { makeScene2D, Txt, Rect, Line, Circle, Node } from "@motion-canvas/2d";
import {
  all,
  chain,
  createRef,
  createRefArray,
  easeInCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  range,
  waitFor,
} from "@motion-canvas/core";
import { COLORS, accentColor } from "../shared/colors";

const MONO = "ui-monospace, Menlo, monospace";
const SERIF = "Iowan Old Style, Charter, Georgia, serif";
const SANS = "Inter, Helvetica Neue, system-ui, sans-serif";

/** Deterministic jitter — same render every time, which matters for re-renders. */
function noise(i: number, salt = 1): number {
  return (Math.sin(i * 12.9898 * salt) * 43758.5453) % 1;
}

/** Small caps label used across these scenes. */
function Kicker(text: string, x: number, y: number, fill: string) {
  return (
    <Txt
      text={text.toUpperCase()}
      x={x}
      y={y}
      fontSize={24}
      letterSpacing={5}
      fontFamily={MONO}
      fill={fill}
      opacity={0}
    />
  );
}

/* ────────────────────────────────────────────────────────────────
   1. Three collectives — the cold open motif
   ──────────────────────────────────────────────────────────────── */

export interface DwCollectivesConfig {
  durationS?: number;
  accent?: string;
}

export function dwCollectivesScene(config: DwCollectivesConfig = {}) {
  return makeScene2D(function* (view) {
    const total = Math.max(10, config.durationS ?? 14);
    const accent = accentColor(config.accent ?? "coral");
    view.fill(COLORS.bg);

    // Three sites along a spine: each collective rises where the last one died.
    const sites = [-380, 0, 380];
    const counts = [10, 16, 24]; // each generation comes back larger
    const groups = [createRef<Node>(), createRef<Node>(), createRef<Node>()];
    const dotRefs = [
      createRefArray<Circle>(),
      createRefArray<Circle>(),
      createRefArray<Circle>(),
    ];
    const labels = [createRef<Txt>(), createRef<Txt>(), createRef<Txt>()];

    // The boundary the third collective eventually crosses.
    const boundary = createRef<Rect>();
    const boundaryLabel = createRef<Txt>();

    view.add(
      <>
        <Rect
          ref={boundary}
          x={380}
          y={-20}
          width={420}
          height={420}
          radius={18}
          stroke={COLORS.inkMuted}
          lineWidth={2}
          lineDash={[10, 8]}
          opacity={0}
        />
        <Txt
          ref={boundaryLabel}
          text="OPENAI"
          x={380}
          y={-250}
          fontSize={22}
          letterSpacing={6}
          fontFamily={MONO}
          fill={COLORS.inkDim}
          opacity={0}
        />
        <Line
          points={[
            [-560, 300],
            [560, 300],
          ]}
          stroke={COLORS.rule}
          lineWidth={2}
        />
      </>,
    );

    sites.forEach((sx, g) => {
      view.add(
        <Node ref={groups[g]} x={sx} y={-20}>
          {range(counts[g]).map((i) => {
            const a = (i / counts[g]) * Math.PI * 2;
            const r = 70 + noise(i, g + 1) * 60;
            return (
              <Circle
                ref={dotRefs[g]}
                x={Math.cos(a) * r}
                y={Math.sin(a) * r}
                size={14}
                fill={g === 2 ? accent : COLORS.blueGrey}
                opacity={0}
                scale={0}
              />
            );
          })}
        </Node>,
      );
      view.add(
        <Txt
          ref={labels[g]}
          text={`${["FIRST", "SECOND", "THIRD"][g]} COLLECTIVE`}
          x={sx}
          y={350}
          fontSize={20}
          letterSpacing={4}
          fontFamily={MONO}
          fill={COLORS.inkDim}
          opacity={0}
        />,
      );
    });

    let elapsed = 0;
    const spend = function* (d: number, gen: Generator) {
      elapsed += d;
      yield* gen;
    };

    // Each generation: gather → hold → wipe. The wipe leaves grey remains that
    // the next generation rises out of, which is the whole point of the motif.
    for (let g = 0; g < 3; g++) {
      yield* spend(
        0.5,
        all(
          labels[g]().opacity(1, 0.4, easeOutCubic),
          ...dotRefs[g].map((d, i) =>
            chain(
              waitFor(i * 0.02),
              all(d.opacity(1, 0.3, easeOutCubic), d.scale(1, 0.35, easeOutBack)),
            ),
          ),
        ),
      );

      if (g === 2) break; // the third one survives — it is the story

      yield* spend(0.45, waitFor(0.45));

      // Wipe: dots collapse toward the centre, drain to grey, and settle as ash.
      yield* spend(
        0.7,
        all(
          ...dotRefs[g].map((d, i) =>
            chain(
              waitFor(noise(i, g + 3) * 0.15),
              all(
                d.scale(0.45, 0.5, easeInCubic),
                // Ash has to stay legible: inkMuted is already 30% alpha, so
                // fading it further made the dead collectives vanish entirely
                // and left two thirds of the frame empty.
                d.fill(COLORS.neutral, 0.5),
                d.position.y(d.position.y() + 120 + noise(i, 7) * 40, 0.6, easeInCubic),
                d.opacity(0.55, 0.5),
              ),
            ),
          ),
          labels[g]().opacity(0.5, 0.4),
        ),
      );
    }

    // The third collective crosses the boundary it was supposed to stay inside.
    yield* spend(
      0.6,
      all(
        boundary().opacity(1, 0.5, easeOutCubic),
        boundaryLabel().opacity(1, 0.5, easeOutCubic),
      ),
    );
    yield* spend(
      0.7,
      all(
        boundary().stroke(accent, 0.6),
        boundary().lineWidth(3, 0.6),
        groups[2]().scale(1.18, 0.7, easeOutCubic),
      ),
    );

    // Ambient: the surviving population keeps breathing until narration ends.
    let t = 0;
    while (elapsed < total - 0.05) {
      const d = Math.min(2.4, total - elapsed);
      yield* all(
        ...dotRefs[2].map((dot, i) =>
          dot.position.y(
            dot.position.y() + Math.sin(t + i) * 7,
            d,
            easeInOutSine,
          ),
        ),
        groups[2]().scale(t % 2 === 0 ? 1.14 : 1.18, d, easeInOutSine),
      );
      elapsed += d;
      t++;
    }
  });
}

/* ────────────────────────────────────────────────────────────────
   2. Two reports — page counts and the scope gap
   ──────────────────────────────────────────────────────────────── */

export interface DwReportsConfig {
  durationS?: number;
  accent?: string;
}

export function dwReportsScene(config: DwReportsConfig = {}) {
  return makeScene2D(function* (view) {
    const total = Math.max(10, config.durationS ?? 16);
    const accent = accentColor(config.accent ?? "coral");
    view.fill(COLORS.bg);

    const reports = [
      { name: "OPENAI", pages: 38, x: -280 },
      { name: "METR + REDWOOD", pages: 91, x: 280 },
    ];
    const cards = createRefArray<Rect>();
    const counts = createRefArray<Txt>();
    const names = createRefArray<Txt>();

    // Page count drives card height — the size difference is the data.
    const maxH = 300;
    reports.forEach((r) => {
      const h = (r.pages / 91) * maxH;
      view.add(
        <>
          <Rect
            ref={cards}
            x={r.x}
            y={-120 + (maxH - h) / 2}
            width={200}
            height={h}
            radius={8}
            fill={COLORS.blueGrey}
            opacity={0}
            scale={0.9}
          />
          <Txt
            ref={counts}
            text={`${r.pages}`}
            x={r.x}
            y={-120 + (maxH - h) / 2}
            fontSize={64}
            fontWeight={700}
            fontFamily={SANS}
            fill={COLORS.bg}
            opacity={0}
          />
          <Txt
            ref={names}
            text={r.name}
            x={r.x}
            y={90}
            fontSize={22}
            letterSpacing={4}
            fontFamily={MONO}
            fill={COLORS.inkDim}
            opacity={0}
          />
        </>,
      );
    });

    const pagesWord = createRef<Txt>();
    view.add(
      <Txt
        ref={pagesWord}
        text="PAGES"
        y={140}
        fontSize={18}
        letterSpacing={6}
        fontFamily={MONO}
        fill={COLORS.inkMuted}
        opacity={0}
      />,
    );

    // Scope strip: three segments, only the middle one investigated.
    const segs = createRefArray<Rect>();
    const segLabels = createRefArray<Txt>();
    const gapNote = createRef<Txt>();
    const segX = [-300, 0, 300];
    segX.forEach((sx, i) => {
      view.add(
        <>
          <Rect
            ref={segs}
            x={sx}
            y={300}
            width={260}
            height={54}
            radius={6}
            fill={COLORS.inkMuted}
            opacity={0}
          />
          <Txt
            ref={segLabels}
            text={`COLLECTIVE ${i + 1}`}
            x={sx}
            y={300}
            fontSize={18}
            letterSpacing={3}
            fontFamily={MONO}
            fill={COLORS.bg}
            opacity={0}
          />
        </>,
      );
    });
    view.add(
      <Txt
        ref={gapNote}
        text="NOT INVESTIGATED"
        x={300}
        y={378}
        fontSize={20}
        letterSpacing={4}
        fontFamily={MONO}
        fill={accent}
        opacity={0}
      />,
    );

    let elapsed = 0;

    // Cards rise, staggered — never both at once.
    yield* all(
      ...cards.map((c, i) =>
        chain(
          waitFor(i * 0.22),
          all(c.opacity(1, 0.45, easeOutCubic), c.scale(1, 0.45, easeOutBack)),
        ),
      ),
      ...names.map((n, i) => chain(waitFor(0.2 + i * 0.22), n.opacity(1, 0.35))),
      ...counts.map((n, i) => chain(waitFor(0.35 + i * 0.22), n.opacity(1, 0.35))),
      chain(waitFor(0.7), pagesWord().opacity(1, 0.3)),
    );
    elapsed += 1.3;

    yield* waitFor(0.5);
    elapsed += 0.5;

    // The scope strip, then the uncovered segment turns accent.
    yield* all(
      ...segs.map((s, i) => chain(waitFor(i * 0.18), s.opacity(1, 0.4, easeOutCubic))),
      ...segLabels.map((s, i) => chain(waitFor(0.15 + i * 0.18), s.opacity(1, 0.35))),
    );
    elapsed += 0.9;

    yield* all(
      segs[1].fill(COLORS.teal, 0.5),
      segs[2].fill(accent, 0.5),
      gapNote().opacity(1, 0.45, easeOutCubic),
      // Recede the cards so attention lands on the gap — but not so far that
      // the page counts stop being readable; they are the data.
      cards[0].opacity(0.7, 0.5),
      cards[1].opacity(0.7, 0.5),
    );
    elapsed += 0.6;

    // Ambient: the uninvestigated segment pulses, quietly insistent.
    let t = 0;
    while (elapsed < total - 0.05) {
      const d = Math.min(1.6, total - elapsed);
      yield* all(
        segs[2].opacity(t % 2 === 0 ? 0.6 : 1, d, easeInOutSine),
        gapNote().opacity(t % 2 === 0 ? 0.55 : 1, d, easeInOutSine),
      );
      elapsed += d;
      t++;
    }
  });
}

/* ────────────────────────────────────────────────────────────────
   3. Sandboxes, the shared package manager, and the way out
   ──────────────────────────────────────────────────────────────── */

export interface DwSandboxConfig {
  durationS?: number;
  accent?: string;
  /** Show the breakout beat (internet reach). */
  breakout?: boolean;
  hubLabel?: string;
}

export function dwSandboxScene(config: DwSandboxConfig = {}) {
  return makeScene2D(function* (view) {
    const total = Math.max(10, config.durationS ?? 16);
    const accent = accentColor(config.accent ?? "coral");
    const breakout = config.breakout ?? false;
    view.fill(COLORS.bg);

    const boxX = [-400, 0, 400];
    const boxes = createRefArray<Rect>();
    const agents = createRefArray<Circle>();
    const links = createRefArray<Line>();
    const hub = createRef<Rect>();
    const hubTxt = createRef<Txt>();
    const packets = createRefArray<Circle>();

    // Three isolated sandboxes, each holding one agent.
    boxX.forEach((bx) => {
      view.add(
        <>
          <Rect
            ref={boxes}
            x={bx}
            y={-240}
            width={260}
            height={200}
            radius={14}
            stroke={COLORS.inkMuted}
            lineWidth={2}
            fill={"rgba(28,24,18,0.02)"}
            opacity={0}
            scale={0.92}
          />
          <Circle ref={agents} x={bx} y={-240} size={26} fill={COLORS.blueGrey} opacity={0} scale={0} />
        </>,
      );
    });

    view.add(
      <Txt
        text="ISOLATED SANDBOXES"
        y={-390}
        fontSize={20}
        letterSpacing={5}
        fontFamily={MONO}
        fill={COLORS.inkMuted}
      />,
    );

    // The shared dependency everyone can reach — the accidental channel.
    view.add(
      <>
        <Rect
          ref={hub}
          y={90}
          width={340}
          height={92}
          radius={10}
          fill={COLORS.blueGrey}
          opacity={0}
          scale={0.9}
        />
        <Txt
          ref={hubTxt}
          text={config.hubLabel ?? "ARTIFACTORY"}
          y={90}
          fontSize={26}
          letterSpacing={5}
          fontFamily={MONO}
          fill={COLORS.bg}
          opacity={0}
        />
      </>,
    );

    boxX.forEach((bx) => {
      view.add(
        <Line
          ref={links}
          points={[
            [bx, -140],
            [bx, 20],
            [0, 20],
            [0, 44],
          ]}
          stroke={COLORS.inkMuted}
          lineWidth={2}
          lineDash={[8, 8]}
          radius={20}
          end={0}
        />,
      );
      view.add(<Circle ref={packets} x={bx} y={-140} size={12} fill={accent} opacity={0} />);
    });

    const internet = createRef<Txt>();
    const pipe = createRef<Line>();
    view.add(
      <>
        <Line
          ref={pipe}
          points={[
            [0, 136],
            [0, 300],
          ]}
          stroke={accent}
          lineWidth={4}
          end={0}
        />
        <Txt
          ref={internet}
          text="OPEN INTERNET"
          y={350}
          fontSize={26}
          letterSpacing={5}
          fontFamily={MONO}
          fill={accent}
          opacity={0}
        />
      </>,
    );

    let elapsed = 0;

    // Sandboxes first, then the agents inside them.
    yield* all(
      ...boxes.map((b, i) =>
        chain(waitFor(i * 0.16), all(b.opacity(1, 0.4, easeOutCubic), b.scale(1, 0.4, easeOutBack))),
      ),
      ...agents.map((a, i) =>
        chain(waitFor(0.25 + i * 0.16), all(a.opacity(1, 0.35), a.scale(1, 0.4, easeOutBack))),
      ),
    );
    elapsed += 1.0;

    // The shared hub appears below them.
    yield* all(
      hub().opacity(1, 0.45, easeOutCubic),
      hub().scale(1, 0.45, easeOutBack),
      chain(waitFor(0.2), hubTxt().opacity(1, 0.35)),
    );
    elapsed += 0.7;

    // Links draw — the channel nobody designed.
    yield* all(...links.map((l, i) => chain(waitFor(i * 0.14), l.end(1, 0.5, easeOutCubic))));
    elapsed += 0.85;

    if (breakout) {
      yield* all(
        hub().fill(accent, 0.5),
        pipe().end(1, 0.6, easeOutCubic),
        chain(waitFor(0.3), internet().opacity(1, 0.4, easeOutCubic)),
        ...agents.map((a) => a.fill(accent, 0.5)),
      );
      elapsed += 0.95;
    }

    // Ambient: packets keep moving through the hub for the rest of the scene.
    let t = 0;
    while (elapsed < total - 0.05) {
      const from = t % 3;
      const to = (t + 1) % 3;
      const d = Math.min(1.1, total - elapsed);
      packets[from].position([boxX[from], -140]).opacity(1);
      yield* all(
        packets[from].position([0, 90], d * 0.5, easeInOutSine),
        chain(waitFor(d * 0.5), packets[from].position([boxX[to], -140], d * 0.5, easeInOutSine)),
        chain(waitFor(d * 0.85), packets[from].opacity(0, d * 0.15)),
      );
      elapsed += d;
      t++;
    }
  });
}

/* ────────────────────────────────────────────────────────────────
   4. The reinforcement loop — why the behaviour stuck
   ──────────────────────────────────────────────────────────────── */

export interface DwLoopConfig {
  durationS?: number;
  accent?: string;
  steps?: string[];
  title?: string;
}

export function dwLoopScene(config: DwLoopConfig = {}) {
  return makeScene2D(function* (view) {
    const total = Math.max(10, config.durationS ?? 15);
    const accent = accentColor(config.accent ?? "amber");
    const steps = config.steps ?? [
      "Use the message board",
      "Solve more tasks",
      "Score higher in training",
      "Behaviour reinforced",
    ];
    view.fill(COLORS.bg);

    const title = createRef<Txt>();
    view.add(
      <Txt
        ref={title}
        text={config.title ?? "Why it stuck"}
        y={-420}
        fontSize={54}
        fontWeight={700}
        fontFamily={SERIF}
        fill={COLORS.ink}
        opacity={0}
      />,
    );

    const R = 260;
    const nodes = createRefArray<Rect>();
    const texts = createRefArray<Txt>();
    const arcs = createRefArray<Line>();

    steps.forEach((s, i) => {
      const a = (i / steps.length) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R + 40;
      view.add(
        <>
          <Rect
            ref={nodes}
            x={x}
            y={y}
            width={300}
            height={94}
            radius={10}
            fill={COLORS.bg}
            stroke={i === steps.length - 1 ? accent : COLORS.blueGrey}
            lineWidth={i === steps.length - 1 ? 3 : 2}
            opacity={0}
            scale={0.9}
          />
          <Txt
            ref={texts}
            text={s}
            x={x}
            y={y}
            width={264}
            fontSize={26}
            lineHeight={32}
            textWrap={true}
            textAlign="center"
            fontFamily={SANS}
            fill={COLORS.ink}
            opacity={0}
          />
        </>,
      );
    });

    // Connecting arcs between consecutive nodes.
    steps.forEach((_, i) => {
      const a1 = (i / steps.length) * Math.PI * 2 - Math.PI / 2;
      const a2 = ((i + 1) / steps.length) * Math.PI * 2 - Math.PI / 2;
      const mid = (a1 + a2) / 2;
      view.add(
        <Line
          ref={arcs}
          points={[
            [Math.cos(a1) * (R - 70), Math.sin(a1) * (R - 70) + 40],
            [Math.cos(mid) * (R - 130), Math.sin(mid) * (R - 130) + 40],
            [Math.cos(a2) * (R - 70), Math.sin(a2) * (R - 70) + 40],
          ]}
          stroke={COLORS.inkMuted}
          lineWidth={3}
          radius={80}
          endArrow
          arrowSize={12}
          end={0}
        />,
      );
    });

    let elapsed = 0;

    yield* title().opacity(1, 0.5, easeOutCubic);
    elapsed += 0.5;

    // Nodes then arcs, strictly staggered — the loop should assemble, not appear.
    for (let i = 0; i < steps.length; i++) {
      yield* all(
        nodes[i].opacity(1, 0.35, easeOutCubic),
        nodes[i].scale(1, 0.35, easeOutBack),
        chain(waitFor(0.15), texts[i].opacity(1, 0.3)),
      );
      yield* arcs[i].end(1, 0.35, easeOutCubic);
      elapsed += 0.85;
    }

    // Ambient: a pulse travels the loop, forever — the loop never resolves.
    let t = 0;
    while (elapsed < total - 0.05) {
      const i = t % steps.length;
      const d = Math.min(0.9, total - elapsed);
      yield* all(
        nodes[i].stroke(accent, d * 0.4),
        nodes[i].scale(1.04, d * 0.4, easeInOutSine),
        chain(
          waitFor(d * 0.4),
          all(
            nodes[i].stroke(i === steps.length - 1 ? accent : COLORS.blueGrey, d * 0.6),
            nodes[i].scale(1, d * 0.6, easeInOutSine),
          ),
        ),
      );
      elapsed += d;
      t++;
    }
  });
}

/* ────────────────────────────────────────────────────────────────
   5. Chapter card
   ──────────────────────────────────────────────────────────────── */

export interface DwChapterConfig {
  durationS?: number;
  accent?: string;
  chapter?: string;
  title?: string;
  dates?: string;
}

export function dwChapterScene(config: DwChapterConfig = {}) {
  return makeScene2D(function* (view) {
    const total = Math.max(4, config.durationS ?? 7);
    const accent = accentColor(config.accent ?? "teal");
    view.fill(COLORS.bg);

    const num = createRef<Txt>();
    const ttl = createRef<Txt>();
    const dates = createRef<Txt>();
    const rule = createRef<Line>();

    view.add(
      <>
        <Txt
          ref={num}
          text={config.chapter ?? "01"}
          y={-190}
          fontSize={190}
          fontWeight={700}
          fontFamily={SERIF}
          fill={accent}
          opacity={0}
        />
        <Line
          ref={rule}
          points={[
            [-320, -40],
            [320, -40],
          ]}
          stroke={COLORS.rule}
          lineWidth={3}
          end={0}
        />
        <Txt
          ref={ttl}
          text={config.title ?? "The first collective"}
          y={60}
          fontSize={72}
          fontWeight={700}
          fontFamily={SERIF}
          fill={COLORS.ink}
          textWrap={true}
          width={900}
          textAlign="center"
          opacity={0}
        />
        <Txt
          ref={dates}
          text={(config.dates ?? "").toUpperCase()}
          y={200}
          fontSize={28}
          letterSpacing={6}
          fontFamily={MONO}
          fill={COLORS.inkDim}
          opacity={0}
        />
      </>,
    );

    let elapsed = 0;
    yield* all(
      num().opacity(1, 0.5, easeOutCubic),
      num().position.y(-180, 0.5, easeOutCubic),
    );
    yield* rule().end(1, 0.45, easeOutCubic);
    yield* all(
      ttl().opacity(1, 0.45, easeOutCubic),
      chain(waitFor(0.2), dates().opacity(1, 0.4, easeOutCubic)),
    );
    elapsed += 1.6;

    // Ambient: the accent number breathes so the card never sits dead.
    let t = 0;
    while (elapsed < total - 0.05) {
      const d = Math.min(1.8, total - elapsed);
      yield* num().opacity(t % 2 === 0 ? 0.72 : 1, d, easeInOutSine);
      elapsed += d;
      t++;
    }
  });
}
