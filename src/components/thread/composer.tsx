import { Column, Icon, RNHostView, Row, Spacer, TextInput } from "@expo/ui";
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
  onGeometryChange,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useContext, useEffect, useState } from "react";
import type { RefObject } from "react";

import { AddMedia } from "@/components/media/add-media";
import { Waiting } from "@/components/media/waiting";
import { ModelMenu } from "@/components/thread/model-menu";
import { Quoted } from "@/components/thread/quote";
import type { ModelChoice } from "@/hooks/use-agent";
import { useDraft } from "@/hooks/use-draft";
import { Showing } from "@/hooks/use-field";
import { MOST } from "@/live/media";
import type { Picked } from "@/live/media";
import type { ReplyTarget } from "@/live/tasks";
import { theme } from "@/theme";
import { gutters, labelOf, metrics, radius, space } from "@/ui/tokens";

const { field, quote: strip } = metrics.thread;

export type Send = (
  text: string,
  media: Picked[],
  replyTo?: ReplyTarget,
  fresh?: boolean,
) => boolean;

export const Composer = ({
  input,
  draft,
  placeholder,
  idle,
  foot,
  model,
  quote,
  onUnquote,
  onSend,
}: {
  input: RefObject<TextInputRef | null>;
  draft: string;
  placeholder: string;
  idle?: Idle | undefined;
  foot: number;
  model?: ModelChoice | undefined;
  quote?: ReplyTarget | undefined;
  onUnquote?: (() => void) | undefined;
  onSend: Send | undefined;
}) => {
  const { text, media, value, keep, setMedia, clear } = useDraft(draft);
  const [typing, setTyping] = useState(false);
  const showing = useContext(Showing);
  const words = text.trim();
  const sends = !!words || media.length > 0;
  const replyingTo = quote?.id;
  // WHY: a saved draft that starts narrow keeps the extra height after it widens.
  const [wrapped, setWrapped] = useState(text !== "");
  const [tail, setTail] = useState<number>(field.button);

  // WHY: text that wraps beside the buttons can fit once it has the full width. Stay tall until it's cleared.
  if (wrapped && text === "") {
    setWrapped(false);
  }

  const tall = !!quote || media.length > 0 || wrapped;

  useEffect(() => {
    if (showing && replyingTo !== undefined) {
      input.current?.focus();
    }
  }, [input, replyingTo]);

  const send = () => {
    if (onSend?.(words, media, quote) === true) {
      clear();
    }
  };

  const act = sends ? ({ label: "Send", testID: "thread-send", onPress: send } as const) : idle;

  return (
    <ZStack
      alignment="bottom"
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
      <Column
        alignment="start"
        spacing={space[2]}
        modifiers={[
          padding({
            leading: tall ? field.inset : field.button + field.between + field.after,
            trailing: tall ? field.inset : tail,
            top: field.text,
            bottom: tall ? field.button + field.between : field.text,
          }),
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
          value={value}
          placeholder={placeholder}
          placeholderTextColor={theme.secondary}
          cursorColor={theme.accent}
          onChangeText={keep}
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
            onGeometryChange(({ height }) => {
              if (height > field.wraps) {
                setWrapped(true);
              }
            }),
          ]}
        />
      </Column>
      <Row alignment="center" spacing={field.between}>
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
        <Spacer flexible />
        <Row
          alignment="center"
          spacing={field.between}
          modifiers={[
            onGeometryChange(({ width }) => {
              setTail(width);
            }),
          ]}
        >
          {model ? <ModelMenu choice={model} full={tall} /> : null}
          {onSend && act ? <Act {...act} /> : null}
        </Row>
      </Row>
    </ZStack>
  );
};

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
