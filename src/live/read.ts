import { RefusedError } from "../chex/client";
import type { Conversation } from "./chat";
import type { TaskItem } from "./task-list";
import type { Chat } from "./tasks";
import { follow } from "./watch";

export const sessionOf = (item: TaskItem | Conversation) =>
  "session" in item ? item.session : item.sessionId;

export const conversationKey = (item: TaskItem | Conversation) =>
  JSON.stringify([item.id, sessionOf(item)]);

// WHY: refuse writes when a cached directory points to a different session than the open chat.
export const writeTarget = (item: TaskItem | undefined, chat: Chat | undefined) => {
  const session = item && sessionOf(item);

  return item && session && chat && (chat.session === undefined || chat.session === session)
    ? {
        id: item.id,
        session,
        run: chat.run ?? 0,
        ...(chat.work !== undefined && { work: chat.work }),
      }
    : null;
};

interface Snapshot<T> {
  value?: T;
  state: "waiting" | "current" | "offline" | "missing";
}

interface Reading<T> {
  snapshot: Snapshot<T>;
  listeners: Set<() => void>;
  readers: number;
  request?: AbortController;
}

interface Cache<T> {
  load: (key: string) => Promise<T | undefined>;
  save: (key: string, value: T) => void;
}

// WHY: mounted pages share the snapshot, but only visible readers keep its one long poll running.
export const sharedRead = <K extends string, T extends { version: number }>(
  ask: (
    id: K,
    after: number | undefined,
    signal: AbortSignal,
    previous?: T,
  ) => Promise<T | undefined>,
  cache?: Cache<T>,
) => {
  const waiting: Snapshot<T> = { state: "waiting" };
  const readings = new Map<string, Reading<T>>();

  const publish = (reading: Reading<T>, snapshot: Snapshot<T>) => {
    reading.snapshot = snapshot;

    for (const hear of reading.listeners) {
      hear();
    }
  };

  const hydrate = async (key: string, reading: Reading<T>) => {
    const value = await cache?.load(key);

    if (value !== undefined && !reading.snapshot.value && reading.snapshot.state !== "missing") {
      publish(reading, { ...reading.snapshot, value });
    }
  };

  const subscribe = (key: string | null, hear: () => void) => {
    if (key === null) {
      return () => {};
    }

    const reading: Reading<T> = readings.get(key) ?? {
      snapshot: waiting,
      listeners: new Set(),
      readers: 0,
    };

    if (!readings.has(key)) {
      readings.set(key, reading);
      void hydrate(key, reading);
    }

    reading.listeners.add(hear);

    return () => {
      reading.listeners.delete(hear);

      if (!reading.listeners.size) {
        readings.delete(key);
      }
    };
  };

  const watch = (key: string, id: K) => {
    const reading = readings.get(key);

    if (!reading) {
      return;
    }

    reading.readers += 1;

    if (!reading.request) {
      const request = new AbortController();
      reading.request = request;
      void follow(
        async (after, signal) => await ask(id, after, signal, reading.snapshot.value),
        (value) => {
          publish(reading, { value, state: "current" });
          cache?.save(key, value);
        },
        (error) => {
          if (error instanceof RefusedError && error.status === 404) {
            request.abort();
            publish(reading, { state: "missing" });

            return;
          }

          publish(reading, { ...reading.snapshot, state: "offline" });
        },
        { signal: request.signal, version: { current: undefined } },
      );
    }

    return () => {
      reading.readers -= 1;

      if (!reading.readers) {
        reading.request?.abort();
        delete reading.request;
        publish(reading, { ...reading.snapshot, state: "waiting" });
      }
    };
  };

  return {
    subscribe,
    watch,
    snapshot: (key: string | null) =>
      key === null ? waiting : (readings.get(key)?.snapshot ?? waiting),
  };
};

export type SharedRead<K extends string, T extends { version: number }> = ReturnType<
  typeof sharedRead<K, T>
>;
