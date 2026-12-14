import { timeOfDay } from "./calls";
import type { Sent } from "./chat";
import { linkLabel } from "./sidebar";
import type { AskTurn, Chat, ChatTurn } from "./tasks";
import { startOfDay } from "./tasks";

export interface Asked {
  turn: ChatTurn;
  ask: AskTurn;
  count?: { index: number; total: number };
  sent?: Sent;
}

export type Entry =
  | { kind: "earlier"; key: string }
  | { kind: "stamp"; key: string; text: string }
  | { kind: "said"; key: string; turn: ChatTurn }
  | ({ kind: "ask"; key: string } & Asked);

export interface RevealQuestion {
  visit: number;
  ask?: string | undefined;
}

export const needsAnswer = ({ ask, sent }: Asked) =>
  ask.state === "open" && (!sent || !!sent.failed);

// WHY: the question named by a notice may have been answered since it was sent.
export const openQuestion = (entries: Entry[], requested?: string) => {
  let first: string | undefined;

  for (const entry of entries) {
    if (entry.kind === "ask" && needsAnswer(entry)) {
      if (entry.ask.id === requested) {
        return requested;
      }

      first ??= entry.ask.id;
    }
  }

  return first;
};

const asksIn = (turns: ChatTurn[], sending: Sent[]) => {
  const asks = turns.flatMap((turn) => turn.ask ?? []);
  const open = asks.filter((ask) => ask.state === "open");

  return {
    // WHY: an answer by options comes back as a "me" turn too, which the answered card already says.
    echoes: (turn: ChatTurn) =>
      turn.from === "me" &&
      asks.some(
        (ask) =>
          ask.id === turn.answerTo &&
          ask.choices !== undefined &&
          turn.cancelled !== true &&
          turn.uncertain !== true,
      ),
    asked: (turn: ChatTurn, ask: AskTurn): Asked => {
      const index = open.indexOf(ask);
      const sent = sending.find(({ settles }) => settles?.ask === ask.id);

      return {
        turn,
        ask,
        ...(index !== -1 && { count: { index: index + 1, total: open.length } }),
        ...(sent && { sent }),
      };
    },
  };
};

const GAP = 3_600_000;

export const threadOf = (chat: Chat | undefined, sending: Sent[]): Entry[] => {
  const turns = chat?.turns ?? [];
  const first = (chat?.total ?? 0) - turns.length;
  const { echoes, asked } = asksIn(turns, sending);
  let last: number | undefined;
  const entries: Entry[] = [];

  for (const [i, turn] of turns.entries()) {
    // WHY: chex also returns open questions from before the loaded range.
    if (chat?.before !== undefined && turn.id === chat.before) {
      entries.push({ kind: "earlier", key: `earlier ${turn.id}` });
      last = undefined;
    }

    if (echoes(turn)) {
      continue;
    }

    const key = turn.ask ? `ask ${turn.ask.id}` : `turn ${turn.id ?? first + i}`;

    if (turn.at !== undefined && turn.at !== "") {
      const at = Date.parse(turn.at);

      if (last === undefined || at - last >= GAP) {
        entries.push({ kind: "stamp", key: `stamp ${key}`, text: stampOf(turn.at) });
      }

      last = at;
    }

    entries.push(
      turn.ask ? { kind: "ask", key, ...asked(turn, turn.ask) } : { kind: "said", key, turn },
    );
  }

  return entries;
};

const dayOf = (at: string, now: Date) => {
  const day = startOfDay(new Date(at));
  const today = startOfDay(now);

  if (day === today) {
    return "Today";
  }

  if (day === startOfDay(new Date(today - 1))) {
    return "Yesterday";
  }

  return new Date(at).toLocaleDateString([], { month: "short", day: "numeric" });
};

export const stampOf = (at: string, now = new Date()) => `${dayOf(at, now)} ${timeOfDay(at)}`;

export const askAction = ({ url, expiresAt }: AskTurn, now = new Date()) => {
  const expires = Date.parse(expiresAt ?? "");
  const expired = expires <= now.getTime();
  const label = url === undefined ? undefined : linkLabel(url);

  if (url !== undefined && (label === undefined || expired)) {
    return { note: expired ? "Link expired" : "Link unavailable" };
  }

  const when =
    Number.isFinite(expires) && expiresAt !== undefined ? stampOf(expiresAt, now) : expiresAt;

  return {
    ...(url !== undefined && label !== undefined && { link: { url, label } }),
    ...(when !== undefined && { note: `${expired ? "Expired" : "Expires"} ${when}` }),
  };
};
