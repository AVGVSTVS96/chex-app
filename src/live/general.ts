import type { Channel } from "./channels";
import type { Sent } from "./chat";
import type { Chat, ChatTurn } from "./tasks";
import { threadOf } from "./thread";
import type { Entry } from "./thread";
import { WorkId } from "./work";

export type Posted = Sent;

export type PointerTarget = Channel | { id: WorkId; name: string };

export type Line =
  | Exclude<Entry, { kind: "said" }>
  | { kind: "said"; key: string; turn: ChatTurn; text: string; linked: PointerTarget[] }
  | { kind: "sending"; key: string; sent: Posted };

// oxlint-disable-next-line prefer-named-capture-group -- Babel's wrapper for named groups on Hermes loses them in matchAll, so a link's thread was never found
const LINK = /\[([^\]]*)\]\(chex:\/\/(?:channel\/(ch_[^\s)]+)|task\/(tk_[^\s)]+))\)/gu;

export const pointersIn = (text: string, channels: Channel[], task?: ChatTurn["task"]) => {
  const links = new Map<string, PointerTarget>();

  for (const [, label, id, work] of text.matchAll(LINK)) {
    if (work === undefined) {
      const channel = channels.find((one) => one.id === id && one.kind === "channel");

      if (channel?.migratedTaskId) {
        links.set(channel.migratedTaskId, { id: channel.migratedTaskId, name: channel.name });
      } else if (channel) {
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

  const { turn } = entry;

  const content =
    turn.from === "chex"
      ? pointersIn(turn.text, channels, turn.task)
      : { text: turn.text, linked: [] };

  return { ...entry, ...content };
};

export const linesOf = (chat: Chat | undefined, channels: Channel[], sending: Posted[]): Line[] => [
  ...threadOf(chat, sending).map((entry) => lineOf(entry, channels)),
  ...sending.flatMap((sent): Line[] =>
    sent.settles ? [] : [{ kind: "sending", key: sent.key, sent }],
  ),
];
