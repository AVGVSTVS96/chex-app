import { useLayoutEffect, useSyncExternalStore } from "react";

import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { failure } from "@/hooks/use-failures";
import type { Answer, Conversation, Sent } from "@/live/chat";
import type { Picked } from "@/live/media";
import { createOutbox, startingFresh } from "@/live/outbox";
import type { Chat, ReplyTarget } from "@/live/tasks";

export type { Sent } from "@/live/chat";

const outbox = createOutbox(async (sent, signal) => {
  const { key, text, media, settles, replyTo } = sent;

  try {
    if (sent.fresh === true) {
      await chex.chat.fresh(sent, key, text, signal);
    } else if (!settles) {
      await chex.chat.send(sent, text, key, media, replyTo?.id, signal);
    } else if (settles.answer === null) {
      await chex.chat.dismiss(sent, settles.ask, signal);
    } else {
      await chex.chat.answer(sent, key, settles.ask, settles.answer, signal);
    }
  } catch (error) {
    return { why: failure("Not sent", error), again: !(error instanceof RefusedError) };
  }
});

export const cancelSends = outbox.cancel;

export const usePending = (scope: string | null) =>
  useSyncExternalStore(outbox.subscribe, () => outbox.read(scope));

export const useSends = (
  target: Conversation | null,
  chat: Chat | undefined,
  scope: string | null,
) => {
  const pending = usePending(scope);

  useLayoutEffect(() => {
    if (scope !== null && chat) {
      outbox.reconcile(scope, chat);
    }
  }, [scope, chat]);

  const start = (what: Pick<Sent, "text" | "media" | "settles" | "replyTo" | "fresh">) => {
    if (target && scope !== null) {
      void outbox.send(scope, { ...target, ...what });
    }
  };

  const send = (text: string, media: Picked[] = [], replyTo?: ReplyTarget, fresh = false) => {
    start({ text, media, fresh, ...(replyTo && { replyTo }) });
  };

  return {
    pending,
    send: target && !startingFresh(pending) ? send : undefined,
    answer: (ask: string, answer: Answer) => {
      start({
        text: "text" in answer ? answer.text : answer.choices.join(", "),
        media: [],
        settles: { ask, answer, version: chat?.version },
      });
    },
    dismiss: (ask: string) => {
      start({ text: "", media: [], settles: { ask, answer: null, version: chat?.version } });
    },
    retry: (sent: Sent) => {
      if (scope !== null && sent.id === target?.id && sent.session === target.session) {
        void outbox.retry(scope, sent);
      }
    },
  };
};
