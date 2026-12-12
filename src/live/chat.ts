import type { ChannelId } from "./channels";
import type { Picked } from "./media";
import type { ChatTurn, ReplyTarget, WorkId } from "./tasks";

export interface Sent {
  id: ChannelId | WorkId;
  key: string;
  text: string;
  media: Picked[];
  settles?: { ask: string; choices: string[] | null };
  replyTo?: ReplyTarget;
  failed?: { why: string; again: boolean };
}

export const quoteOf = (turn: ChatTurn): ReplyTarget | undefined =>
  turn.id === undefined || turn.task !== undefined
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
