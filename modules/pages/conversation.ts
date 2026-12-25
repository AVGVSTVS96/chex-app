import { createModifier } from "@expo/ui/swift-ui/modifiers";
import { requireNativeView } from "expo";
import type { ReactElement } from "react";

interface Props {
  prepended: string | undefined;
  head: number;
  clearance: number;
  latest: number;
  headColors: readonly string[];
  footColors: readonly string[];
  children: [messages: ReactElement, dock: ReactElement, toLatest: ReactElement];
}

export const ConversationView =
  process.env.EXPO_OS === "ios" ? requireNativeView<Props>("Pages", "ConversationView") : null;

export const questionTarget = (visit: number) => createModifier("questionTarget", { visit });
