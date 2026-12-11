export const color = {
  bg: { dark: "#1C1C1C", light: "#F2F2F7" },
  sheet: { dark: "#1C1C1C", light: "#F2F2F7" },
  surface: { dark: "#202020", light: "#EEEEF0" },
  surfaceSelected: { dark: "#2A2A2C", light: "#FFFFFF" },
  card: { dark: "#262628", light: "#FFFFFF" },
  bubble: { dark: "#303032", light: "#E4E4E9" },
  fill: { dark: "#3A3A3C", light: "#E3E3E8" },
  edge: { dark: "#2C2C2E", light: "#E0E0E5" },
  pv: { dark: "#1E1E20", light: "#F1F1F5" },
  paper: { dark: "#F4F2EC", light: "#FBFAF6" },
  paperInk: { dark: "#1B1B1B", light: "#1B1B1B" },
  paperHead: { dark: "#B9B5AC", light: "#B9B5AC" },
  paperLine: { dark: "#DEDAD2", light: "#DEDAD2" },
  skeleton: { dark: "#2C2C2E", light: "#E3E3E8" },
  text: { dark: "#F5F5F5", light: "#0A0A0A" },
  secondary: { dark: "#98989F", light: "#6B6B70" },
  tertiary: { dark: "#5E5E62", light: "#A6A6AB" },
  hair: { dark: "#FFFFFF24", light: "#0000001F" },
  selected: { dark: "#F5F5F517", light: "#0A0A0A17" },
  prominent: { dark: "#F9F9F9", light: "#0A0A0A" },
  onProminent: { dark: "#080808", light: "#FAFAFA" },
  scrim: { dark: "#00000080", light: "#14141E42" },
  tint: { dark: "#FFFFFF", light: "#0A0A0A" },
  switchOn: { dark: "#30D158", light: "#34C759" },
  needs: { dark: "#F2B27A", light: "#C4620F" },
  needsMuted: { dark: "#3A2C1F", light: "#FBE6D2" },
  onNeeds: { dark: "#2E1A07", light: "#FFFFFF" },
  progress: { dark: "#8DB8FF", light: "#0A66D2" },
  progressMuted: { dark: "#1F3354", light: "#CFE0F7" },
  danger: { dark: "#F0A5A8", light: "#D93A42" },
  dangerMuted: { dark: "#3A2224", light: "#FBE3E4" },
  end: { dark: "#E5484D", light: "#E5484D" },
  plus: { dark: "#7FD8A8", light: "#1F8A4C" },
  accent: { dark: "#C4F3E5", light: "#1F8A6D" },
  accentMuted: { dark: "#1B3534", light: "#D7F2EA" },
  accentSolid: { dark: "#1F8A6D", light: "#1F8A6D" },
  quiet: { dark: "#FFFFFF13", light: "#0000000F" },
  mono: { dark: "#D2D2D5", light: "#3A3A3C" },
} as const;

export type Tone = keyof typeof color;

export const film = {
  ink: "#FFFFFF",
  black: "#000000",
  glass: "#00000073",
  recording: "#FF3B30",
  edge: { light: "#FFFFFF59", side: "#FFFFFF1F", shade: "#0000004D" },
} as const;

export const mask = {
  shown: "#000000",
  faint: "#00000038",
  hidden: "#00000000",
  thread: { head: ["#00000033", "#000000B3"], foot: ["#0000002E", "#000000A8"] },
  chat: {
    head: ["#00000000", "#00000000", "#00000000", "#00000066", "#000000"],
    foot: ["#000000", "#000000A8", "#0000002E"],
  },
} as const;

export const orb = {
  body: ["#F6FFFC", "#C4F3E5", "#87D6C0", "#50B498", "#1F8A6D", "#146650"],
  shade: ["#06362800", "#06362800", "#06362861"],
} as const;

export const material = {
  glass: {
    fill: { dark: "#FFFFFF11", light: "#FFFFFF9E" },
    pressed: "#FFFFFF24",
    blur: 16,
    saturate: 1.5,
    brightness: 1.08,
    rim: { width: 1, angle: 150, colors: ["#FFFFFF33", "#FFFFFF0D", "#FFFFFF1A"] },
    shadow: { color: "#00000073", y: 8, blur: 22, spread: -12 },
  },
  drawer: {
    fill: { dark: "#212123ED", light: "#F7F7FAF0" },
    blur: 24,
    saturate: 1.3,
    rim: { width: 0.5, color: "#FFFFFF17" },
    grabber: { width: 36, height: 5, top: 6, opacity: 0.7 },
  },
  floating: {
    fill: { dark: "#262628BD", light: "#F6F6FAD6" },
    blur: 30,
    saturate: 1.8,
    highlight: "#FFFFFF29",
    clear: 8,
  },
} as const;

export type Weight = "regular" | "medium" | "semibold";

export interface TextStyle {
  textStyle?:
    | "title"
    | "title2"
    | "title3"
    | "headline"
    | "body"
    | "callout"
    | "subheadline"
    | "footnote"
    | "caption";
  fontSize: number;
  lineHeight?: number;
  lineSpacing?: number;
  weight?: Weight;
  tracking?: number;
  design?: "monospaced" | "serif";
}

export const size = { title: 28, body: 17, detail: 15, caption: 13 } as const;

const detailLine = 20;

export const type = {
  title: {
    textStyle: "title",
    fontSize: size.title,
    lineHeight: 34,
    weight: "medium",
    tracking: -0.012,
  },
  heading: {
    textStyle: "title2",
    fontSize: 22,
    lineHeight: 27,
    weight: "semibold",
    tracking: -0.014,
  },
  saying: { textStyle: "title3", fontSize: 19, lineHeight: 27, tracking: -0.005 },
  headline: { textStyle: "headline", fontSize: size.body, lineHeight: 22, weight: "medium" },
  body: { textStyle: "body", fontSize: size.body, lineHeight: 22, lineSpacing: 5 },
  words: { textStyle: "body", fontSize: size.body, lineHeight: 25, lineSpacing: 3 },
  lead: { textStyle: "body", fontSize: size.body, lineHeight: 24 },
  answer: { textStyle: "callout", fontSize: 16, lineHeight: 20, weight: "medium" },
  detail: {
    textStyle: "subheadline",
    fontSize: size.detail,
    lineHeight: detailLine,
    lineSpacing: 2,
  },
  note: { textStyle: "subheadline", fontSize: 14, lineHeight: 18 },
  bubble: { textStyle: "body", fontSize: size.body, lineHeight: 22, lineSpacing: 2 },
  caption: { textStyle: "footnote", fontSize: size.caption, lineHeight: 18, lineSpacing: 4 },
  tag: { textStyle: "footnote", fontSize: size.caption, lineHeight: detailLine },
  code: {
    textStyle: "caption",
    fontSize: 12,
    lineHeight: 18,
    lineSpacing: 4,
    design: "monospaced",
  },
  document: { textStyle: "footnote", fontSize: size.caption, lineHeight: 15, design: "serif" },
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof type;

const fontWeights = { regular: "400", medium: "500", semibold: "600" } as const;

export const textOf = (variant: TextVariant, weight?: Weight) => {
  const style: TextStyle = type[variant];

  return {
    fontSize: style.fontSize,
    lineHeight: style.lineHeight,
    fontWeight: fontWeights[weight ?? style.weight ?? "regular"],
    ...(style.tracking !== undefined && { letterSpacing: style.tracking * style.fontSize }),
  };
};

export const labelOf = (variant: TextVariant, weight?: Weight) => {
  const { fontSize, fontWeight } = textOf(variant, weight);

  return { fontSize, fontWeight };
};

export const space = {
  0.5: 2,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const touch = {
  drawer: 36,
  inner: 40,
  sheet: 44,
  glass: 48,
  row: 52,
  bar: 56,
  call: 72,
} as const;

export const gutters = { dock: 14, thread: 17, list: 21, drawer: 24, alone: 112 } as const;

export const gaps = { chat: 16, thread: 14, work: space[2], rows: space[0.5] } as const;

export const pages = { leading: 476, trailing: 389 } as const;

const glass = { tool: touch.glass, docked: 52, mute: 60, call: 64 } as const;

export type GlassSize = keyof typeof glass;

export const metrics = {
  ...glass,
  symbol: { mark: 10, small: 13, pick: 14, bar: 17, row: 20, regular: 22, prominent: 26, send: 30 },
  stroke: "light" as const,
  controls: {
    regular: { mute: "mute", call: "call", gap: space[3] },
    compact: { mute: "tool", call: "docked", gap: space[2] },
    tool: { mute: "tool", call: "tool", gap: space[3] },
  },
  toolbar: {
    row: space[3],
    regular: { tools: space[8], group: space[4] },
    compact: { tools: space[3], group: space[2] },
  },
  gutter: space[6],
  row: touch.row,
  rowIcon: 20,
  rowInset: space[4],
  rowSpacing: space[3],
  groupSpacing: space[5],
  bubbleX: space[4],
  bubbleY: space[3],
  bubbleRoom: 52,
  fade: 36,
  pageDots: 34,
  emptyTop: 130,
  footerGap: space[6],
  pill: { height: 52, gap: space[2], regular: 44, small: 32 },
  field: touch.row,
  dock: { gutter: 14, lift: space[2], foot: 18, cover: 26 },
  head: {
    top: space[3],
    side: 13,
    gap: space[2],
    under: 88,
    trailing: 18,
    sign: { size: 30, disc: 28, before: 9, after: 10, glyph: 13, stroke: 2.7, dot: 7 },
  },
  media: { turn: 240, line: 120, share: "64%", waiting: 64, shutter: 72, ring: 4 },
  bar: { button: touch.sheet, capsule: { leading: space[3], trailing: space[4], gap: space[2] } },
  tabs: { height: 34, gap: space[1], pad: space[2] },
  sidebar: {
    share: 0.78,
    most: 360,
    side: space[4],
    head: { top: space[4], side: 28, gap: space[2], below: space[4], mark: 28 },
    row: { height: touch.row, side: 14, gap: space[3], icon: 22, between: space[1] },
    branch: { inset: 24, width: 15, rise: 17, stroke: 1.5, turn: 8, gap: 10 },
  },
  tileCorner: 0.27,
  list: {
    inset: space[5],
    mark: 20,
    todo: 18,
    arc: 15,
    stroke: 1.5,
    gap: space[3],
    fade: space[6],
    rest: space[3],
    row: space[2],
    lines: space[0.5],
    place: space[3],
    tile: 28,
    card: 168,
    line: 20,
    meta: space[2],
  },
  thread: {
    clear: 96,
    fade: { head: { height: 88, turn: 0.55 }, foot: { height: 104, turn: 0.5 } },
    bubble: { x: 16, y: 11, share: 84 },
    under: {
      height: 24,
      gap: 3,
      hook: { width: 12, height: 11.5, stroke: 1.6, gap: 7, inset: 15 },
    },
    prose: { inset: 4, paragraphs: 10 },
    slip: {
      pad: space[2],
      head: { side: space[2], top: 6, gap: space[1], below: space[3], dot: 6, mark: space[2] },
      tile: { height: touch.sheet, x: space[3], y: 10, gap: space[1], short: 14 },
      closed: { x: space[2], y: space[1], gap: space[0.5], mark: space[3] },
      sending: 0.5,
    },
    card: {
      widest: 348,
      pad: 7,
      trailing: 12,
      gap: 12,
      picture: { width: 66, height: 50, glyph: 20 },
      page: { x: 9, y: 8, gap: 5, bar: 5, line: 4, widths: [30, 48, 36, 48, 28] },
      chevron: 16,
    },
    quote: { bar: 2, line: 18, gap: space[2], strip: 28, room: 28 + space[2] },
    field: {
      height: 52,
      leading: 7,
      trailing: 6,
      edge: 6,
      button: touch.inner,
      between: 2,
      after: 3,
      text: 9,
      lines: 6,
      stop: 11,
      glyph: 17,
    },
    workLine: {
      height: 36,
      leading: 10,
      trailing: 13,
      gap: 9,
      above: 8,
      arc: 15,
      stroke: 1.6,
      rule: { width: 1, height: 16 },
      dot: 6,
      dots: 4,
      count: 3,
    },
    done: 20,
  },
  tasks: {
    sign: 22,
    top: { open: space[5], cover: space[6] },
    fade: { top: 18, clear: 26, faint: 23, solid: 9 },
    end: 34,
    row: { top: 11, side: 13, bottom: space[3], gap: space[3], trailing: 10, sign: 1 },
    earlier: { top: 18, bottom: 6 },
    workers: { dot: 6, gap: space[1], count: 3, most: 6 },
    field: { height: 52, trailing: 6, gap: space[0.5] },
  },
  chat: {
    gutter: gutters.dock,
    gap: gaps.chat,
    head: 104,
    foot: 26,
    bubble: { x: space[4], y: 11, mine: { share: 0.84, most: 420 }, chex: { free: 34, most: 520 } },
    under: { height: 24, gap: 3, hook: { width: 13, height: 13, before: 7, edge: 15 } },
    pointer: {
      height: 18,
      above: 6,
      inset: 33,
      gap: 6,
      glyph: 14,
      dot: 6,
      arc: 11,
      reach: { above: 9, below: 5 },
      hook: { inset: 18, top: 7, width: 10, height: 13, stroke: 1.6, turn: 6.8 },
    },
    chip: { height: 32, side: space[3], gap: space[2] },
    orb: { top: space[3], size: 30, light: { x: 0.34, y: 0.27 }, reach: 29.5 },
  },
  readable: 640,
  picture: { card: 300, turn: 440, line: 96 },
  badge: { size: 20, dot: 8 },
  drawer: {
    top: 36,
    under: 68,
    width: 653,
    narrow: 480,
    clear: 14,
    foot: space[10],
    head: { top: space[6], bottom: space[3], title: space[1] },
    lead: { top: space[1], updated: 6, code: 14.6 },
    section: { above: 22, below: 18 },
    bar: { height: 4, gap: 3, above: space[3], below: 6 },
    row: { pad: 7, gap: space[3], lines: 1, mark: 20, line: 22 },
    mark: { disc: 19, next: 17, ring: 15, dot: 7, stroke: 1.5 },
    join: { mark: { top: 31, bottom: -5 }, dot: { top: 24, bottom: -6 } },
    thumb: { width: 46, height: 58, gap: 14 },
    activity: {
      gap: 10,
      above: space[4],
      below: space[3],
      tool: 40,
      x: 13,
      y: 11,
      rows: 5,
      shown: 6,
    },
  },
} as const;

export const radius = {
  screen: 46,
  sheet: 38,
  drawer: 36,
  group: 26,
  capsule: 24,
  row: 22,
  bubble: 20,
  card: 18,
  block: 14,
  preview: 11,
  thumb: 7,
  segment: 2,
  field: metrics.field / 2,
  inner: 12,
  stop: 3,
  line: 2,
  option: metrics.pill.regular / 2,
  mark: 6,
  media: 18,
  waiting: 12,
} as const;

export const breakpoint = { beside: 600, besideShort: 540, page: 320 } as const;

export const calls = {
  orb: { size: 156, bar: 36, lift: 7, captioned: 84, drawn: 0.75 },
  halo: { size: 284, alpha: ["4D", "17", "00"], stops: ["0%", "55%", "100%"] },
  ring: { size: 178, width: 1.5, alpha: "4D" },
  muted: { saturation: 0.25, brightness: 0.86 },
  dot: 7,
  caption: { width: 300, under: 34, gap: space[2] },
  notes: { gap: space[2], above: space[4] },
  foot: { cover: 42, open: 34, fold: 23, bar: space[6] },
  controls: { gap: space[3], end: space[1], endSide: 28, rise: 40, lift: space[3] },
  bar: { leading: 9, trailing: space[2], gap: space[2], orb: 11, endSide: space[5] },
  header: { top: space[4], lines: 80, gap: space[2] },
  history: {
    width: 304,
    open: 340,
    edge: 22,
    top: 10,
    foot: space[6],
    side: space[2],
    row: { top: 9, bottom: 10, side: 13, gap: 1, time: 10, live: 7 },
    group: { top: space[4], bottom: space[1] },
  },
  again: { leading: 14, trailing: 18, gap: space[2], glyph: 18 },
  symbol: { call: 30 },
  shadow: {
    call: { color: "#00000073", y: 14, blur: 28, spread: -10 },
    end: { color: "#E5484DCC", y: 12, blur: 24, spread: -12 },
  },
  settings: {
    top: 44,
    scale: 0.985,
    orb: { cover: 108, roomy: 172, around: 26 },
    swatch: { size: 28, row: 60, ring: 2, off: 4.5, pressed: 0.88 },
    dot: { size: 7, picked: 8 },
    hear: { width: 132, height: 84, bar: 4, gap: 5, bars: [12, 22, 31, 40, 31, 22, 12], room: 232 },
  },
  short: 540,
} as const;
