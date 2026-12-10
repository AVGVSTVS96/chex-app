import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useHangUp, useMicHeld } from "@/call/use-call";
import { UpdateToast } from "@/components/update-toast";
import { install, useAppUpdates } from "@/hooks/use-app-updates";
import type { NativeBuild } from "@/hooks/use-app-updates";
import { useCallPreferences } from "@/hooks/use-call-preferences";
import { roomOf } from "@/screens/window";
import type { Fold, Room, Size } from "@/screens/window";
import { space } from "@/ui/tokens";

import { PoseView } from "../../modules/pose";
import type { Pose } from "../../modules/pose";

export const Update = ({ demo }: { demo: NativeBuild | undefined }) => {
  const onCall = useMicHeld();
  const hangUp = useHangUp();
  const { haptics } = useCallPreferences();
  const build = useAppUpdates(onCall) ?? demo;
  const [notNow, setNotNow] = useState<number>();
  const [pose, setPose] = useState<Pose | undefined>(PoseView ? undefined : { regular: false });
  const [size, setSize] = useState<Size>();
  const insets = useSafeAreaInsets();
  const room = pose && size && roomOf(pose, size, insets);

  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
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
      {room && build && build.version !== notNow && (
        <UpdateToast
          build={build}
          place={{ ...spanOf(room), top: insets.top + space[2] }}
          endsCall={onCall}
          onInstall={async () => {
            if (process.env.EXPO_OS === "ios" && haptics) {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }

            if (onCall) {
              await hangUp().catch(() => null);
            }

            return await install(build);
          }}
          onDismiss={() => {
            setNotNow(build.version);
          }}
        />
      )}
    </View>
  );
};

// WHY: the Duo's hinge is a gap in the screen, so the toast keeps to the page before it, beside the side column.
const spanOf = ({ size, insets: { left, right }, fold }: Room) => {
  const end = size.width - right;

  return { left, width: Math.min(end, hingeOf(fold) ?? end) - left };
};

const hingeOf = (fold: Fold | undefined) => (fold && "x" in fold ? fold.x : undefined);
