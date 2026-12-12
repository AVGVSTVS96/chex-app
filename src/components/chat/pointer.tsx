import { Icon, RNHostView, Row } from "@expo/ui";
import { Circle, ScrollView } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityIdentifier,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  onTapGesture,
  padding,
  scrollClipDisabled,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";

import { SIGN_WORDS, signOf } from "@/live/channels";
import type { Sign } from "@/live/channels";
import type { PointerTarget } from "@/live/general";
import { theme } from "@/theme";
import { Arc } from "@/ui/arc";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";

const { pointer, chip } = metrics.chat;

const opens = (channel: PointerTarget, onOpen: (id: PointerTarget["id"]) => void) => {
  const sign = flagOf(channel);

  return [
    contentShape(shapes.rectangle()),
    onTapGesture(() => {
      onOpen(channel.id);
    }),
    accessibilityElement("combine"),
    accessibilityLabel(
      `${[channel.name, sign && SIGN_WORDS[sign].toLowerCase()].filter(Boolean).join(", ")}. Opens it`,
    ),
    accessibilityAddTraits(["isButton"]),
    accessibilityIdentifier(`pointer-${channel.id}`),
  ];
};

export const Pointer = ({
  channel,
  lit,
  onOpen,
}: {
  channel: PointerTarget;
  lit: boolean;
  onOpen: (id: PointerTarget["id"]) => void;
}) => (
  <Row
    alignment="start"
    spacing={0}
    modifiers={[
      frame({ height: pointer.height + pointer.above, alignment: "topLeading" }),
      padding({ top: pointer.reach.above, bottom: pointer.reach.below }),
      ...opens(channel, onOpen),
      padding({ top: -pointer.reach.above, bottom: -pointer.reach.below }),
    ]}
  >
    <RNHostView matchContents>
      <View style={styles.hooked}>
        <View style={styles.hook} />
      </View>
    </RNHostView>
    <Named channel={channel} lit={lit} />
  </Row>
);

export const Chips = ({
  channels,
  onOpen,
}: {
  channels: PointerTarget[];
  onOpen: (id: PointerTarget["id"]) => void;
}) => (
  <ScrollView axes="horizontal" showsIndicators={false} modifiers={[scrollClipDisabled()]}>
    <Row alignment="center" spacing={chip.gap}>
      {channels.map((channel) => (
        <Row
          key={channel.id}
          alignment="center"
          spacing={0}
          modifiers={[
            padding({ leading: chip.side, trailing: chip.side }),
            frame({ height: chip.height }),
            background(theme.card),
            clipShape("capsule"),
            ...opens(channel, onOpen),
          ]}
        >
          <Named channel={channel} />
        </Row>
      ))}
    </Row>
  </ScrollView>
);

// WHY: lit while its thread is open beside Chat, where the line reads as text.
const Named = ({ channel, lit = false }: { channel: PointerTarget; lit?: boolean }) => {
  const sign = flagOf(channel);

  return (
    <Row alignment="center" spacing={pointer.gap} modifiers={[frame({ height: pointer.height })]}>
      <Icon
        name={"kind" in channel ? "bubble" : "checklist"}
        size={pointer.glyph}
        color={lit ? theme.text : theme.secondary}
      />
      <Text numberOfLines={1} variant="note" tone={lit ? "text" : "secondary"}>
        {channel.name}
      </Text>
      {sign ? <Signed sign={sign} /> : null}
    </Row>
  );
};

// WHY: a pointer flags only a thread that wants him or is at work; idle and done say nothing.
type Flag = Exclude<Sign, "idle" | "done">;

export const flagOf = (channel: PointerTarget): Flag | undefined => {
  if (!("kind" in channel)) {
    return undefined;
  }

  const sign = signOf(channel);

  return sign === "idle" || sign === "done" ? undefined : sign;
};

export const Signed = ({ sign }: { sign: Flag }) =>
  sign === "working" ? (
    <RNHostView matchContents>
      <Arc size={pointer.arc} />
    </RNHostView>
  ) : (
    <Circle
      modifiers={[
        frame({ width: pointer.dot, height: pointer.dot }),
        foregroundStyle(theme[sign === "needs" ? "needs" : "danger"]),
      ]}
    />
  );

const styles = StyleSheet.create({
  hooked: { width: pointer.inset, height: pointer.height + pointer.above },
  hook: {
    position: "absolute",
    left: pointer.hook.inset,
    top: pointer.hook.top,
    width: pointer.hook.width,
    height: pointer.hook.height,
    borderLeftWidth: pointer.hook.stroke,
    borderTopWidth: pointer.hook.stroke,
    borderTopLeftRadius: pointer.hook.turn,
    borderColor: theme.tertiary,
  },
});
