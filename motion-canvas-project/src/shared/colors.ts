// Light palette — cream paper background, dark ink, vivid category accents.
// Inspired by 3Blue1Brown's chalkboard inversion and editorial print design.

export const COLORS = {
  // Background — warm cream, gradient for depth
  bg: "#f4ede2",
  bgGradientStart: "#f8f2e8",
  bgGradientEnd: "#ede4d2",

  // Ink — soft black, never pure
  ink: "#1c1812",
  inkDim: "rgba(28, 24, 18, 0.55)",
  inkMuted: "rgba(28, 24, 18, 0.30)",

  // Category accents — saturated, readable on cream
  amber: "#d97706",        // economics (deeper orange-amber)
  blueGrey: "#475569",     // philosophy (slate)
  teal: "#0d9488",         // science (deep teal)
  coral: "#dc2626",        // policy (deep coral-red)

  // Universal accents
  active: "#facc15",       // currently-spoken / focus (golden yellow)
  rule: "rgba(28, 24, 18, 0.18)",

  // Chart-specific
  positive: "#0d9488",
  negative: "#dc2626",
  neutral: "#475569",

  // Subtle grain (texture overlay)
  grain: "rgba(28, 24, 18, 0.04)",
} as const;

export type AccentName = "amber" | "blue-grey" | "teal" | "coral";

export function accentColor(name?: AccentName | string): string {
  switch (name) {
    case "amber": return COLORS.amber;
    case "blue-grey": return COLORS.blueGrey;
    case "teal": return COLORS.teal;
    case "coral": return COLORS.coral;
    default: return COLORS.amber;
  }
}
