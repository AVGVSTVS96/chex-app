import { Column } from "@expo/ui";
import { background, frame } from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";

import { COLUMNS, TASKS } from "@/components/tasks/pages";
import { theme } from "@/theme";

export const PAGED = { page: TASKS, column: { ...COLUMNS, from: Infinity }, behind: 1 };

export const PageAt = ({ paged, children }: { paged: boolean; children: ReactNode }) => (
  <Column
    alignment="center"
    spacing={0}
    modifiers={[
      frame({ maxWidth: Infinity, alignment: "top" }),
      upTo(),
      ...(paged ? [] : [background(theme.sheet)]),
    ]}
  >
    {children}
  </Column>
);

// WHY: page-level SwiftUI views inside keyboard-avoiding Hosts use maxHeight instead of a fixed height so the keyboard cannot center them halfway off the top.
export const upTo = () => frame({ minHeight: 0, maxHeight: Infinity, alignment: "top" });
