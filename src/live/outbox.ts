import { newKey } from "./chat";
import type { Sent } from "./chat";
import type { Chat } from "./tasks";

type Message = Omit<Sent, "key" | "failed">;

type Post = (sent: Sent) => Promise<Sent["failed"]>;

const empty: Sent[] = [];

// WHY: A failed answer from before /new belongs to the old question, even when its ID is reused.
export const previousFailures = (sent: Sent[]) =>
  sent.flatMap(({ id, session, key, text, media, failed, settles }): Sent[] =>
    failed
      ? [
          {
            id,
            session,
            key,
            media,
            text: settles?.choices === null ? "Dismiss question" : text,
            failed: { why: failed.why, again: false },
          },
        ]
      : [],
  );

// WHY: a send outlives the screen that started it. Only receipts and settled asks prove delivery, since different messages can have identical text.
export const createOutbox = (post: Post) => {
  const pending = new Map<string, Sent[]>();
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
    const failed = await post(sent);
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

  return {
    read,
    subscribe: (hear: () => void) => {
      listeners.add(hear);

      return () => {
        listeners.delete(hear);
      };
    },
    send: async (scope: string, message: Message) => {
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

      const left = now.filter(({ key, settles }) => {
        if (settles) {
          return !chat.turns.some(({ ask }) => ask?.id === settles.ask && ask.state !== "open");
        }

        const receipt = `app:${key}`;

        return (
          !chat.waiting.some((item) => item.key === receipt) &&
          !chat.turns.some((turn) => turn.key === receipt)
        );
      });

      if (left.length !== now.length) {
        publish(scope, left);
      }
    },
  };
};
