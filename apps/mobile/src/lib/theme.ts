// Theme constants shared across the app.
// Dark-first palette matching the backend OAuth landing page.

export const colors = {
  bg: "#0f1115",
  card: "#181b22",
  cardBorder: "#232733",
  text: "#e7e9ee",
  textMuted: "#8b8f99",
  primary: "#4ade80",
  danger: "#f87171",
  warning: "#fbbf24",

  // Category badges
  important: "#f87171",
  normal: "#60a5fa",
  promotion: "#a78bfa",
  lowPriority: "#6b7280",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
} as const;

