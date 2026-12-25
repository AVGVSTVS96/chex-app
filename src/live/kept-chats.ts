import * as z from "zod/mini";

import { Chat } from "./tasks";

const MOST = 20;
const RECENT = "kept:chats";
const Recent = z.array(z.string());

const at = (key: string) => `kept:chat:${key}`;

interface Storage {
  restore: <S extends z.ZodMiniType>(key: string, schema: S) => Promise<z.output<S> | undefined>;
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- writes a chat or the list of chats out as JSON
  store: (key: string, value: unknown) => void;
  forget: (key: string) => void;
}

// WHY: a chat opens from its last known messages, even offline. Only the latest few stay on the device.
export const keptChats = ({ restore, store, forget }: Storage) => {
  let recent: Promise<string[]> | undefined;

  const remember = async (key: string, before: Promise<string[]>) => {
    const keys = await before;

    if (keys[0] === key) {
      return keys;
    }

    const next = [key, ...keys.filter((one) => one !== key)];

    for (const old of next.splice(MOST)) {
      forget(at(old));
    }

    store(RECENT, next);

    return next;
  };

  return {
    load: async (key: string) => await restore(at(key), Chat),
    save: (key: string, chat: Chat) => {
      store(at(key), chat);
      recent = remember(key, recent ?? restore(RECENT, Recent).then((keys) => keys ?? []));
    },
  };
};
