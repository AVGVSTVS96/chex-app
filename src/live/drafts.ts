import type { Picked } from "./media";
import type { ReplyTarget } from "./tasks";

interface Draft {
  text: string;
  media: Picked[];
  reply: ReplyTarget | null;
}

const empty: Draft = { text: "", media: [], reply: null };

export const createDrafts = (
  saved: Record<string, string>,
  persist: (texts: Record<string, string>) => void,
) => {
  const drafts = new Map<string, Draft>(
    Object.entries(saved).map(([key, text]) => [key, { ...empty, text }]),
  );

  const listeners = new Set<() => void>();
  const read = (key: string) => drafts.get(key) ?? empty;

  const change = (key: string, update: Partial<Draft>) => {
    const next = { ...read(key), ...update };

    if (next.text || next.media.length || next.reply) {
      drafts.set(key, next);
    } else {
      drafts.delete(key);
    }

    if (update.text !== undefined) {
      persist(
        Object.fromEntries(
          [...drafts].flatMap(([id, draft]) => (draft.text.trim() ? [[id, draft.text]] : [])),
        ),
      );
    }

    for (const listener of listeners) {
      listener();
    }
  };

  return {
    read,
    change,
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
