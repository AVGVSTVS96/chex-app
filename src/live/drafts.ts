import * as z from "zod/mini";

import { newKey } from "./chat";
import { Picked } from "./media";
import { ReplyTarget } from "./tasks";

export const Draft = z.object({
  text: z.string(),
  media: z.array(Picked),
  reply: z.nullable(ReplyTarget),
  task: z.exactOptional(z.object({ prompt: z.string(), key: z.string() })),
});

export type Draft = z.infer<typeof Draft>;

const empty: Draft = { text: "", media: [], reply: null };
export const NEW_TASK = "new-task";

export const createDrafts = (
  saved: Record<string, Draft>,
  persist: (drafts: Record<string, Draft>, typing: boolean) => boolean,
) => {
  const drafts = new Map(Object.entries(saved));
  const listeners = new Set<() => void>();
  const read = (key: string) => drafts.get(key) ?? empty;

  const change = (key: string, update: Partial<Draft>) => {
    const next = { ...read(key), ...update };

    if (next.text || next.media.length || next.reply) {
      drafts.set(key, next);
    } else {
      drafts.delete(key);
    }

    const typing = update.text !== undefined && update.media === undefined;
    const written = persist(Object.fromEntries(drafts), typing);

    for (const listener of listeners) {
      listener();
    }

    return written;
  };

  return {
    read,
    change,
    startTask: () => {
      const draft = read(NEW_TASK);
      const prompt = draft.text.trim();

      if (!prompt) {
        return;
      }

      // WHY: a lost response can leave a real task running. Retry with its original key.
      const task = draft.task?.prompt === prompt ? draft.task : { prompt, key: newKey() };

      if (change(NEW_TASK, { task })) {
        return task;
      }
    },
    clear: (key: string) => {
      change(key, empty);
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };
};
