import { Column, Icon, RNHostView, Row } from "@expo/ui";
import { Button, Circle, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled,
  foregroundStyle,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { SFSymbol } from "sf-symbols-typescript";

import { useChrome } from "@/components/tasks/bar";
import { stateOf, whenOf } from "@/live/channels";
import type { Channel } from "@/live/channels";
import type { TaskState } from "@/live/tasks";
import { motion } from "@/motion";
import { circle, theme } from "@/theme";
import { GlassButton, glass } from "@/ui/glass-button";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

const { head } = metrics;

const SAYS: Record<TaskState, { word: string; tone: Tone }> = {
  needs: { word: "Needs input", tone: "needs" },
  working: { word: "Working", tone: "progress" },
  failed: { word: "Stopped", tone: "danger" },
  idle: { word: "Idle", tone: "secondary" },
  done: { word: "Done", tone: "secondary" },
};

export const ThreadHeader = ({
  channel,
  onDrawer,
  onDone,
}: {
  channel: Channel;
  onDrawer?: (() => void) | undefined;
  onDone: (done: boolean) => void;
}) => {
  const { back } = useChrome();
  const state = stateOf(channel);
  const says = SAYS[state];
  const when = whenOf(channel);
  const done = state === "done";

  return (
    <Row
      alignment="center"
      spacing={head.gap}
      modifiers={[
        padding({ top: head.top, leading: head.side, trailing: head.side }),
        frame({ maxWidth: Infinity }),
      ]}
    >
      {back ? (
        <GlassButton
          icon="back"
          label={`Back to ${back.to}`}
          testID="back"
          onPress={back.onPress}
        />
      ) : null}
      <Button
        {...(onDrawer && { onPress: onDrawer })}
        testID="thread-header"
        modifiers={[
          buttonStyle("plain"),
          disabled(!onDrawer),
          accessibilityLabel(`${channel.name}, ${says.word}${when ? `, ${when}` : ""}`),
        ]}
      >
        <Row
          alignment="center"
          spacing={head.sign.after}
          modifiers={[
            padding({ leading: head.sign.before, trailing: head.trailing }),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            frame({ height: metrics.tool }),
            glass("capsule", { disabled: !onDrawer }),
            contentShape(shapes.capsule()),
          ]}
        >
          <Sign state={state} />
          <Column alignment="start" spacing={0}>
            <Text numberOfLines={1} variant="detail" weight="semibold">
              {channel.name}
            </Text>
            <Row alignment="center" spacing={0}>
              <Text numberOfLines={1} variant="caption" tone={says.tone}>
                {says.word}
              </Text>
              {when ? (
                <Text numberOfLines={1} variant="caption" tone="secondary">
                  {` · ${when}`}
                </Text>
              ) : null}
            </Row>
          </Column>
        </Row>
      </Button>
      {channel.kind === "general" ? null : (
        <Button
          onPress={() => {
            onDone(!done);
          }}
          testID="thread-done"
          modifiers={[
            buttonStyle("plain"),
            accessibilityLabel(done ? "Reopen" : "Mark done"),
            accessibilityAddTraits(done ? ["isSelected"] : []),
          ]}
        >
          <Row
            alignment="center"
            spacing={0}
            modifiers={[
              frame({ width: metrics.tool, height: metrics.tool }),
              glass("circle", { prominent: done }),
              contentShape(shapes.circle()),
            ]}
          >
            <Icon
              name="checkmark"
              size={metrics.thread.done}
              color={done ? theme.onProminent : theme.text}
            />
          </Row>
        </Button>
      )}
    </Row>
  );
};

const DISCS: Record<
  Exclude<TaskState, "working" | "idle">,
  { disc: Tone; glyph: SFSymbol; ink: Tone }
> = {
  needs: { disc: "needs", glyph: "questionmark", ink: "onNeeds" },
  failed: { disc: "danger", glyph: "exclamationmark", ink: "bg" },
  done: { disc: "tertiary", glyph: "checkmark", ink: "bg" },
};

const Sign = ({ state }: { state: TaskState }) => {
  if (state === "working" || state === "idle") {
    return (
      <RNHostView matchContents>
        <Ring working={state === "working"} />
      </RNHostView>
    );
  }

  const { disc, glyph, ink } = DISCS[state];

  return (
    <ZStack
      alignment="center"
      modifiers={[frame({ width: head.sign.size, height: head.sign.size })]}
    >
      <Circle
        modifiers={[
          frame({ width: head.sign.disc, height: head.sign.disc }),
          foregroundStyle(theme[disc]),
        ]}
      />
      <Icon name={glyph} size={head.sign.glyph} color={theme[ink]} />
    </ZStack>
  );
};

const Ring = ({ working }: { working: boolean }) => {
  const spin = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (still || !working) {
      return;
    }

    spin.set(withRepeat(withTiming(1, { duration: motion.work.spin, easing: Easing.linear }), -1));

    return () => {
      cancelAnimation(spin);
      spin.set(0);
    };
  }, [spin, still, working]);
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get() * 360}deg` }] }));

  return (
    <View style={styles.sign}>
      <Animated.View style={[styles.ring, working ? styles.working : styles.idle, turned]} />
      {working ? <View style={styles.dot} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  sign: {
    width: head.sign.size,
    height: head.sign.size,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    ...circle(head.sign.disc),
    position: "absolute",
    borderWidth: head.sign.stroke,
    borderColor: theme.hair,
  },
  working: { borderTopColor: theme.progress },
  idle: {
    borderTopColor: theme.secondary,
    borderRightColor: theme.secondary,
    borderBottomColor: theme.secondary,
  },
  dot: { ...circle(head.sign.dot), backgroundColor: theme.progress },
});
