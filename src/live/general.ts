import type { Channel } from "./channels";
import { said } from "./chat";
import type { Sent } from "./chat";
import type { Chat, ChatTurn } from "./tasks";
import { asksIn } from "./thread";
import type { Asked } from "./thread";
import { WorkId } from "./work";

export type Posted = Sent;

export type PointerTarget = Channel | { id: WorkId; name: string };

export type Line =
  | { kind: "stamp"; key: string; at: string }
  | { kind: "chex"; key: string; turn: ChatTurn; text: string; linked: PointerTarget[] }
  | ({ kind: "ask"; key: string } & Asked)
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

const mine = (turn: ChatTurn, key: string): Line => {
  const one = said(turn);
  const line: Line = { kind: "mine", key, turn, text: one.text };

  if (turn.via?.forwarded === true) {
    return { ...line, under: `Forwarded from ${turn.via.name}`, forwarded: true };
  }

  return one.kind === "event" ? { ...line, under: one.label } : line;
};

const STAMP_AFTER = 3_600_000;

export const linesOf = (chat: Chat | undefined, channels: Channel[], sending: Posted[]): Line[] => {
  const turns = chat?.turns ?? [];
  const first = (chat?.total ?? 0) - turns.length;
  const { echoes, asked } = asksIn(turns, sending);
  const lines: Line[] = [];
  let heard = 0;

  for (const [i, turn] of turns.entries()) {
    if (echoes(turn)) {
      continue;
    }

    const key = `turn ${first + i}`;
    const at = turn.at === undefined || turn.at === "" ? 0 : Date.parse(turn.at);

    if (turn.at !== undefined && at - heard >= STAMP_AFTER) {
      lines.push({ kind: "stamp", key: `stamp ${key}`, at: turn.at });
    }

    heard = at || heard;

    if (turn.ask) {
      lines.push({ kind: "ask", key, ...asked(turn, turn.ask) });
    } else if (turn.from === "chex") {
      lines.push({ kind: "chex", key, turn, ...pointersIn(turn.text, channels, turn.task) });
    } else {
      lines.push(mine(turn, key));
    }
  }

  return [
    ...lines,
    ...sending.flatMap((sent): Line[] =>
      sent.settles ? [] : [{ kind: "mine", key: sent.key, text: sent.text, sent }],
    ),
  ];
};

export const sentNote = ({ failed }: Posted) => {
  if (!failed) {
    return "Sending";
  }

  return failed.again ? "Not sent · Tap to try again" : failed.why;
};
