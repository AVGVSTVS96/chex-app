import { newKey } from "./chat";
import type { Sent } from "./chat";
import type { Chat } from "./tasks";

type Message = Omit<Sent, "key" | "failed">;

type Post = (sent: Sent, signal: AbortSignal) => Promise<Sent["failed"]>;

const empty: Sent[] = [];

export const startingFresh = (items: Sent[]) =>
  items.some((sent) => sent.fresh === true && !sent.failed);

// WHY: a send outlives the screen that started it. Only receipts and settled asks prove delivery, since different messages can have identical text.
export const createOutbox = (post: Post) => {
  const pending = new Map<string, Sent[]>();
  const attempts = new WeakMap<Sent, AbortController>();
  const listeners = new Set<() => void>();

  const read = (scope: string | null) => (scope === null ? empty : (pending.get(scope) ?? empty));

  const publish = (scope: string, next: Sent[]) => {
    if (next.length) {
      pending.set(scope, next);
    } else {
      pending.delete(scope);
    }

    for (const hear of listeners) {
      hear();
    }
  };

  const deliver = async (scope: string, sent: Sent) => {
    const attempt = new AbortController();
    attempts.set(sent, attempt);
    const failed = await post(sent, attempt.signal);
    attempts.delete(sent);
    const now = read(scope);

    // WHY: a successful answer can beat the next poll. Keep its card settled until that poll catches up.
    if (sent.settles && !failed) {
      return;
    }

    if (now.includes(sent)) {
      publish(
        scope,
        failed
          ? now.map((item) => (item === sent ? { ...sent, failed } : item))
          : now.filter((item) => item !== sent),
      );
    }
  };

  const retire = (sent: Sent): Sent[] => {
    attempts.get(sent)?.abort();

    // WHY: a POST may already have landed. A receipt still replaces this note, but retry must never wake a stopped chat.
    return sent.settles ? [] : [{ ...sent, failed: { why: "Delivery unconfirmed", again: false } }];
  };

  const cancel = (scope: string) => {
    const now = read(scope);

    if (now.length) {
      publish(scope, now.flatMap(retire));
    }
  };

  return {
    read,
    cancel,
    subscribe: (hear: () => void) => {
      listeners.add(hear);

      return () => {
        listeners.delete(hear);
      };
    },
    send: async (scope: string, message: Message) => {
      if (startingFresh(read(scope))) {
        return;
      }

      if (message.fresh === true) {
        cancel(scope);
      }

      const { settles } = message;
      const now = read(scope);

      if (settles && now.some((item) => item.settles?.ask === settles.ask)) {
        return;
      }

      const sent = { ...message, key: newKey() };
      publish(scope, [...now, sent]);
      await deliver(scope, sent);
    },
    retry: async (scope: string, sent: Sent) => {
      const { failed, ...again } = sent;
      const now = read(scope);

      if (failed?.again === true && now.includes(sent)) {
        publish(
          scope,
          now.map((item) => (item === sent ? again : item)),
        );
        await deliver(scope, again);
      }
    },
    reconcile: (scope: string, chat: Chat) => {
      const now = read(scope);

      const left = now.filter(({ key, settles, fresh }) => {
        if (settles) {
          const question = chat.turns.find(({ ask }) => ask?.id === settles.ask)?.ask;

          // WHY: Workers reporting a run keep every open question, even outside recent history.
          return question
            ? question.state === "open"
            : chat.run === undefined ||
                settles.version === undefined ||
                chat.version <= settles.version;
        }

        const receipt = fresh === true ? `app:new:${key}` : `app:${key}`;

        return (
          !chat.waiting.some((item) => item.key === receipt) &&
          !chat.turns.some((turn) => turn.key === receipt)
        );
      });

      // WHY: another device may have stopped this conversation while we were offline.
      const next = left.flatMap((sent) =>
        (sent.run ?? 0) < (chat.run ?? 0) && sent.failed?.again !== false ? retire(sent) : [sent],
      );

      if (next.length !== now.length || next.some((sent, i) => sent !== now[i])) {
        publish(scope, next);
      }
    },
  };
};
