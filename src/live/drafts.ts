import type { Picked } from "./media";
import { conversationKey, previousKey } from "./read";
import type { TaskItem } from "./task-list";
import type { ReplyTarget } from "./tasks";

export const draftKey = (item: TaskItem) => {
  if ("sessionId" in item) {
    return { scope: conversationKey(item), previous: previousKey(item) };
  }

  return {
    scope: conversationKey(item),
    previous:
      previousKey(item) ??
      (item.kind === "general" ? `channel:${item.id}` : `thread:${item.session}`),
  };
};

export type DraftKey = ReturnType<typeof draftKey>;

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
    adopt: ({ scope, previous }: DraftKey) => {
      if (previous !== null && drafts.has(previous)) {
        const { text, media } = read(previous);
        drafts.delete(previous);
        change(scope, drafts.get(scope) ?? { text, media });
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };
};
