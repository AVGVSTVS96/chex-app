import { useNativeState } from "@expo/ui";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Settings } from "react-native";
import * as z from "zod/mini";

import { createDrafts } from "@/live/drafts";
import type { DraftKey } from "@/live/drafts";
import type { Picked } from "@/live/media";
import type { ReplyTarget } from "@/live/tasks";

export { draftKey } from "@/live/drafts";

const KEY = "ChexDrafts";
const saved = z.record(z.string(), z.string()).safeParse(Settings.get(KEY));

const drafts = createDrafts(saved.data ?? {}, (texts) => {
  Settings.set({ [KEY]: texts });
});

export const keepDraft = (where: string, text: string) => {
  drafts.change(where, { text });
};

export const useReply = ({ scope }: DraftKey) => {
  const reply = useSyncExternalStore(drafts.subscribe, () => drafts.read(scope).reply);

  return [
    reply,
    (next: ReplyTarget | null) => {
      drafts.change(scope, { reply: next });
    },
  ] as const;
};

export const useDraft = ({ scope, previous }: DraftKey) => {
  const { text, media } = useSyncExternalStore(drafts.subscribe, () => drafts.read(scope));
  const value = useNativeState(text);
  const typed = useRef(text);

  useEffect(() => {
    drafts.adopt({ scope, previous });
  }, [scope, previous]);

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
      drafts.change(scope, { media: update(drafts.read(scope).media) });
    },
    clear: () => {
      drafts.clear(scope);
    },
  };
};
