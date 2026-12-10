import { ZStack } from "@expo/ui/swift-ui";
import { clipped, frame } from "@expo/ui/swift-ui/modifiers";
import { useIsFocused, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { move, shapeOf, startAt, usePages } from "@/components/tasks/pages";
import type { Move, Room, Stack } from "@/components/tasks/pages";
import { SessionTasks } from "@/components/tasks/sessions";
import { TaskId } from "@/live/tasks";
import { TabPage } from "@/screens/tab-page";
import { theme } from "@/theme";
import { Host } from "@/ui/host";
import { space } from "@/ui/tokens";

const Tasks = () => {
  const { task, agent } = useLocalSearchParams<{ task?: string; agent?: string }>();
  const [opened, setOpened] = useState({ task, agent });
  const at = { task: task === undefined ? undefined : TaskId.parse(task), agent };
  const [stack, setStack] = useState(() => startAt(at));

  if (opened.task !== task || opened.agent !== agent) {
    setOpened({ task, agent });
    setStack(startAt(at));
  }

  const { left, right } = useSafeAreaInsets();

  return (
    <TabPage color={theme.sheet} edges={["top", "left", "right"]}>
      <Placed
        room={{ foot: 0, paged: true, meet: (right - left) / 2 }}
        stack={stack}
        onMove={(step) => {
          setStack((now) => move(now, step));
        }}
      />
    </TabPage>
  );
};

const Placed = ({
  room,
  stack,
  onMove,
}: {
  room: Room;
  stack: Stack;
  onMove: (step: Move) => void;
}) => {
  const placed = { ...room, foot: useSafeAreaInsets().bottom + space[2] };
  const pages = usePages({ stack, onMove, shape: shapeOf(placed) });
  const open = useIsFocused();

  return (
    <Host seedColor={theme.tint} avoids="keyboard" testID="tasks-page" style={{ flex: 1 }}>
      <ZStack
        alignment="top"
        modifiers={[
          frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
          clipped(),
        ]}
      >
        <SessionTasks open={open} pages={pages} room={placed} />
      </ZStack>
    </Host>
  );
};

export default Tasks;
