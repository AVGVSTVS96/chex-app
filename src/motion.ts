import { Animation } from "@expo/ui/swift-ui/modifiers";
import { Easing } from "react-native-reanimated";

import { metrics } from "@/ui/tokens";

const TEMPO = 1.1;
const ms = (duration: number) => Math.round(duration / TEMPO);

export const motion = {
  glide: { ease: 18 * TEMPO, snap: 60 * TEMPO },
  reduced: { duration: ms(200) },
  wake: { dampingRatio: 0.45, duration: ms(700) },
  settle: { easing: Easing.inOut(Easing.quad), connecting: ms(450), asleep: ms(900) },
  breath: { duration: 2600, easing: Easing.inOut(Easing.sin), out: ms(400) },
  reaction: { dampingRatio: 0.55, duration: ms(220) },
  tone: { dampingRatio: 1, duration: ms(220) },
  caption: { warm: ms(120), settled: ms(240) },
  agent: { step: ms(250), hold: 2400, rise: 6 },
  toolbar: ms(220),
  drawer: { mass: 1, stiffness: 380, damping: 39 },
  row: { mass: 1, stiffness: 420, damping: 41 },
  rowOut: ms(220),
  page: Animation.smooth({ duration: ms(400) / 1000 }),
  list: Animation.smooth({ duration: ms(380) / 1000 }),
  press: {
    glass: { duration: 320, curve: [0.3, 1.5, 0.5, 1], scale: 1.06, capsule: 1.03, workLine: 1.04 },
    prominent: { duration: 300, curve: [0.3, 1.7, 0.5, 1], send: 1.1, call: 1.08 },
    row: { duration: 120, scale: 0.975, answer: 0.97 },
  },
  swipe: {
    threshold: 64,
    resistance: 0.25,
    driftY: 0.25,
    maxDriftY: 28,
    tiltDeg: 2.5,
    blur: 12,
    spring: { duration: ms(380), bounce: 0.2 },
  },
  pageIn: { duration: 360, curve: [0.2, 0.8, 0.2, 1], slide: 28 },
  sheet: {
    duration: 540,
    curve: [0.32, 0.72, 0, 1],
    scrim: 420,
    history: 500,
    letGo: { drawer: 0.38, history: 0.4 },
    resist: 14,
  },
  message: {
    duration: 400,
    curve: [0.2, 0.8, 0.2, 1],
    rise: 10,
    workLine: { duration: 500, curve: [0.3, 1.4, 0.5, 1], rise: 8, scale: 0.92 },
  },
  work: {
    breathe: { duration: 1800, opacity: 0.4, stagger: 600 },
    spin: 950,
    swap: { duration: 500, every: 3400, rise: 4 },
    ring: 600,
  },
  call: {
    float: { duration: 7000, rise: 6 },
    talk: { duration: 1700, scale: 1.05 },
    ring: { duration: 2600, scale: 1.5 },
    word: { duration: 450, stagger: 70, rise: 5, blur: 5 },
  },
  sidebar: {
    share: metrics.sidebar.share,
    most: metrics.sidebar.most,
    edge: 32,
    parallax: 0.23,
    parallaxEnd: 0.62,
    resist: 0.15,
    open: { duration: 380, bounce: 0 },
    close: { duration: 340, bounce: 0 },
    letGo: { open: 0.4, close: 0.6, speed: 450 },
    reveal: { duration: 260, soft: 0.35 },
    shadow: { width: 16, opacity: 0.18 },
  },
  settings: {
    switch: { duration: 340, curve: [0.3, 1.35, 0.45, 1] },
    menu: { duration: 420, curve: [0.3, 1.4, 0.45, 1], scale: 0.6 },
    voicePage: 500,
  },
} as const;

export const heard = (amount: number, size: number, level: number, pitch: number, tone: number) => {
  "worklet";

  return [
    { translateY: -0.4 * amount * size * pitch },
    { scale: 1 + amount * level },
    { scaleX: 1 - 0.3 * amount * tone },
    { scaleY: 1 + 0.3 * amount * tone },
  ];
};

export const rowsKey = (rows: string[]) => {
  let key = 0;

  for (const char of rows.join("\n")) {
    // oxlint-disable-next-line no-bitwise, unicorn/prefer-math-trunc, unicorn/prefer-code-point -- Java's String.hashCode: | 0 wraps to 32 bits, which Math.trunc doesn't, over UTF-16 units
    key = (Math.imul(key, 31) + char.charCodeAt(0)) | 0;
  }

  return key;
};
