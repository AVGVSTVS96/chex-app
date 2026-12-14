import { Column, Icon, RNHostView, Row } from "@expo/ui";
import { Button, Circle, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

import { useChrome } from "@/components/tasks/bar";
import { whenOf } from "@/live/channels";
import type { Sign as SignState } from "@/live/channels";
import { SIGN_TONE, taskTitle } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import { circle, theme } from "@/theme";
import { Arc } from "@/ui/arc";
import { GlassButton, glass } from "@/ui/glass-button";
import { Pressed } from "@/ui/pressed";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

const { head } = metrics;

export const ThreadHeader = ({
  channel,
  onDrawer,
  onDone,
}: {
  channel: TaskItem;
  onDrawer?: (() => void) | undefined;
  onDone?: ((done: boolean) => void) | undefined;
}) => {
  const { back } = useChrome();
  const { name, sign: state, word } = taskTitle(channel);
  const when = "kind" in channel ? whenOf(channel) : "";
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
      <Pressed
        onPress={onDrawer}
        testID="thread-header"
        label={`${name}, ${word}${when ? `, ${when}` : ""}`}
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
              {name}
            </Text>
            <Row alignment="center" spacing={0}>
              <Text numberOfLines={1} variant="caption" tone={SIGN_TONE[state]}>
                {word}
              </Text>
              {when ? (
                <Text numberOfLines={1} variant="caption" tone="secondary">
                  {` · ${when}`}
                </Text>
              ) : null}
            </Row>
          </Column>
        </Row>
      </Pressed>
      {!onDone || ("kind" in channel && !done) ? null : (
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
              name={done ? "arrow.uturn.backward" : "checkmark"}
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
  Exclude<SignState, "working" | "idle">,
  { disc: Tone; glyph: SFSymbol; ink: Tone }
> = {
  needs: { disc: "needs", glyph: "questionmark", ink: "onNeeds" },
  failed: { disc: "danger", glyph: "exclamationmark", ink: "bg" },
  done: { disc: "tertiary", glyph: "checkmark", ink: "bg" },
};

const Sign = ({ state }: { state: SignState }) => {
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

const Ring = ({ working }: { working: boolean }) => (
  <View style={styles.sign}>
    {working ? (
      <>
        <Arc size={head.sign.disc} stroke={head.sign.stroke} track={theme.hair} />
        <View style={styles.dot} />
      </>
    ) : (
      <View style={styles.idle} />
    )}
  </View>
);

const styles = StyleSheet.create({
  sign: {
    width: head.sign.size,
    height: head.sign.size,
    alignItems: "center",
    justifyContent: "center",
  },
  idle: {
    ...circle(head.sign.disc),
    borderWidth: head.sign.stroke,
    borderColor: theme.hair,
    borderTopColor: theme.secondary,
    borderRightColor: theme.secondary,
    borderBottomColor: theme.secondary,
  },
  dot: { ...circle(head.sign.dot), position: "absolute", backgroundColor: theme.progress },
});
