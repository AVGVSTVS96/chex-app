import { File } from "expo-file-system";
import { useLayoutEffect, useSyncExternalStore } from "react";

import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { savedOutbox, saveOutbox } from "@/hooks/composer-storage";
import { failure } from "@/hooks/use-failures";
import type { Answer, Conversation, Sent } from "@/live/chat";
import type { Picked } from "@/live/media";
import { createOutbox, receiptKey, startingFresh } from "@/live/outbox";
import { conversationKey } from "@/live/read";
import type { Chat, ReplyTarget } from "@/live/tasks";

export type { Sent } from "@/live/chat";

const outbox = createOutbox(
  async (sent, signal) => {
    const { key, text, media, settles, replyTo } = sent;

    try {
      if (media.some(({ uri }) => !new File(uri).exists)) {
        return { why: "Not sent · Attachment unavailable", again: false };
      }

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
      return error instanceof RefusedError
        ? { why: failure("Not sent", error), again: false }
        : { why: "Delivery unconfirmed" };
    }
  },
  savedOutbox,
  saveOutbox,
);

export const cancelSends = outbox.cancel;

export const discardSend = (sent: Sent) => {
  outbox.discard(conversationKey(sent), sent.key);
};

export const useSending = () => useSyncExternalStore(outbox.subscribe, outbox.sending);

export const usePending = (scope: string | null) =>
  useSyncExternalStore(outbox.subscribe, () => outbox.read(scope));

export const useSends = (
  target: Conversation | null,
  chat: Chat | undefined,
  scope: string | null,
  current: boolean,
) => {
  const pending = usePending(scope);

  useLayoutEffect(() => {
    if (scope !== null && chat) {
      outbox.reconcile(scope, chat, current, null);
    }
  }, [scope, chat, current, pending]);

  const id = target?.id;
  const session = target?.session;

  useLayoutEffect(() => {
    if (!current || scope === null || !chat || session === undefined || id === undefined) {
      return;
    }

    const keys = pending.flatMap((sent) => (sent.failed ? (receiptKey(sent) ?? []) : []));

    if (keys.length === 0) {
      return;
    }

    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const resolve = async () => {
      try {
        const accepted = await chex.chat.receipts({ id, session }, keys, request.signal);

        if (!request.signal.aborted) {
          outbox.reconcile(scope, chat, true, accepted);
        }
      } catch {
        if (!request.signal.aborted) {
          timer = setTimeout(() => {
            void resolve();
          }, 3000);
        }
      }
    };

    void resolve();

    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [scope, id, session, current, chat, pending]);

  const start = (what: Pick<Sent, "text" | "media" | "settles" | "replyTo" | "fresh">) =>
    target !== null &&
    scope !== null &&
    chat?.sends === true &&
    outbox.send(scope, {
      ...target,
      ...what,
      ...(what.fresh === true && { freshVersion: chat.version }),
    }) !== undefined;

  const send = (text: string, media: Picked[] = [], replyTo?: ReplyTarget, fresh = false) =>
    start({ text, media, fresh, ...(replyTo && { replyTo }) });

  return {
    pending,
    send: target && chat?.sends === true && !startingFresh(pending) ? send : undefined,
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
      if (
        scope !== null &&
        chat?.sends === true &&
        (sent.fresh !== true || current) &&
        sent.id === target?.id &&
        sent.session === target.session &&
        sent.run === target.run
      ) {
        void outbox.retry(scope, sent);
      }
    },
  };
};
