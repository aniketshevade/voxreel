// Choreography constants — derived from 3Blue1Brown patterns.
// All primitives import these instead of hardcoding timing values.
// Tuning the feel globally = change values here.

export const TIMING = {
  VISUAL_LEAD: 0.4,            // seconds before narration mentions
  ENTRANCE_DURATION: 0.4,
  ENTRANCE_FIRST: 0.5,         // first item teaches viewer expectations
  EXIT_DURATION: 0.25,
  LABEL_DELAY: 0.2,            // delay between element appear and label fade-in
  LABEL_FADE: 0.3,
  STAGGER_INTERVAL: 0.2,       // gap between sequentially-appearing siblings
  HOLD_SIMPLE: 0.3,
  HOLD_MEDIUM: 0.5,
  HOLD_COMPLEX: 0.8,
  CROSSFADE_OVERLAP: 0.3,
  DIM_OPACITY: 0.35,
  EMPHASIS_SCALE: 1.05,
  AXIS_DRAW_DURATION: 0.4,
  SCENE_TRANSITION: 0.6,
  TYPE_PER_WORD: 0.13,         // typewriter word reveal cadence
} as const;

export const NEUTRAL_GREY = "#888888"; // dim/inactive marker
