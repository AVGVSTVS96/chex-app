import { Column, Icon, RNHostView, Row, TextInput } from "@expo/ui";
import type { TextInputRef } from "@expo/ui";
import {
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { RefObject } from "react";
import type { SFSymbol } from "sf-symbols-typescript";

import { AddMedia } from "@/components/media/add-media";
import { Waiting } from "@/components/media/waiting";
import { useDraft } from "@/hooks/use-draft";
import { MOST } from "@/live/media";
import type { Picked } from "@/live/media";
import { theme } from "@/theme";
import { labelOf, metrics, radius, space, touch } from "@/ui/tokens";

const { field, gutter } = metrics.chat;

const button = [frame({ width: touch.inner, height: touch.inner }), contentShape(shapes.circle())];

export const Composer = ({
  field: input,
  draft,
  foot,
  onSend,
  onCall,
}: {
  field: RefObject<TextInputRef | null>;
  draft: string;
  foot: number;
  onSend: (text: string, media: Picked[]) => void;
  onCall: () => void;
}) => {
  const { first, keep } = useDraft(draft);
  const [text, setText] = useState(first);
  const [media, setMedia] = useState<Picked[]>([]);
  const [typing, setTyping] = useState(false);
  const words = text.trim();
  const sends = !!words || !!media.length;

  const send = () => {
    onSend(words, media);
    setMedia([]);
    setText("");
    keep("");
    input.current?.clear();
  };

  return (
    <Column
      alignment="start"
      spacing={space[2]}
      modifiers={[
        padding({
          leading: field.leading,
          trailing: field.trailing,
          top: field.trailing,
          bottom: field.trailing,
        }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        glassEffect({
          glass: { variant: "regular" },
          shape: "roundedRectangle",
          cornerRadius: radius.field,
        }),
        padding({
          leading: gutter,
          trailing: gutter,
          bottom: typing ? metrics.dock.lift : foot,
        }),
      ]}
    >
      {media.length ? (
        <RNHostView matchContents={{ vertical: true }}>
          <Waiting
            media={media}
            onRemove={(at) => {
              setMedia((now) => now.filter((_, i) => i !== at));
            }}
          />
        </RNHostView>
      ) : null}
      <Row alignment="end" spacing={field.gap} modifiers={[frame({ maxWidth: Infinity })]}>
        <AddMedia
          testID="thread-add"
          label="Add a photo or video"
          most={MOST - media.length}
          sends={false}
          onChoose={() => {
            input.current?.blur();
          }}
          onAdd={(more) => {
            setMedia((now) => [...now, ...more].slice(0, MOST));
          }}
        >
          <Row alignment="center" spacing={0} modifiers={button}>
            <Icon name="plus" size={metrics.symbol.regular} color={theme.text} />
          </Row>
        </AddMedia>
        <TextInput
          ref={input}
          multiline
          defaultValue={first}
          placeholder="Message hex"
          placeholderTextColor={theme.secondary}
          cursorColor={theme.accent}
          onChangeText={(now) => {
            setText(now);
            keep(now);
          }}
          onFocus={() => {
            setTyping(true);
          }}
          onBlur={() => {
            setTyping(false);
          }}
          textStyle={labelOf("body")}
          testID="thread-input"
          modifiers={[
            foregroundStyle(theme.text),
            lineLimit(field.lines),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            padding({ leading: field.after, top: field.text, bottom: field.text }),
          ]}
        />
        {sends ? (
          <Prominent icon="arrow.up" label="Send" testID="thread-send" onPress={send} />
        ) : (
          <Prominent icon="waveform" label="Call hex" testID="chat-call" onPress={onCall} />
        )}
      </Row>
    </Column>
  );
};

const Prominent = ({
  icon,
  label,
  testID,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  testID: string;
  onPress: () => void;
}) => (
  <Row
    alignment="center"
    spacing={0}
    onPress={onPress}
    testID={testID}
    modifiers={[
      ...button,
      background(theme.prominent),
      clipShape("circle"),
      accessibilityLabel(label),
    ]}
  >
    <Icon name={icon} size={field.glyph} color={theme.onProminent} />
  </Row>
);
