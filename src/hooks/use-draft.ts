import { useState } from "react";
import { Settings } from "react-native";
import * as z from "zod/mini";

const KEY = "ChexDrafts";

const Drafts = z.record(z.string(), z.string());

const saved = () => Drafts.safeParse(Settings.get(KEY)).data ?? {};

export const keepDraft = (where: string, text: string) => {
  const { [where]: _, ...rest } = saved();
  Settings.set({ [KEY]: text.trim() ? { ...rest, [where]: text } : rest });
};

export const useDraft = (where: string) => {
  const [first] = useState(() => saved()[where] ?? "");

  return {
    first,
    keep: (text: string) => {
      keepDraft(where, text);
    },
  };
};
