import { ZStack } from "@expo/ui/swift-ui";
import { clipped, frame } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import type { AnimatedStyle } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { HexTasks, TasksView } from "@/archive/hex/tasks";
import type { TasksProps } from "@/archive/hex/tasks";
import { pagedRoom, shapeOf, usePages } from "@/components/tasks/pages";
import type { Page } from "@/screens/layout";
import { logPose } from "@/screens/pose-log";
import { theme } from "@/theme";
import { AnimatedView } from "@/ui/animated-view";
import { Host } from "@/ui/host";

const BACK_EDGE_WIDTH = 16;
const BACK_SWIPE_DISTANCE = 48;
const BACK_FLICK_SPEED = 400;

export const TasksPane = ({
  top,
  foot,
  width,
  animate,
  ...view
}: TasksProps & {
  top: number;
  foot: number;
  width: number;
  animate: () => ViewStyle;
}) => (
  <AnimatedView
    testID="tasks-pane"
    accessibilityElementsHidden={!view.open}
    importantForAccessibility={view.open ? "auto" : "no-hide-descendants"}
    style={[styles.pane, { width, paddingTop: top }]}
    animate={animate}
  >
    <Host seedColor={theme.tint} avoids="keyboard" style={styles.fill}>
      <TasksView {...view} width={width} foot={foot} />
    </Host>
  </AnimatedView>
);

export const TasksPage = ({
  page,
  onClose,
  style,
  ...view
}: TasksProps & {
  page: Page;
  onClose: () => void;
  style?: StyleProp<AnimatedStyle<ViewStyle>>;
}) => {
  const room = pagedRoom(page);
  const pages = usePages({ stack: view.stack, onMove: view.onMove, shape: shapeOf(room), onClose });
  const { back } = pages;

  // oxlint-disable-next-line typescript/no-deprecated -- Gesture Handler 3 deprecates its Gesture builder for hook gestures, whose timing needs a check on a device before this moves
  const swipe = Gesture.Pan()
    .activeOffsetX(12)
    .failOffsetY([-14, 14])
    .onEnd(({ translationX, velocityX }) => {
      if (translationX > BACK_SWIPE_DISTANCE || velocityX > BACK_FLICK_SPEED) {
        scheduleOnRN(back);
      }
    });

  return (
    <Animated.View
      testID="tasks-page"
      onLayout={({ nativeEvent: { layout } }) => {
        logPose("tasks", { ...layout, shape: pages.shape });
      }}
      pointerEvents={view.open ? "auto" : "none"}
      accessibilityElementsHidden={!view.open}
      importantForAccessibility={view.open ? "auto" : "no-hide-descendants"}
      style={[styles.page, page.margin, style]}
    >
      <Host seedColor={theme.tint} avoids="keyboard" style={styles.fill}>
        <ZStack
          alignment="top"
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
            clipped(),
          ]}
        >
          <HexTasks {...view} pages={pages} room={room} />
        </ZStack>
      </Host>
      <GestureDetector gesture={swipe}>
        <View testID="tasks-edge" style={styles.edge} />
      </GestureDetector>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  pane: { position: "absolute", top: 0, bottom: 0, right: 0, backgroundColor: theme.sheet },
  page: { position: "absolute" },
  fill: { flex: 1 },
  edge: { position: "absolute", top: 0, bottom: 0, left: 0, width: BACK_EDGE_WIDTH },
});
