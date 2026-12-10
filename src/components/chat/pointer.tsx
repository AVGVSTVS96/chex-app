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

import { Arc } from "@/components/agent-line";
import type { Channel } from "@/live/channels";
import { SIGN_WORDS, signOf } from "@/live/general";
import type { Sign } from "@/live/general";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";

const { pointer, chip } = metrics.chat;

const opens = (channel: Channel, onOpen: (channel: Channel) => void) => {
  const sign = signOf(channel);

  return [
    contentShape(shapes.rectangle()),
    onTapGesture(() => {
      onOpen(channel);
    }),
    accessibilityElement("combine"),
    accessibilityLabel(
      `${[channel.name, sign && SIGN_WORDS[sign]].filter(Boolean).join(", ")}. Opens it`,
    ),
    accessibilityAddTraits(["isButton"]),
    accessibilityIdentifier(`pointer-${channel.id}`),
  ];
};

export const Pointer = ({
  channel,
  onOpen,
}: {
  channel: Channel;
  onOpen: (channel: Channel) => void;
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
    <Named channel={channel} />
  </Row>
);

export const Chips = ({
  channels,
  onOpen,
}: {
  channels: Channel[];
  onOpen: (channel: Channel) => void;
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

const Named = ({ channel }: { channel: Channel }) => {
  const sign = signOf(channel);

  return (
    <Row alignment="center" spacing={pointer.gap} modifiers={[frame({ height: pointer.height })]}>
      <Icon name="bubble" size={pointer.glyph} color={theme.secondary} />
      <Text numberOfLines={1} variant="note" tone="secondary">
        {channel.name}
      </Text>
      {sign ? <Signed sign={sign} /> : null}
    </Row>
  );
};

const Signed = ({ sign }: { sign: Sign }) =>
  sign === "working" ? (
    <RNHostView matchContents>
      <View style={styles.arc}>
        <Arc size={pointer.arc} />
      </View>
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
  arc: { width: pointer.arc, height: pointer.arc },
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
