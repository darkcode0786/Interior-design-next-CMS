export const FONT_OPTIONS = [
  "Cormorant Garamond",
  "Manrope",
  "Fraunces",
  "Outfit",
  "Newsreader",
  "Inter",
  "Libre Franklin",
  "Source Serif 4",
  "Sora",
  "Instrument Sans",
  "IBM Plex Sans",
  "IBM Plex Serif",
] as const;

export const RADIUS_OPTIONS = ["none", "soft", "round"] as const;
export const BUTTON_OPTIONS = ["solid", "outline", "pill"] as const;
export const WIDTH_OPTIONS = ["960", "1120", "1280", "1440"] as const;
export const SPACING_OPTIONS = ["64", "80", "104", "128"] as const;
export const SCALE_OPTIONS = ["compact", "comfortable", "editorial"] as const;

export type FontName = (typeof FONT_OPTIONS)[number];
export type RadiusToken = (typeof RADIUS_OPTIONS)[number];
export type ButtonStyle = (typeof BUTTON_OPTIONS)[number];
export type WidthToken = (typeof WIDTH_OPTIONS)[number];
export type SpacingToken = (typeof SPACING_OPTIONS)[number];
export type ScaleToken = (typeof SCALE_OPTIONS)[number];

export type ThemeTokens = {
  colors: {
    primary: string;
    secondary: string;
    background: string;
    text: string;
    accent: string;
  };
  fonts: { heading: FontName; body: FontName };
  radius: RadiusToken;
  buttonStyle: ButtonStyle;
  containerWidth: WidthToken;
  sectionSpacing: SpacingToken;
  typeScale: ScaleToken;
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export const FALLBACK_THEME: ThemeTokens = {
  colors: {
    primary: "#1c1917",
    secondary: "#e7e2da",
    background: "#f6f4f1",
    text: "#1c1917",
    accent: "#3f5c52",
  },
  fonts: { heading: "Fraunces", body: "Outfit" },
  radius: "soft",
  buttonStyle: "solid",
  containerWidth: "1120",
  sectionSpacing: "80",
  typeScale: "comfortable",
};

const SCALES: Record<ScaleToken, Record<string, string>> = {
  compact: {
    display: "clamp(2.6rem, 5vw, 4.2rem)",
    h1: "clamp(2.1rem, 4vw, 3.2rem)",
    h2: "clamp(1.7rem, 3vw, 2.4rem)",
    h3: "1.35rem",
    body: "1rem",
    small: "0.85rem",
  },
  comfortable: {
    display: "clamp(3rem, 6vw, 5rem)",
    h1: "clamp(2.4rem, 4vw, 3.6rem)",
    h2: "clamp(1.8rem, 3vw, 2.6rem)",
    h3: "1.5rem",
    body: "1.05rem",
    small: "0.88rem",
  },
  editorial: {
    display: "clamp(3.4rem, 8vw, 6.6rem)",
    h1: "clamp(2.8rem, 5vw, 4.4rem)",
    h2: "clamp(2rem, 3vw, 3rem)",
    h3: "1.7rem",
    body: "1.08rem",
    small: "0.9rem",
  },
};

const RADII: Record<RadiusToken, string> = { none: "0px", soft: "8px", round: "18px" };

function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function color(value: unknown, fallback: string) {
  return typeof value === "string" && HEX.test(value) ? value : fallback;
}

export function normalizeTheme(input: unknown): ThemeTokens {
  const raw = (input && typeof input === "object" ? input : {}) as Partial<ThemeTokens>;
  const colors = (raw.colors ?? {}) as Partial<ThemeTokens["colors"]>;
  const fonts = (raw.fonts ?? {}) as Partial<ThemeTokens["fonts"]>;
  return {
    colors: {
      primary: color(colors.primary, FALLBACK_THEME.colors.primary),
      secondary: color(colors.secondary, FALLBACK_THEME.colors.secondary),
      background: color(colors.background, FALLBACK_THEME.colors.background),
      text: color(colors.text, FALLBACK_THEME.colors.text),
      accent: color(colors.accent, FALLBACK_THEME.colors.accent),
    },
    fonts: {
      heading: pick(fonts.heading, FONT_OPTIONS, FALLBACK_THEME.fonts.heading),
      body: pick(fonts.body, FONT_OPTIONS, FALLBACK_THEME.fonts.body),
    },
    radius: pick(raw.radius, RADIUS_OPTIONS, FALLBACK_THEME.radius),
    buttonStyle: pick(raw.buttonStyle, BUTTON_OPTIONS, FALLBACK_THEME.buttonStyle),
    containerWidth: pick(raw.containerWidth, WIDTH_OPTIONS, FALLBACK_THEME.containerWidth),
    sectionSpacing: pick(raw.sectionSpacing, SPACING_OPTIONS, FALLBACK_THEME.sectionSpacing),
    typeScale: pick(raw.typeScale, SCALE_OPTIONS, FALLBACK_THEME.typeScale),
  };
}

export function themeToStyle(input: unknown): Record<string, string> {
  const theme = normalizeTheme(input);
  const scale = SCALES[theme.typeScale];
  return {
    "--color-primary": theme.colors.primary,
    "--color-secondary": theme.colors.secondary,
    "--color-background": theme.colors.background,
    "--color-text": theme.colors.text,
    "--color-accent": theme.colors.accent,
    "--font-heading": `"${theme.fonts.heading}"`,
    "--font-body": `"${theme.fonts.body}"`,
    "--radius": RADII[theme.radius],
    "--container-width": `${theme.containerWidth}px`,
    "--section-y": `${theme.sectionSpacing}px`,
    "--type-display": scale.display,
    "--type-h1": scale.h1,
    "--type-h2": scale.h2,
    "--type-h3": scale.h3,
    "--type-body": scale.body,
    "--type-small": scale.small,
  };
}

export function fontStylesheet(input: unknown) {
  const theme = normalizeTheme(input);
  const families = Array.from(new Set([theme.fonts.heading, theme.fonts.body]));
  const query = families
    .map((family) => `family=${encodeURIComponent(family)}:wght@400;500;600;700`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

export const MODURA_THEME: ThemeTokens = {
  colors: {
    primary: "#1a1814",
    secondary: "#efe8dc",
    background: "#f7f4ef",
    text: "#1c1915",
    accent: "#8d6744",
  },
  fonts: { heading: "Cormorant Garamond", body: "Manrope" },
  radius: "none",
  buttonStyle: "outline",
  containerWidth: "1280",
  sectionSpacing: "104",
  typeScale: "editorial",
};

export const LEDGER_THEME: ThemeTokens = {
  colors: {
    primary: "#10233f",
    secondary: "#e6eef6",
    background: "#f4f7fb",
    text: "#142033",
    accent: "#1f6b5a",
  },
  fonts: { heading: "Source Serif 4", body: "Inter" },
  radius: "soft",
  buttonStyle: "solid",
  containerWidth: "1120",
  sectionSpacing: "80",
  typeScale: "comfortable",
};
