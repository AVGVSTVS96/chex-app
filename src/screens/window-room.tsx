import { useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { roomOf } from "@/screens/window";
import type { Room, Size } from "@/screens/window";

import { PoseView } from "../../modules/pose";
import type { Pose } from "../../modules/pose";

export const WindowRoom = ({ children }: { children: (room: Room | undefined) => ReactNode }) => {
  const [pose, setPose] = useState<Pose | undefined>(PoseView ? undefined : { regular: false });
  const [size, setSize] = useState<Size>();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={styles.window}
      onLayout={({ nativeEvent: { layout } }) => {
        setSize((was) =>
          was?.width === layout.width && was.height === layout.height
            ? was
            : { width: layout.width, height: layout.height },
        );
      }}
    >
      {PoseView && (
        <PoseView
          style={StyleSheet.absoluteFill}
          onPoseChange={({ nativeEvent }) => {
            setPose(nativeEvent);
          }}
        />
      )}
      {children(pose && size && roomOf(pose, size, insets))}
    </View>
  );
};

const styles = StyleSheet.create({ window: { flex: 1 } });
