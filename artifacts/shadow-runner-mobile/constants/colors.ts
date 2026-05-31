const theme = {
  text: "#e2e8f0",
  tint: "#00e5ff",
  background: "#020617",
  foreground: "#e2e8f0",
  card: "#0f172a",
  cardForeground: "#e2e8f0",
  primary: "#00e5ff",
  primaryForeground: "#020617",
  secondary: "#1e293b",
  secondaryForeground: "#94a3b8",
  muted: "#1e293b",
  mutedForeground: "#64748b",
  accent: "#a855f7",
  accentForeground: "#ffffff",
  destructive: "#ef4444",
  destructiveForeground: "#ffffff",
  border: "#1e293b",
  input: "#1e293b",
  radius: 8,
} as const;

const colors = {
  dark: theme,
  light: theme,
  radius: 8,
};

export default colors;
