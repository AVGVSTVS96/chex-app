import { timeOfDay } from "./calls";
import type { Chat, ChatTurn } from "./tasks";
import { startOfDay } from "./tasks";

export type Entry =
  | { kind: "stamp"; key: string; at: string }
  | { kind: "said"; key: string; turn: ChatTurn };

const GAP = 3_600_000;

export const threadOf = (chat: Chat | undefined): Entry[] => {
  const turns = chat?.turns ?? [];
  const first = (chat?.total ?? 0) - turns.length;
  let last: number | undefined;

  return turns.flatMap((turn, i): Entry[] => {
    const said: Entry = { kind: "said", key: `turn ${first + i}`, turn };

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

export const listed = <Row extends { line: string; agents: unknown[]; state: string }>(
  rows: Row[],
) => rows.filter((row) => row.line !== "" || row.agents.length > 0 || row.state !== "idle");
