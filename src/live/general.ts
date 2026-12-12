import type { Channel } from "./channels";
import { said } from "./chat";
import type { Sent } from "./chat";
import type { Chat, ChatTurn } from "./tasks";
import { threadOf } from "./thread";
import type { Entry } from "./thread";
import { WorkId } from "./work";

export type Posted = Sent;

export type PointerTarget = Channel | { id: WorkId; name: string };

export type Line =
  | Exclude<Entry, { kind: "said" }>
  | { kind: "chex"; key: string; turn: ChatTurn; text: string; linked: PointerTarget[] }
  | {
      kind: "mine";
      key: string;
      turn?: ChatTurn;
      text: string;
      under?: string;
      forwarded?: boolean;
      sent?: Posted;
    };

// oxlint-disable-next-line prefer-named-capture-group -- Babel's wrapper for named groups on Hermes loses them in matchAll, so a link's thread was never found
const LINK = /\[([^\]]*)\]\(chex:\/\/(?:channel\/(ch_[^\s)]+)|task\/(tk_[^\s)]+))\)/gu;

export const pointersIn = (text: string, channels: Channel[], task?: ChatTurn["task"]) => {
  const links = new Map<string, PointerTarget>();

  for (const [, label, id, work] of text.matchAll(LINK)) {
    if (work === undefined) {
      const channel = channels.find((one) => one.id === id && one.kind === "channel");

      if (channel) {
        links.set(channel.id, channel);
      }
    } else {
      links.set(work, {
        id: WorkId.parse(work),
        name: label === "" || label === undefined ? "Task" : label,
      });
    }
  }

  if (task && !links.has(task.id)) {
    links.set(task.id, { id: task.id, name: "View task" });
  }

  return { text: text.replaceAll(LINK, "$1"), linked: [...links.values()] };
};

const lineOf = (entry: Entry, channels: Channel[]): Line => {
  if (entry.kind !== "said") {
    return entry;
  }

  const { turn, key } = entry;
  const one = said(turn);

  if (one.kind === "chex") {
    return { kind: "chex", key, turn, ...pointersIn(one.text, channels, turn.task) };
  }

  const line: Line = { kind: "mine", key, turn, text: one.text };

  if (turn.via?.forwarded === true) {
    return { ...line, under: `Forwarded from ${turn.via.name}`, forwarded: true };
  }

  return one.kind === "event" ? { ...line, under: one.label } : line;
};

export const linesOf = (chat: Chat | undefined, channels: Channel[], sending: Posted[]): Line[] => [
  ...threadOf(chat, sending).map((entry) => lineOf(entry, channels)),
  ...sending.flatMap((sent): Line[] =>
    sent.settles ? [] : [{ kind: "mine", key: sent.key, text: sent.text, sent }],
  ),
];

export const sentNote = ({ failed }: Posted) => {
  if (!failed) {
    return "Sending";
  }

  return failed.again ? "Not sent · Tap to try again" : failed.why;
};
