import { useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { roomOf } from "@/screens/window";
import type { Room, Size } from "@/screens/window";

import { PoseView } from "../../modules/pose";

interface Props {
  children: (room: Room | undefined) => ReactNode;
}

// WHY: A single UIKit layout pass supplies all three inputs, including during a fold.
export const WindowRoom = ({ children }: Props) => {
  const [room, setRoom] = useState<Room>();

  if (!PoseView) {
    return <PlainWindow>{children}</PlainWindow>;
  }

  return (
    <View style={styles.window}>
      <PoseView
        style={StyleSheet.absoluteFill}
        onPoseChange={({ nativeEvent }) => {
          setRoom(roomOf(nativeEvent, nativeEvent.size, nativeEvent.insets));
        }}
      />
      {children(room)}
    </View>
  );
};

const PlainWindow = ({ children }: Props) => {
  const [size, setSize] = useState<Size>();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={styles.window}
      onLayout={({ nativeEvent }) => {
        setSize(nativeEvent.layout);
      }}
    >
      {children(size && roomOf({ regular: false }, size, insets))}
    </View>
  );
};

const styles = StyleSheet.create({ window: { flex: 1 } });
