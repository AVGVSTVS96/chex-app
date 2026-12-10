import { BottomSheet, Group as SheetContent } from "@expo/ui/swift-ui";
import {
  presentationBackground,
  presentationBackgroundInteraction,
  presentationDetents,
  presentationDragIndicator,
} from "@expo/ui/swift-ui/modifiers";
import type { PresentationDetent } from "@expo/ui/swift-ui/modifiers";
import { useEffect, useState } from "react";

import { TasksView } from "@/archive/hex/tasks";
import type { TasksProps } from "@/archive/hex/tasks";
import { theme } from "@/theme";
import { Host } from "@/ui/host";

export const TasksSheet = ({
  onDismiss,
  onCall,
  ...view
}: TasksProps & { onDismiss: () => void; onCall: boolean }) => {
  const [detent, setDetent] = useState<PresentationDetent>(onCall ? "medium" : "large");
  useEffect(() => {
    if (view.open) {
      setDetent(onCall ? "medium" : "large");
    }
  }, [view.open, onCall]);

  return (
    <Host seedColor={theme.tint} avoids="system" style={{ position: "absolute" }}>
      <BottomSheet
        isPresented={view.open}
        onIsPresentedChange={(presented) => {
          if (!presented) {
            onDismiss();
          }
        }}
        onDismiss={onDismiss}
        testID="tasks-sheet"
      >
        <SheetContent
          modifiers={[
            presentationDragIndicator("visible"),
            presentationDetents(onCall ? ["medium", "large"] : ["large"], {
              selection: detent,
              onSelectionChange: setDetent,
            }),
            ...(onCall
              ? [presentationBackgroundInteraction({ type: "enabledUpThrough", detent: "medium" })]
              : []),
            presentationBackground(theme.sheet),
          ]}
        >
          <TasksView {...view} />
        </SheetContent>
      </BottomSheet>
    </Host>
  );
};
