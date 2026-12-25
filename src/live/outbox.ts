import { newKey } from "./chat";
import type { Sent } from "./chat";
import type { Chat } from "./tasks";

type Message = Omit<Sent, "key" | "failed" | "accepted" | "answerTo">;

type Post = (sent: Sent, signal: AbortSignal) => Promise<Sent["failed"]>;

export type SavedOutbox = Record<string, Sent[]>;

type Save = (items: SavedOutbox, clearScope?: string) => boolean;

const empty: Sent[] = [];

export const startingFresh = (items: Sent[]) =>
  items.some((sent) => sent.fresh === true && !sent.failed);

// WHY: the app may have exited on either side of a POST. Only a live chat can re-enable retry.
const recover = (sent: Sent): Sent =>
  sent.accepted === true || sent.failed?.again === false
    ? sent
    : { ...sent, failed: { why: "Delivery unconfirmed" } };

const retire = ({ settles, ...sent }: Sent): Sent[] => {
  const failed = { why: "Delivery unconfirmed", again: false };

  if (!settles) {
    return [{ ...sent, failed }];
  }

  // WHY: closing a question elsewhere doesn't confirm the answer typed here.
  return sent.accepted !== true && settles.answer && "text" in settles.answer
    ? [{ ...sent, failed, answerTo: settles.ask }]
    : [];
};

// WHY: retrying an old /new would stop any later work, even work started on another device.
const retireReset = (sent: Sent): Sent =>
  sent.fresh === true && sent.failed && sent.failed.again !== false
    ? { ...sent, failed: { why: "Chat changed · Retry disabled", again: false } }
    : sent;

const closed = (settles: NonNullable<Sent["settles"]>, chat: Chat) => {
  const question = chat.turns.find(({ ask }) => ask?.id === settles.ask)?.ask;

  // WHY: Workers reporting a run keep every open question, even outside recent history.
  return question
    ? question.state !== "open"
    : chat.run !== undefined && settles.version !== undefined && chat.version > settles.version;
};

export const receiptKey = ({ key, settles, answerTo, fresh }: Sent) => {
  if (settles?.answer === null) {
    return;
  }

  if (settles || answerTo !== undefined) {
    return `app:answer:${key}`;
  }

  return fresh === true ? `app:new:${key}` : `app:${key}`;
};

const unfailed = (sent: Sent): Sent => {
  const { failed, ...rest } = sent;

  return failed ? rest : sent;
};

const received = (sent: Sent, chat: Chat, accepted?: ReadonlySet<string> | null) => {
  const receipt = receiptKey(sent);

  return (
    receipt !== undefined &&
    (accepted?.has(receipt) === true ||
      chat.waiting.some((item) => item.key === receipt) ||
      chat.turns.some((turn) => turn.key === receipt))
  );
};

const checkRetry = (sent: Sent, chat: Chat, current: boolean): Sent => {
  if (!current) {
    return sent.fresh === true && sent.failed?.again === true ? recover(sent) : sent;
  }

  if (
    sent.fresh === true &&
    (chat.work === undefined
      ? sent.freshVersion !== undefined && chat.version > sent.freshVersion
      : sent.work !== chat.work)
  ) {
    return retireReset(sent);
  }

  if (!chat.sends || (sent.run ?? 0) !== (chat.run ?? 0)) {
    return sent.failed?.again === true ? recover(sent) : sent;
  }

  return sent.failed && sent.failed.again === undefined
    ? { ...sent, failed: { why: "Unconfirmed · Tap to try again", again: true } }
    : sent;
};

export const createOutbox = (post: Post, saved: SavedOutbox = {}, save?: Save) => {
  const pending = new Map<string, Sent[]>(
    Object.entries(saved).map(([scope, items]) => [
      scope,
      items.map((item, index) =>
        index === items.length - 1 ? recover(item) : retireReset(recover(item)),
      ),
    ]),
  );

  const attempts = new WeakMap<Sent, AbortController>();
  const tries = new Map<string, number>();
  const listeners = new Set<() => void>();

  const read = (scope: string | null) => (scope === null ? empty : (pending.get(scope) ?? empty));

  const publish = (scope: string, next: Sent[], edit?: "composer" | "outbox") => {
    const before = read(scope);

    if (next.length) {
      pending.set(scope, next);
    } else {
      pending.delete(scope);
    }

    const clear = edit === "composer" ? scope : undefined;

    if (save?.(Object.fromEntries(pending), clear) === false && edit !== undefined) {
      pending.set(scope, before);

      return false;
    }

    for (const sent of before) {
      if (!next.includes(sent)) {
        attempts.get(sent)?.abort();
      }
    }

    for (const hear of listeners) {
      hear();
    }

    return true;
  };

  const deliver = async (scope: string, sent: Sent) => {
    const attempt = new AbortController();
    attempts.set(sent, attempt);
    tries.set(sent.key, (tries.get(sent.key) ?? 0) + 1);
    const failed = await post(sent, attempt.signal);
    attempts.delete(sent);
    const now = read(scope);

    if (now.includes(sent)) {
      // WHY: a successful answer can beat the next poll. Keep its card settled until that poll catches up.
      const left: Sent[] = [];

      if (failed) {
        left.push({ ...sent, failed });
      } else if (sent.settles) {
        left.push({ ...sent, accepted: true });
      }

      publish(
        scope,
        now.flatMap((item) => (item === sent ? left : [item])),
      );
    }
  };

  // WHY: chex ignores a key it already has, so sending again is safe. A message from before launch may no longer be wanted.
  const resends = (sent: Sent) =>
    sent.failed?.again === true &&
    !sent.settles &&
    sent.fresh !== true &&
    tries.get(sent.key) === 1;

  const resend = async (scope: string, keys: Set<string>) => {
    for (const key of keys) {
      const sent = read(scope).find((item) => item.key === key);

      if (sent && !sent.failed) {
        // oxlint-disable-next-line no-await-in-loop -- messages arrive in the order they were written
        await deliver(scope, sent);
      }
    }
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
    discard: (scope: string, key: string) => {
      const now = read(scope);
      const left = now.filter((item) => item.key !== key || !item.failed);

      if (left.length < now.length) {
        publish(scope, left, "outbox");
      }
    },
    sending: () =>
      [...pending.values()].some((items) =>
        items.some((item) => !item.failed && item.accepted !== true),
      ),
    subscribe: (hear: () => void) => {
      listeners.add(hear);

      return () => {
        listeners.delete(hear);
      };
    },
    send: (scope: string, message: Message): Promise<void> | undefined => {
      const now = read(scope);
      const { settles } = message;

      if (
        startingFresh(now) ||
        (settles && now.some((item) => item.settles?.ask === settles.ask))
      ) {
        return;
      }

      const sent = { ...message, key: newKey() };
      const rest = message.fresh === true ? now.flatMap(retire) : now.map(retireReset);

      if (publish(scope, [...rest, sent], settles ? "outbox" : "composer")) {
        return deliver(scope, sent);
      }
    },
    retry: async (scope: string, sent: Sent) => {
      const { failed, ...again } = sent;
      const now = read(scope);

      if (failed?.again === true && now.includes(sent) && !startingFresh(now)) {
        const next = now.map((item) => (item === sent ? again : item));

        if (publish(scope, next, "outbox")) {
          await deliver(scope, again);
        }
      }
    },
    reconcile: (
      scope: string,
      chat: Chat,
      current = true,
      accepted?: ReadonlySet<string> | null,
    ) => {
      const now = read(scope);

      const next = now.flatMap((sent) => {
        if (chat.session !== undefined && sent.session !== chat.session) {
          return [sent];
        }

        if (received(sent, chat, accepted)) {
          return [];
        }

        // WHY: another device may have stopped this conversation while we were offline.
        const stopped = (sent.run ?? 0) < (chat.run ?? 0);

        if (
          (sent.settles && (stopped || closed(sent.settles, chat))) ||
          (stopped && sent.failed?.again !== false)
        ) {
          return retire(sent);
        }

        if (
          accepted === null &&
          receiptKey(sent) !== undefined &&
          sent.failed?.again === undefined
        ) {
          return [sent];
        }

        return [checkRetry(sent, chat, current)];
      });

      const keys = new Set(
        accepted && current ? next.filter(resends).map(({ key }) => key) : undefined,
      );

      const left = next.map((sent) => (keys.has(sent.key) ? unfailed(sent) : sent));

      if (left.length !== now.length || left.some((sent, i) => sent !== now[i])) {
        publish(scope, left);
      }

      void resend(scope, keys);
    },
  };
};
