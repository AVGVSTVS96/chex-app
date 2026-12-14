import { RNHostView, Row } from "@expo/ui";
import { frame } from "@expo/ui/swift-ui/modifiers";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Thumb } from "@/components/media/thumb";
import type { Quote } from "@/live/tasks";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

const { pointer } = metrics.chat;

type Side = "leading" | "trailing";

// WHY: the curve ties the message below to what it answers or where it came from; the label is never the speaker's own words.
export const Hooked = ({
  side = "leading",
  modifiers,
  children,
}: {
  side?: Side;
  modifiers?: ComponentProps<typeof Row>["modifiers"];
  children: ReactNode;
}) => {
  const hook = (
    <RNHostView matchContents>
      <View style={styles.hooked}>
        <View style={[styles.hook, styles[side]]} />
      </View>
    </RNHostView>
  );

  return (
    <Row
      alignment="start"
      spacing={0}
      modifiers={[
        frame({
          height: pointer.height + pointer.above,
          alignment: side === "leading" ? "topLeading" : "topTrailing",
        }),
        ...(modifiers ?? []),
      ]}
    >
      {side === "leading" ? hook : null}
      <Row alignment="center" spacing={0} modifiers={[frame({ height: pointer.height })]}>
        {children}
      </Row>
      {side === "trailing" ? hook : null}
    </Row>
  );
};

export const Quoted = ({ quote, side = "leading" }: { quote: Quote; side?: Side }) => (
  <Hooked side={side}>
    {quote.media && quote.media.length > 0 ? (
      <RNHostView matchContents>
        <View style={styles.media}>
          {quote.media.map((item, index) => (
            <Thumb key={index} media={item} width={pointer.height} corner={radius.thumb} square />
          ))}
        </View>
      </RNHostView>
    ) : null}
    <Text numberOfLines={1} variant="note" tone="secondary">
      {quote.text}
    </Text>
  </Hooked>
);

const styles = StyleSheet.create({
  media: { flexDirection: "row", gap: pointer.gap, paddingRight: pointer.gap },
  hooked: { width: pointer.inset, height: pointer.height + pointer.above },
  hook: {
    position: "absolute",
    top: pointer.hook.top,
    width: pointer.hook.width,
    height: pointer.hook.height,
    borderTopWidth: pointer.hook.stroke,
    borderColor: theme.tertiary,
  },
  leading: {
    left: pointer.hook.inset,
    borderLeftWidth: pointer.hook.stroke,
    borderTopLeftRadius: pointer.hook.turn,
  },
  trailing: {
    right: pointer.hook.inset,
    borderRightWidth: pointer.hook.stroke,
    borderTopRightRadius: pointer.hook.turn,
  },
});
