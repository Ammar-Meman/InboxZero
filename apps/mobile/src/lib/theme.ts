// Clean charcoal-dark mail palette inspired by modern minimalist email clients.

export const colors = {
  bg: "#161920",
  surface: "#1f232d",
  drawerBg: "#1b1f27",
  card: "#1f232d",
  cardBorder: "#2b313f",
  divider: "#262b36",

  text: "#eef1f6",
  textSecondary: "#c4c9d4",
  textMuted: "#8d95a5",

  // Primary selection & action accents
  primary: "#4ade80",
  accent: "#1659b5",
  accentSoft: "rgba(22, 89, 181, 0.25)",
  accentText: "#7fb3ff",
  unreadDot: "#86b4f9",

  danger: "#f87171",
  warning: "#fbbf24",

  // Category accents (subtle text/dot usage)
  important: "#f87171",
  normal: "#60a5fa",
  promotion: "#a78bfa",
  lowPriority: "#6b7280",
} as const;

export const AVATAR_PALETTE = [
  "#3b5998",
  "#4c5f99",
  "#5a5299",
  "#2f6e62",
  "#9b4744",
  "#7b5b36",
  "#3e6582",
] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const fontSize = {
  xs: 12,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 21,
  xxl: 26,
} as const;
