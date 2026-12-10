import { Column, Icon, RNHostView, Row } from "@expo/ui";
import { Button, Circle, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityLabel,
  buttonStyle,
  contentShape,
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
import { PlaceTile } from "@/components/tasks/places";
import { PLACES, placeOf, titleOf } from "@/live/inbox";
import { atWork, taskTime } from "@/live/tasks";
import type { TaskRow, TaskState } from "@/live/tasks";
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

export const whenOf = (thread: TaskRow, now = new Date()) => {
  if (thread.state === "done") {
    return "";
  }

  const workers = atWork(thread.agents).length;

  return thread.state === "working" && workers
    ? `${workers} worker${workers === 1 ? "" : "s"}`
    : taskTime(thread, now);
};

export const ThreadHeader = ({
  thread,
  onOpen,
}: {
  thread: TaskRow;
  onOpen: (link: string) => void;
}) => {
  const { back } = useChrome();
  const { link } = thread;
  const says = SAYS[thread.state];
  const when = whenOf(thread);
  const place = placeOf(thread.app);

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
      <Row
        alignment="center"
        spacing={head.sign.after}
        testID="thread-header"
        modifiers={[
          padding({ leading: head.sign.before, trailing: head.trailing }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          frame({ height: metrics.tool }),
          glass("capsule", { disabled: true }),
          accessibilityElement("combine"),
        ]}
      >
        <Sign state={thread.state} />
        <Column alignment="start" spacing={0}>
          <Text numberOfLines={1} variant="detail" weight="semibold">
            {titleOf(thread)}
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
      {link === undefined || link === "" ? null : (
        <Button
          onPress={() => {
            onOpen(link);
          }}
          modifiers={[buttonStyle("plain"), accessibilityLabel(`Open in ${PLACES[place]}`)]}
        >
          <Row
            alignment="center"
            spacing={0}
            modifiers={[
              frame({ width: metrics.tool, height: metrics.tool }),
              glass("circle"),
              contentShape(shapes.circle()),
            ]}
          >
            <PlaceTile place={place} size={head.door} />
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
