import type { PushNotificationTrigger } from "expo-notifications";
import * as z from "zod/mini";

import { threadId, threadRoute } from "./sidebar";

const Alert = z.object({
  thread: z.string().check(z.regex(/^(?:ch|tk)_[\w-]+$/u)),
  kind: z.enum(["question", "reply", "ready", "failed"]),
  ask: z.optional(z.string().check(z.regex(/^hs_[\w-]+:\d+$/u))),
});

export const alertOf = (payload: PushNotificationTrigger["payload"]) => {
  const { data } = Alert.safeParse(payload);
  const id = data && threadId(data.thread);

  if (data && id) {
    const route = threadRoute(id);
    const ask = data.kind === "question" ? data.ask : undefined;

    return {
      id,
      route: ask === undefined ? route : { ...route, params: { ...route.params, ask } },
    };
  }
};

// WHY: iOS can report a new token while the previous registration is still in flight.
export const registerInOrder = (send: (token: string | null) => Promise<void>) => {
  let last: string | null | undefined;
  let pending = Promise.resolve();

  return async (token: string | null) => {
    const before = pending;

    const write = (async () => {
      await before;

      if (last !== token) {
        last = undefined;
        await send(token);
        last = token;
      }
    })();

    pending = write.catch(() => {});

    await write;
  };
};
