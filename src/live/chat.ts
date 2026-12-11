import type { Picked } from "./media";
import type { Chat, ChatTurn, ReplyTarget, TaskId } from "./tasks";

export interface Sending<Id = TaskId> {
  id: Id;
  key: string;
  text: string;
  media: Picked[];
  total: number;
  settles?: { ask: string; choices: string[] | null };
  replyTo?: ReplyTarget;
  failed?: { why: string; again: boolean };
}

const echoed = <Id>(chat: Chat, sent: Omit<Sending<Id>, "id">) =>
  chat.waiting.some(({ key }) => key.endsWith(`:${sent.key}`)) ||
  chat.turns
    .slice(Math.max(0, sent.total - (chat.total - chat.turns.length)))
    .some(
      (turn) =>
        turn.from === "me" &&
        turn.text === sent.text &&
        (turn.media?.length ?? 0) === sent.media.length,
    );

export const arrived = <Id>(chat: Chat, sent: Omit<Sending<Id>, "id">) => {
  const asked = chat.turns.find((turn) => turn.ask?.id === sent.settles?.ask)?.ask;

  return asked ? asked.state !== "open" : echoed(chat, sent);
};

export const quoteOf = (turn: ChatTurn): ReplyTarget | undefined =>
  turn.id === undefined
    ? undefined
    : {
        id: turn.id,
        from: turn.from,
        text: (turn.ask?.question ?? turn.text).replaceAll(/\s+/gu, " ").trim(),
      };

export const newKey = () =>
  `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type Said =
  | { kind: "me" | "chex"; text: string }
  | { kind: "event"; label: string; text: string };

const EVENT = /^\((?<label>[^()\n]+)\)\s*(?<text>[\s\S]*)$/u;

export const said = (turn: ChatTurn): Said => {
  const event = turn.from === "me" ? EVENT.exec(turn.text)?.groups : undefined;
  const { label, text = "" } = event ?? {};

  if (label === undefined) {
    return { kind: turn.from, text: turn.text };
  }

  if (label === "voice message") {
    return { kind: "me", text };
  }

  return { kind: "event", label: label.slice(0, 1).toUpperCase() + label.slice(1), text };
};
