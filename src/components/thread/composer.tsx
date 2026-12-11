import { Column, Icon, RNHostView, Row, TextInput } from "@expo/ui";
import type { TextInputRef } from "@expo/ui";
import { Button, Circle, RoundedRectangle, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useContext, useEffect, useState } from "react";
import type { RefObject } from "react";

import { AddMedia } from "@/components/media/add-media";
import { Waiting } from "@/components/media/waiting";
import { Typing } from "@/components/tasks/pages";
import { Quoted } from "@/components/thread/quote";
import { useDraft } from "@/hooks/use-draft";
import { MOST } from "@/live/media";
import type { Picked } from "@/live/media";
import type { ReplyTarget } from "@/live/tasks";
import { theme } from "@/theme";
import { gutters, labelOf, metrics, radius, space } from "@/ui/tokens";

const { field, quote: strip } = metrics.thread;

export const Composer = ({
  input,
  draft,
  placeholder,
  idle,
  foot,
  quote,
  onUnquote,
  onSend,
}: {
  input: RefObject<TextInputRef | null>;
  draft: string;
  placeholder: string;
  idle?: Idle | undefined;
  foot: number;
  quote?: ReplyTarget | undefined;
  onUnquote?: (() => void) | undefined;
  onSend: (text: string, media: Picked[]) => void;
}) => {
  const { first, keep } = useDraft(draft);
  const [text, setText] = useState(first);
  const [media, setMedia] = useState<Picked[]>([]);
  const [typing, setTyping] = useState(false);
  const typingHere = useContext(Typing);
  const words = text.trim();
  const sends = !!words || media.length > 0;
  const replyingTo = quote?.id;

  useEffect(() => {
    if (replyingTo !== undefined) {
      input.current?.focus();
    }
  }, [input, replyingTo]);

  const send = () => {
    onSend(words, media);
    setMedia([]);
    setText("");
    keep("");
    input.current?.clear();
  };

  return (
    <Row
      alignment="end"
      spacing={field.between}
      modifiers={[
        padding({
          leading: field.leading,
          trailing: field.trailing,
          top: field.edge,
          bottom: field.edge,
        }),
        frame({ minHeight: field.height }),
        frame({ maxWidth: Infinity }),
        glassEffect({
          glass: { variant: "regular" },
          shape: "roundedRectangle",
          cornerRadius: radius.group,
        }),
        padding({
          leading: gutters.dock,
          trailing: gutters.dock,
          bottom: typing ? metrics.dock.lift : foot,
        }),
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
            frame({ width: field.button, height: field.button }),
            contentShape(shapes.circle()),
          ]}
        >
          <Icon name="plus" size={metrics.symbol.row} color={theme.text} />
        </Row>
      </AddMedia>
      <Column
        alignment="start"
        spacing={space[2]}
        modifiers={[
          padding({ leading: field.after, top: field.text, bottom: field.text }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
        ]}
      >
        {quote ? (
          <Row alignment="center" spacing={0} modifiers={[frame({ height: strip.strip })]}>
            <Row
              alignment="center"
              spacing={0}
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              <Quoted quote={quote} />
            </Row>
            <Button
              {...(onUnquote && { onPress: onUnquote })}
              testID="thread-unquote"
              modifiers={[buttonStyle("plain"), accessibilityLabel("Cancel reply")]}
            >
              <Row
                alignment="center"
                spacing={0}
                modifiers={[
                  frame({ width: strip.strip, height: strip.strip }),
                  contentShape(shapes.rectangle()),
                ]}
              >
                <Icon name="xmark" size={metrics.symbol.mark} color={theme.secondary} />
              </Row>
            </Button>
          </Row>
        ) : null}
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
          placeholder={placeholder}
          placeholderTextColor={theme.secondary}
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
            lineLimit(field.lines),
            frame({ maxWidth: Infinity, alignment: "leading" }),
          ]}
        />
      </Column>
      {sends ? <Act label="Send" testID="thread-send" onPress={send} /> : null}
      {idle && !sends ? <Act {...idle} /> : null}
    </Row>
  );
};

// WHY: what the field's button does with nothing to send: a thread stops its turn, Chat calls chex.
export interface Idle {
  label: "Stop" | "Call chex";
  testID: string;
  onPress: () => void;
}

const GLYPHS = { Send: "arrow.up", "Call chex": "waveform" } as const;

const Act = ({
  label,
  testID,
  onPress,
}: {
  label: "Send" | Idle["label"];
  testID: string;
  onPress: () => void;
}) => (
  <Button
    onPress={onPress}
    testID={testID}
    modifiers={[buttonStyle("plain"), accessibilityLabel(label)]}
  >
    <ZStack
      alignment="center"
      modifiers={[
        frame({ width: field.button, height: field.button }),
        contentShape(shapes.circle()),
      ]}
    >
      <Circle modifiers={[foregroundStyle(theme.prominent)]} />
      {label === "Stop" ? (
        <RoundedRectangle
          cornerRadius={radius.stop}
          modifiers={[
            frame({ width: field.stop, height: field.stop }),
            foregroundStyle(theme.onProminent),
          ]}
        />
      ) : (
        <Icon name={GLYPHS[label]} size={field.glyph} color={theme.onProminent} />
      )}
    </ZStack>
  </Button>
);
