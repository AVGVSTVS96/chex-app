export const PERSONA_VARIANTS = [
  { id: "obsidian", label: "Obsidian", description: "Shifting silver" },
  { id: "mana", label: "Mana", description: "Soft blue light" },
  { id: "opal", label: "Opal", description: "Flowing color" },
  { id: "halo", label: "Halo", description: "A ring of light" },
  { id: "glint", label: "Glint", description: "A pair of stars" },
  { id: "command", label: "Command", description: "A simple slash" },
] as const;

export type PersonaVariant = (typeof PERSONA_VARIANTS)[number]["id"];

export const DEFAULT_PERSONA: PersonaVariant = "opal";

export const isPersonaVariant = (value: unknown): value is PersonaVariant =>
  PERSONA_VARIANTS.some((variant) => variant.id === value);

export const PERSONA_COLORS = [
  { id: "#FFFFFF", label: "White", light: "#1C1C1E", lightLabel: "Ink" },
  { id: "#FFB3C7", label: "Rose", light: "#D9487A" },
  { id: "#FFCDA8", label: "Peach", light: "#E07A3C" },
  { id: "#FFEDA6", label: "Lemon", light: "#C29A1A" },
  { id: "#D5F2B6", label: "Lime", light: "#5E9E2E" },
  { id: "#C4F3E5", label: "Mint", light: "#2FA585" },
  { id: "#A9CCFF", label: "Sky", light: "#2F6FD8" },
  { id: "#CDB8FF", label: "Lilac", light: "#7B5BD6" },
] as const;

export const personaColorOnLight = (color: string) =>
  PERSONA_COLORS.find(({ id }) => id === color)?.light ?? color;

export const DEFAULT_PERSONA_COLOR = "#FFFFFF";

export const isPersonaColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9A-F]{6}$/u.test(value);

export const OPAL_PALETTES = [
  { id: "original", label: "Original", swatch: null },
  { id: "2", label: "Red", swatch: "#E5484D" },
  { id: "3", label: "Orange", swatch: "#F07B3F" },
  { id: "4", label: "Yellow", swatch: "#E8C547" },
  { id: "5", label: "Green", swatch: "#46B96C" },
  { id: "6", label: "Teal", swatch: "#2FB5AD" },
  { id: "7", label: "Blue", swatch: "#4562DA" },
  { id: "8", label: "Purple", swatch: "#9B4DD6" },
  { id: "9", label: "Pink", swatch: "#DE4FA6" },
] as const;

export type OpalPalette = (typeof OPAL_PALETTES)[number]["id"];

export const isOpalPalette = (value: unknown): value is OpalPalette =>
  OPAL_PALETTES.some((palette) => palette.id === value);

export const opalPaletteInput = (palette: OpalPalette) =>
  palette === "original" ? undefined : Number(palette);

const SKY = PERSONA_COLORS[6].id;
const LILAC = PERSONA_COLORS[7].id;

// WHY: the light around an orb is its own color; Mana and Opal keep theirs whatever tint is picked.
export const personaAura = (variant: PersonaVariant, color: string, palette: OpalPalette) => {
  if (variant === "mana") {
    return SKY;
  }

  if (variant === "opal") {
    return OPAL_PALETTES.find(({ id }) => id === palette)?.swatch ?? LILAC;
  }

  return color;
};

export const quieted = (color: string, look: { saturation: number; brightness: number }) => {
  const channels = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
  const most = Math.max(...channels);

  return `#${channels
    .map((channel) =>
      Math.round(look.brightness * (most - look.saturation * (most - channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;
};
