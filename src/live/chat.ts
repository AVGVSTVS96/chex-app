import type { ChannelId } from "./channels";
import type { Picked } from "./media";
import type { ChatTurn, ReplyTarget, TaskId, WorkId } from "./tasks";

export interface Conversation {
  id: ChannelId | WorkId;
  session: TaskId;
}

export interface Sent extends Conversation {
  key: string;
  text: string;
  media: Picked[];
  settles?: { ask: string; choices: string[] | null };
  replyTo?: ReplyTarget;
  failed?: { why: string; again: boolean };
}

// WHY: Handoffs arrive as "me" in the recipient's inbox. Only forwards carry the user's words.
const speaker = (turn: ChatTurn) => (turn.via?.forwarded === false ? "chex" : turn.from);

export const quoteOf = (turn: ChatTurn): ReplyTarget | undefined =>
  turn.id === undefined ||
  (turn.readOnly === true && !turn.id.startsWith("history:")) ||
  turn.ask?.state === "expired" ||
  turn.ask?.state === "closed"
    ? undefined
    : {
        id: turn.id,
        from: speaker(turn),
        text: (turn.ask?.question ?? turn.text).replaceAll(/\s+/gu, " ").trim(),
      };

export const newKey = () =>
  `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type Said =
  | { kind: "me" | "chex"; text: string }
  | { kind: "event"; label: string; text: string };

const EVENT = /^\((?<label>[^()\n]+)\)\s*(?<text>[\s\S]*)$/u;

export const said = (turn: ChatTurn): Said => {
  const from = speaker(turn);
  const event = from === "me" ? EVENT.exec(turn.text)?.groups : undefined;
  const { label, text = "" } = event ?? {};

  if (label === undefined) {
    return { kind: from, text: turn.text };
  }

  if (label === "voice message") {
    return { kind: "me", text };
  }

  return { kind: "event", label: label.slice(0, 1).toUpperCase() + label.slice(1), text };
};
