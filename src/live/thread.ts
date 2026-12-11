import { timeOfDay } from "./calls";
import type { ChannelId } from "./channels";
import type { Sending } from "./chat";
import type { AskTurn, Chat, ChatTurn } from "./tasks";
import { startOfDay } from "./tasks";

type Sent = Sending<ChannelId>;

export interface Asked {
  turn: ChatTurn;
  ask: AskTurn;
  count?: { index: number; total: number };
  sent?: Sent;
}

export type Entry =
  | { kind: "stamp"; key: string; at: string }
  | { kind: "said"; key: string; turn: ChatTurn }
  | ({ kind: "ask"; key: string } & Asked);

export const asksIn = (turns: ChatTurn[], sending: Sent[]) => {
  const asks = turns.flatMap((turn) => turn.ask ?? []);
  const open = asks.filter((ask) => ask.state === "open");

  return {
    // WHY: an answer by options comes back as a "me" turn too, which the answered card already says.
    echoes: (turn: ChatTurn) =>
      turn.from === "me" &&
      asks.some((ask) => ask.id === turn.replyTo?.id && ask.choices?.join(", ") === turn.text),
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

  return turns.flatMap((turn, i): Entry[] => {
    if (echoes(turn)) {
      return [];
    }

    const key = `turn ${first + i}`;

    const said: Entry = turn.ask
      ? { kind: "ask", key, ...asked(turn, turn.ask) }
      : { kind: "said", key, turn };

    if (turn.at === undefined || turn.at === "") {
      return [said];
    }

    const at = Date.parse(turn.at);
    const gapped = last === undefined || at - last >= GAP;
    last = at;

    return gapped ? [{ kind: "stamp", key: `stamp ${first + i}`, at: turn.at }, said] : [said];
  });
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
