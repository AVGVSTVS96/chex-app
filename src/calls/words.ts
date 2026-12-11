import type { Call } from "@/call/call";
import { callDetails, callLength, callTime, clock, ENDINGS, timeOfDay } from "@/live/calls";
import type { CallId, CallSummary } from "@/live/calls";
import type { TranscriptEntry } from "@/live/types";

export interface Caption {
  turn: string | undefined;
  you: string | undefined;
  chex: string | undefined;
}

// WHY: under the orb there's room for one exchange: what chex is saying and what it answers, or what you just said while it hasn't answered yet.
export const captionOf = (entries: TranscriptEntry[]): Caption => {
  const said = entries.filter(({ text }) => text.trim() !== "");
  const last = said.at(-1);

  if (!last) {
    return { turn: undefined, you: undefined, chex: undefined };
  }

  if (last.role === "user") {
    return { turn: last.id, you: last.text.trim(), chex: undefined };
  }

  return {
    turn: last.id,
    you: said.findLast(({ role }) => role === "user")?.text.trim(),
    chex: last.text.trim(),
  };
};

export const secondsOf = (call: Call, now: Date) => {
  if (call.kind === "here") {
    return call.seconds;
  }

  return call.kind === "elsewhere"
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(call.record.started)) / 1000))
    : 0;
};

const PHASES = {
  connecting: "Connecting",
  reconnecting: "Reconnecting",
  ending: "Ending",
  live: undefined,
};

export interface Time {
  time: string;
  phase: string | undefined;
  muted: boolean;
}

export const timeOf = (call: Exclude<Call, { kind: "none" }>, now: Date): Time => ({
  time: clock(secondsOf(call, now) * 1000),
  phase: PHASES[call.phase],
  muted: call.kind === "here" && call.mic.muted,
});

const tasksOf = (count = 0) => {
  if (count === 0) {
    return "";
  }

  return count === 1 ? "1 task" : `${count} tasks`;
};

export const liveMeta = (started: string | undefined, tasks: number | undefined) =>
  [started === undefined ? undefined : `Since ${timeOfDay(started)}`, tasksOf(tasks)]
    .filter(Boolean)
    .join(" · ");

export const liveRow = (tasks: number | undefined) =>
  ["Live", tasksOf(tasks)].filter(Boolean).join(" · ");

export const pastMeta = (call: CallSummary, now = new Date()) => {
  const ending = call.end && ENDINGS[call.end];

  return {
    text: [callTime(call.started, now), callDetails(call) || callLength(call.seconds)].join(" · "),
    ending: ending?.short,
    bad: ending?.bad === true,
  };
};

export interface Shown {
  kind: "live" | "past";
  id: CallId | undefined;
}

// WHY: where the call and its words share the screen, the words' page is never empty: the live call's, the call picked from history, or before a call the newest one.
export const shownOf = (
  viewing: CallId | "live" | null,
  {
    both,
    on,
    live,
    newest,
  }: { both: boolean; on: boolean; live: CallId | undefined; newest: CallId | undefined },
): Shown | undefined => {
  if (viewing !== null && viewing !== "live" && viewing !== live) {
    return { kind: "past", id: viewing };
  }

  if (on && (both || viewing !== null)) {
    return { kind: "live", id: live };
  }

  if (!on && both && newest !== undefined) {
    return { kind: "past", id: newest };
  }

  return undefined;
};
