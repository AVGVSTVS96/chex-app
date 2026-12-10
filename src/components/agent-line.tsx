import { Icon } from "@expo/ui";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import type { AgentLine as Line } from "@/live/agents";
import { motion } from "@/motion";
import { circle, theme } from "@/theme";
import { Host } from "@/ui/host";
import { space, textOf } from "@/ui/tokens";

const { step, turn, rise } = motion.agent;
const timing = { duration: step, easing: Easing.out(Easing.cubic) };

const enter = () => {
  "worklet";

  return {
    initialValues: { opacity: 0, transform: [{ translateY: rise }] },
    animations: {
      opacity: withTiming(1, timing),
      transform: [{ translateY: withTiming(0, timing) }],
    },
  };
};

const leave = () => {
  "worklet";

  return {
    initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
    animations: {
      opacity: withTiming(0, timing),
      transform: [{ translateY: withTiming(-rise, timing) }],
    },
  };
};

export const AgentLine = ({ line }: { line: Line | null }) => {
  if (!line) {
    return null;
  }

  const label = `hex is ${line.state === "running" ? "working" : line.state}: ${line.text}${line.where ? `, ${line.where}` : ""}`;

  return (
    <Animated.View
      entering={FadeIn.duration(step)}
      exiting={FadeOut.duration(step)}
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={styles.row}
    >
      <Mark state={line.state} />
      <View style={styles.ticker}>
        <Animated.Text
          key={`${line.id} ${line.text}`}
          entering={enter}
          exiting={leave}
          numberOfLines={1}
          style={[styles.text, line.waiting && styles.waiting]}
        >
          {line.text}
        </Animated.Text>
      </View>
      {line.where ? (
        <Text
          style={[
            styles.where,
            line.state === "done" && styles.done,
            line.state === "failed" && styles.failed,
          ]}
        >
          {line.where}
        </Text>
      ) : null}
    </Animated.View>
  );
};

const Mark = ({ state }: { state: Line["state"] }) => (
  <View style={[styles.mark, state === "failed" && styles.markFailed]}>
    {state === "running" ? (
      <Arc />
    ) : (
      <Animated.View key={state} entering={ZoomIn.springify().damping(14)}>
        <Host matchContents>
          <Icon
            name={state === "done" ? "checkmark" : "exclamationmark"}
            size={11}
            color={state === "done" ? theme.secondary : theme.danger}
          />
        </Host>
      </Animated.View>
    )}
  </View>
);

export const Arc = ({ size = 12, stroke }: { size?: number; stroke?: number }) => {
  const spin = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) {
      return;
    }

    spin.set(withRepeat(withTiming(1, { duration: turn, easing: Easing.linear }), -1));

    return () => {
      cancelAnimation(spin);
    };
  }, [spin, still]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get() * 360}deg` }] }));

  return (
    <Animated.View
      style={[
        styles.arc,
        circle(size),
        stroke === undefined ? null : { borderWidth: stroke },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  row: { height: 22, flexDirection: "row", alignItems: "center", gap: space[3] },
  mark: {
    ...circle(22),
    backgroundColor: theme.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  markFailed: { backgroundColor: theme.dangerMuted },
  arc: {
    borderWidth: 2,
    borderColor: theme.progressMuted,
    borderTopColor: theme.progress,
  },
  ticker: { flex: 1, height: 22, overflow: "hidden" },
  text: {
    ...textOf("detail", "medium"),
    position: "absolute",
    left: 0,
    right: 0,
    color: theme.text,
  },
  waiting: { color: theme.secondary },
  where: { ...textOf("tag"), color: theme.tertiary, fontVariant: ["tabular-nums"] },
  done: { color: theme.text },
  failed: { color: theme.danger },
});
