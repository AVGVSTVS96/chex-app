import { useNativeState } from "@expo/ui";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

import { drafts, keepMedia } from "@/hooks/composer-storage";
import type { Picked } from "@/live/media";
import type { ReplyTarget } from "@/live/tasks";

export const keepDraft = (where: string, text: string) => {
  drafts.change(where, { text });
};

export const useReply = (scope: string) => {
  const reply = useSyncExternalStore(drafts.subscribe, () => drafts.read(scope).reply);

  return [
    reply,
    (next: ReplyTarget | null) => {
      drafts.change(scope, { reply: next });
    },
  ] as const;
};

export const useDraft = (scope: string) => {
  const { text, media } = useSyncExternalStore(drafts.subscribe, () => drafts.read(scope));
  const value = useNativeState(text);
  const typed = useRef(text);

  // WHY: only replay another composer’s edits. Writing each keystroke back to SwiftUI could overwrite a newer native edit.
  useLayoutEffect(() => {
    if (text !== typed.current) {
      typed.current = text;
      value.set(text);
    }
  }, [text, value]);

  return {
    text,
    media,
    value,
    keep: (next: string) => {
      typed.current = next;
      keepDraft(scope, next);
    },
    setMedia: (update: (now: Picked[]) => Picked[]) => {
      const picked = keepMedia(update(drafts.read(scope).media));

      if (picked) {
        drafts.change(scope, { media: picked });
      }
    },
    clear: () => {
      drafts.clear(scope);
    },
  };
};
