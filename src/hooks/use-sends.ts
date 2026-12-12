import { useLayoutEffect, useSyncExternalStore } from "react";

import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { failure } from "@/hooks/use-failures";
import type { Conversation, Sent } from "@/live/chat";
import type { Picked } from "@/live/media";
import { createOutbox, previousFailures } from "@/live/outbox";
import type { Chat, ReplyTarget } from "@/live/tasks";

export type { Sent } from "@/live/chat";

const outbox = createOutbox(async (sent) => {
  const { key, text, media, settles, replyTo } = sent;

  try {
    if (!settles) {
      await chex.chat.send(sent, text, key, media, replyTo?.id);
    } else if (settles.choices) {
      await chex.chat.answer(sent, key, settles.ask, settles.choices);
    } else {
      await chex.chat.dismiss(sent, settles.ask);
    }
  } catch (error) {
    return { why: failure("Not sent", error), again: !(error instanceof RefusedError) };
  }
});

export const useSends = (
  target: Conversation | null,
  chat: Chat | undefined,
  scope: string | null,
  previous: string | null,
) => {
  const pending = useSyncExternalStore(outbox.subscribe, () => outbox.read(scope));
  const before = useSyncExternalStore(outbox.subscribe, () => outbox.read(previous));

  useLayoutEffect(() => {
    if (scope !== null && chat) {
      outbox.reconcile(scope, chat);
    }
  }, [scope, chat]);

  const start = (what: Pick<Sent, "text" | "media" | "settles" | "replyTo">) => {
    if (target && scope !== null) {
      void outbox.send(scope, { ...target, ...what });
    }
  };

  const send = (text: string, media: Picked[] = [], replyTo?: ReplyTarget) => {
    start({ text, media, ...(replyTo && { replyTo }) });
  };

  return {
    pending: before.length ? [...previousFailures(before), ...pending] : pending,
    send: target ? send : undefined,
    answer: (ask: string, choices: string[]) => {
      start({ text: choices.join(", "), media: [], settles: { ask, choices } });
    },
    dismiss: (ask: string) => {
      start({ text: "", media: [], settles: { ask, choices: null } });
    },
    retry: (sent: Sent) => {
      if (scope !== null && sent.id === target?.id && sent.session === target.session) {
        void outbox.retry(scope, sent);
      }
    },
  };
};
