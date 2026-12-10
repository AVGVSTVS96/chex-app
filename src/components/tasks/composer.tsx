import { Column, Icon, RNHostView, Row, TextInput } from "@expo/ui";
import type { TextInputRef } from "@expo/ui";
import {
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useContext, useEffect, useState } from "react";
import type { RefObject } from "react";

import { AddMedia } from "@/components/media/add-media";
import { Waiting } from "@/components/media/waiting";
import { Typing } from "@/components/tasks/pages";
import { useDraft } from "@/hooks/use-draft";
import { MOST } from "@/live/media";
import type { Picked } from "@/live/media";
import { theme } from "@/theme";
import { labelOf, metrics, radius, space } from "@/ui/tokens";

export const Composer = ({
  field: input,
  draft,
  title,
  working,
  focus,
  foot,
  onSend,
  onStop,
}: {
  field: RefObject<TextInputRef | null>;
  draft: string;
  title: string;
  working: boolean;
  focus: boolean;
  foot: number;
  onSend: (text: string, media: Picked[]) => void;
  onStop: () => void;
}) => {
  const { first, keep } = useDraft(draft);
  const [text, setText] = useState(first);
  const [media, setMedia] = useState<Picked[]>([]);
  const [typing, setTyping] = useState(false);
  const typingHere = useContext(Typing);
  useEffect(() => {
    const wait = focus ? setTimeout(() => input.current?.focus(), 350) : undefined;

    return () => {
      clearTimeout(wait);
    };
  }, [focus]);
  const words = text.trim();
  const stops = working && !text && !media.length;
  const lit = stops || !!words || !!media.length;

  const send = () => {
    if (stops) {
      onStop();

      return;
    }

    if (!words && !media.length) {
      return;
    }

    onSend(words, media);
    setMedia([]);
    setText("");
    keep("");
    input.current?.clear();
  };

  return (
    <Row
      alignment="end"
      spacing={space[2]}
      modifiers={[
        padding({
          leading: metrics.dock.gutter,
          trailing: metrics.dock.gutter,
          top: space[2],
          bottom: typing ? metrics.dock.lift : Math.max(space[4], foot),
        }),
        frame({ maxWidth: Infinity }),
      ]}
    >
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
        <Row
          alignment="center"
          spacing={0}
          modifiers={[
            frame({ width: metrics.field, height: metrics.field }),
            background(theme.surface),
            clipShape("circle"),
            contentShape(shapes.circle()),
          ]}
        >
          <Icon name="plus" size={metrics.symbol.row} color={theme.text} />
        </Row>
      </AddMedia>
      <Column
        alignment="start"
        spacing={space[3]}
        modifiers={[
          padding({
            leading: media.length ? space[2] : space[5],
            trailing: space[5],
            top: media.length ? space[2] : space[4],
            bottom: space[4],
          }),
          frame({ minHeight: metrics.field }),
          frame({ maxWidth: Infinity }),
          background(theme.surface),
          clipShape("roundedRectangle", radius.field),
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
        <TextInput
          ref={input}
          multiline
          defaultValue={first}
          placeholder={`Message ${title}`}
          placeholderTextColor={theme.tertiary}
          cursorColor={theme.accent}
          onChangeText={(now) => {
            setText(now);
            keep(now);
          }}
          onFocus={() => {
            setTyping(true);
            typingHere?.(true);
          }}
          onBlur={() => {
            setTyping(false);
            typingHere?.(false);
          }}
          textStyle={labelOf("body")}
          testID="thread-input"
          modifiers={[
            foregroundStyle(theme.text),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            ...(media.length ? [padding({ leading: space[3] })] : []),
          ]}
        />
      </Column>
      <Row
        alignment="center"
        spacing={0}
        onPress={send}
        testID="thread-send"
        modifiers={[
          frame({ width: metrics.field, height: metrics.field }),
          background(lit ? theme.prominent : theme.surface),
          clipShape("circle"),
          contentShape(shapes.circle()),
          accessibilityLabel(stops ? "Stop" : "Send"),
        ]}
      >
        <Icon
          name={stops ? "stop.fill" : "arrow.up"}
          size={stops ? 14 : 18}
          color={lit ? theme.onProminent : theme.tertiary}
        />
      </Row>
    </Row>
  );
};
