import type { ChannelId } from "./channels";
import type { Picked } from "./media";
import type { ChatTurn, ReplyTarget, SessionId, WorkId } from "./tasks";

export interface Conversation {
  id: ChannelId | WorkId;
  session: SessionId;
  run?: number;
}

export type Answer = { choices: string[] } | { text: string };

export interface Sent extends Conversation {
  key: string;
  text: string;
  media: Picked[];
  settles?: { ask: string; answer: Answer | null; version?: number | undefined };
  fresh?: boolean;
  replyTo?: ReplyTarget;
  failed?: { why: string; again: boolean };
}

export const quoteOf = (turn: ChatTurn): ReplyTarget | undefined =>
  turn.id === undefined || turn.ask?.state === "expired" || turn.ask?.state === "closed"
    ? undefined
    : {
        id: turn.id,
        from: turn.from,
        text:
          (turn.ask?.question ?? turn.text).replaceAll(/\s+/gu, " ").trim() ||
          (turn.media ?? []).map(({ kind }) => (kind === "photo" ? "Photo" : "Video")).join(", ") ||
          (turn.files ?? []).map(({ name }) => name).join(", "),
        ...(turn.media && { media: turn.media }),
      };

export const freshRequest = (text: string, media: Picked[], quote?: ReplyTarget) =>
  !quote && !media.length && /^\/new(?:\s|$)/u.test(text) ? text.slice(4).trim() : undefined;

export const deliveryNote = (turn: ChatTurn) => {
  if (turn.uncertain === true) {
    return "Delivery uncertain";
  }

  return turn.cancelled === true ? "Cancelled before delivery" : undefined;
};

export const newKey = () =>
  `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type Said =
  | { kind: "me" | "chex"; text: string }
  | { kind: "routed"; label: string; text: string }
  | { kind: "event"; label: string; text: string };

const EVENT = /^\((?<label>[^()\n]+)\)\s*(?<text>[\s\S]*)$/u;

export const said = (turn: ChatTurn, words = turn.text): Said => {
  const { from, via } = turn;

  // WHY: A message from elsewhere is input to this session, whoever wrote it.
  if (via) {
    return {
      kind: "routed",
      text: words,
      label: `${via.forwarded ? "Forwarded from" : "From"} ${via.name}`,
    };
  }

  const event =
    from === "me" && turn.key?.startsWith("app:") !== true && (turn.media?.length ?? 0) === 0
      ? EVENT.exec(words)?.groups
      : undefined;

  const { label, text = "" } = event ?? {};

  if (label === undefined) {
    return { kind: from, text: words };
  }

  if (label === "voice message") {
    return { kind: "me", text };
  }

  return { kind: "event", label: label.slice(0, 1).toUpperCase() + label.slice(1), text };
};
