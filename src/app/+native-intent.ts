import { getLinkingURL } from "expo-linking";
import { Settings } from "react-native";
import * as z from "zod/mini";

import { resumePath } from "@/live/resume";

export const redirectSystemPath = ({ path, initial }: { path: string; initial: boolean }) => {
  if (!initial) {
    return path;
  }

  const saved = z.string().safeParse(Settings.get("ChexLocation")).data;

  return resumePath(getLinkingURL(), saved) ?? path;
};
