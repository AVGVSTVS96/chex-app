import { timeOfDay } from "./calls";
import type { Channel } from "./channels";
import { said } from "./chat";
import type { Sending } from "./chat";
import type { Chat, ChatTurn } from "./tasks";
import { dayLabel } from "./thread";

export type Posted = Omit<Sending, "id">;

export type Line =
  | { kind: "stamp"; key: string; at: string }
  | { kind: "hex"; key: string; text: string; linked: Channel[] }
  | { kind: "mine"; key: string; text: string; under?: string; forwarded?: boolean; sent?: Posted };

// oxlint-disable-next-line prefer-named-capture-group -- Babel's wrapper for named groups on Hermes loses them in matchAll, so a link's thread was never found
const LINK = /\[([^\]]*)\]\(chex:\/\/channel\/(ch_[^\s)]+)\)/gu;

export const pointersIn = (text: string, channels: Channel[]) => {
  const ids = [...new Set([...text.matchAll(LINK)].flatMap((link) => link[2] ?? []))];

  return {
    text: text.replaceAll(LINK, "$1"),
    linked: ids.flatMap(
      (id) => channels.find((channel) => channel.id === id && channel.kind === "channel") ?? [],
    ),
  };
};

export type Sign = "needs" | "failed" | "working";

export const signOf = ({ live }: Channel): Sign | undefined => {
  if (live?.state === "needs") {
    return "needs";
  }

  if (live?.failed === true) {
    return "failed";
  }

  return live?.state === "working" || live?.running === true ? "working" : undefined;
};

export const SIGN_WORDS: Record<Sign, string> = {
  needs: "needs input",
  failed: "stopped",
  working: "working",
};

const mine = (turn: ChatTurn, key: string): Line => {
  const one = said(turn);
  const line: Line = { kind: "mine", key, text: one.text };

  if (turn.via?.forwarded === true) {
    return { ...line, under: `Forwarded from ${turn.via.name}`, forwarded: true };
  }

  return one.kind === "event" ? { ...line, under: one.label } : line;
};

const STAMP_AFTER = 3_600_000;

export const linesOf = (chat: Chat | undefined, channels: Channel[], sending: Posted[]): Line[] => {
  const turns = chat?.turns ?? [];
  const first = (chat?.total ?? 0) - turns.length;
  const lines: Line[] = [];
  let heard = 0;

  for (const [i, turn] of turns.entries()) {
    const key = `turn ${first + i}`;
    const at = turn.at === undefined || turn.at === "" ? 0 : Date.parse(turn.at);

    if (turn.at !== undefined && at - heard >= STAMP_AFTER) {
      lines.push({ kind: "stamp", key: `stamp ${key}`, at: turn.at });
    }

    heard = at || heard;
    lines.push(
      turn.from === "hex"
        ? { kind: "hex", key, ...pointersIn(turn.text, channels) }
        : mine(turn, key),
    );
  }

  return [
    ...lines,
    ...sending.map((sent): Line => ({ kind: "mine", key: sent.key, text: sent.text, sent })),
  ];
};

export const stampOf = (at: string, now = new Date()) => `${dayLabel(at, now)} ${timeOfDay(at)}`;

export const sentNote = ({ failed }: Posted) => {
  if (!failed) {
    return "Sending";
  }

  return failed.again ? "Not sent · Tap to try again" : failed.why;
};
