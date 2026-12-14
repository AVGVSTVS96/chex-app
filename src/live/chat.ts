import * as z from "zod/mini";

import { ChannelId } from "./channels";
import { Picked } from "./media";
import { ReplyTarget, SessionId, WorkId } from "./tasks";
import type { ChatTurn } from "./tasks";

const Conversation = z.object({
  id: z.union([ChannelId, WorkId]),
  session: SessionId,
  run: z.exactOptional(z.number()),
  work: z.exactOptional(z.number()),
});

export type Conversation = z.infer<typeof Conversation>;

const Answer = z.union([
  z.object({ choices: z.array(z.string()) }),
  z.object({ text: z.string() }),
]);

export type Answer = z.infer<typeof Answer>;

export const Sent = z.object({
  ...Conversation.shape,
  key: z.string(),
  text: z.string(),
  media: z.array(Picked),
  settles: z.exactOptional(
    z.object({ ask: z.string(), answer: z.nullable(Answer), version: z.optional(z.number()) }),
  ),
  fresh: z.exactOptional(z.boolean()),
  freshVersion: z.exactOptional(z.number()),
  answerTo: z.exactOptional(z.string()),
  replyTo: z.exactOptional(ReplyTarget),
  accepted: z.exactOptional(z.literal(true)),
  failed: z.exactOptional(z.object({ why: z.string(), again: z.exactOptional(z.boolean()) })),
});

export type Sent = z.infer<typeof Sent>;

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

export const pendingText = ({ fresh, text }: Sent) => (fresh === true ? `/new ${text}` : text);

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
