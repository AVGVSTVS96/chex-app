import { Column, RNHostView, Row } from "@expo/ui";
import { Button, Capsule, HStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  containerRelativeFrame,
  contentShape,
  foregroundStyle,
  frame,
  onTapGesture,
  opacity,
  padding,
  shapes,
  textSelection,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";

import { Markdown } from "@/components/markdown";
import { Media } from "@/components/tasks/said";
import { ResourceCard } from "@/components/thread/resource-card";
import type { Sent } from "@/hooks/use-thread";
import type { Ask } from "@/live/channels";
import { said } from "@/live/chat";
import type { Shown } from "@/live/media";
import type { ChatTurn } from "@/live/tasks";
import { stampOf } from "@/live/thread";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { gutters, metrics, radius, space } from "@/ui/tokens";

const { bubble, under, prose, ask: answers } = metrics.thread;

export const Stamp = ({ at }: { at: string }) => (
  <Text variant="caption" tone="tertiary" modifiers={[frame({ maxWidth: Infinity })]}>
    {stampOf(at)}
  </Text>
);

export const Said = ({
  turn,
  onDrawer,
}: {
  turn: ChatTurn;
  onDrawer: (() => void) | undefined;
}) => {
  const one = said(turn);

  if (one.kind === "event") {
    return (
      <Yours>
        <Text numberOfLines={3} variant="note" tone="secondary">
          {one.text ? `${one.label} · ${one.text}` : one.label}
        </Text>
      </Yours>
    );
  }

  if (one.kind === "me") {
    return (
      <Yours>
        <Bubble text={one.text} media={turn.media ?? []} />
        {turn.via ? (
          <Under hooked>
            <Text numberOfLines={1} variant="note" tone="secondary">
              {`${turn.via.forwarded ? "Forwarded from" : "From"} ${turn.via.name}`}
            </Text>
          </Under>
        ) : null}
      </Yours>
    );
  }

  return (
    <Chexs>
      <Media media={turn.media ?? []} size="turn" side="start" />
      {one.text ? <Prose>{one.text}</Prose> : null}
      {(turn.files ?? []).map((file) => (
        <ResourceCard key={file.id} file={file} onPress={onDrawer} />
      ))}
    </Chexs>
  );
};

export const Sending = ({ sent, onRetry }: { sent: Sent; onRetry: () => void }) => (
  <Yours>
    <Bubble text={sent.text} media={sent.media} dim={!sent.failed} />
    <Under>
      <Text
        numberOfLines={1}
        variant="note"
        tone={sent.failed ? "danger" : "tertiary"}
        modifiers={sent.failed?.again === true ? [onTapGesture(onRetry)] : []}
      >
        {noteOf(sent)}
      </Text>
    </Under>
  </Yours>
);

const noteOf = ({ failed }: Sent) => {
  if (!failed) {
    return "Sending";
  }

  return failed.again ? "Not sent · Tap to try again" : failed.why;
};

export const Asked = ({
  ask,
  onAnswer,
}: {
  ask: Ask;
  onAnswer: ((choices: string[]) => void) | undefined;
}) => {
  const [chosen, setChosen] = useState<string[]>([]);

  const rows = ask.options.flatMap((_, i) =>
    i % answers.across === 0 ? [ask.options.slice(i, i + answers.across)] : [],
  );

  const press = (option: string) => {
    if (!ask.multiple) {
      onAnswer?.([option]);

      return;
    }

    setChosen((now) =>
      now.includes(option) ? now.filter((one) => one !== option) : [...now, option],
    );
  };

  return (
    <Chexs spacing={answers.gap}>
      <Prose>{ask.question}</Prose>
      {onAnswer ? (
        <Column alignment="start" spacing={answers.between}>
          {rows.map((row) => (
            <HStack key={row.join("\n")} alignment="center" spacing={answers.between}>
              {row.map((option) => (
                <Answer
                  key={option}
                  label={option}
                  lit={chosen.includes(option) || (!ask.multiple && option === ask.pick)}
                  says={chosen.includes(option) ? `${option}, chosen` : option}
                  onPress={() => {
                    press(option);
                  }}
                />
              ))}
            </HStack>
          ))}
          {chosen.length ? (
            <Answer
              label="Send"
              solid
              onPress={() => {
                onAnswer(ask.options.filter((option) => chosen.includes(option)));
              }}
            />
          ) : null}
        </Column>
      ) : null}
      {onAnswer && ask.pick !== undefined ? (
        <Text numberOfLines={1} variant="caption" tone="secondary">
          {`chex would pick ${ask.pick}`}
        </Text>
      ) : null}
    </Chexs>
  );
};

const Answer = ({
  label,
  says = label,
  lit = false,
  solid = false,
  onPress,
}: {
  label: string;
  says?: string;
  lit?: boolean;
  solid?: boolean;
  onPress: () => void;
}) => (
  <Button
    onPress={onPress}
    testID={`answer-${label}`}
    modifiers={[
      buttonStyle("plain"),
      accessibilityLabel(says),
      accessibilityAddTraits(["isButton"]),
    ]}
  >
    <ZStack
      alignment="center"
      modifiers={[
        frame({ height: answers.height }),
        frame({ maxWidth: answers.widest }),
        contentShape(shapes.capsule()),
      ]}
    >
      <Capsule
        modifiers={[
          foregroundStyle(solid ? theme.prominent : theme.accent),
          ...(solid ? [] : [opacity(lit ? answers.pick : answers.fill)]),
        ]}
      />
      <Text
        numberOfLines={1}
        variant="answer"
        tone={solid ? "onProminent" : "accent"}
        modifiers={[padding({ leading: space[3], trailing: space[3] })]}
      >
        {label}
      </Text>
    </ZStack>
  </Button>
);

const Yours = ({ children }: { children: ReactNode }) => (
  <Column
    alignment="end"
    spacing={under.gap}
    modifiers={[
      containerRelativeFrame({
        axes: "horizontal",
        count: 100,
        span: bubble.share,
        spacing: 0,
        alignment: "trailing",
      }),
      frame({ maxWidth: Infinity, alignment: "trailing" }),
      padding({ trailing: gutters.thread }),
    ]}
  >
    {children}
  </Column>
);

const Chexs = ({ spacing = space[3], children }: { spacing?: number; children: ReactNode }) => (
  <Column
    alignment="start"
    spacing={spacing}
    modifiers={[
      padding({ leading: gutters.thread + prose.inset, trailing: gutters.thread + prose.inset }),
      frame({ maxWidth: Infinity, alignment: "leading" }),
    ]}
  >
    {children}
  </Column>
);

const Prose = ({ children }: { children: string }) => (
  <Markdown
    selectable
    variant="words"
    gap={prose.paragraphs}
    modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
  >
    {children}
  </Markdown>
);

const Bubble = ({ text, media, dim = false }: { text: string; media: Shown[]; dim?: boolean }) => (
  <Column alignment="end" spacing={space[1]}>
    <Media media={media} size="turn" dim={dim} />
    {text ? (
      <Text
        tone={dim ? "secondary" : "text"}
        modifiers={[
          textSelection(true),
          padding({ leading: bubble.x, trailing: bubble.x, top: bubble.y, bottom: bubble.y }),
          background(theme.bubble),
          clipShape("roundedRectangle", radius.bubble),
        ]}
      >
        {text}
      </Text>
    ) : null}
  </Column>
);

const Under = ({ hooked = false, children }: { hooked?: boolean; children: ReactNode }) => (
  <Row
    alignment="start"
    spacing={under.hook.gap}
    modifiers={[
      frame({ height: under.height, alignment: "top" }),
      padding({ leading: space[2], trailing: hooked ? under.hook.inset : space[3] }),
    ]}
  >
    <Column alignment="end" spacing={0} modifiers={[padding({ top: under.gap })]}>
      {children}
    </Column>
    {hooked ? (
      <RNHostView matchContents>
        <View
          style={{
            width: under.hook.width,
            height: under.hook.height,
            borderColor: theme.tertiary,
            borderRightWidth: under.hook.stroke,
            borderBottomWidth: under.hook.stroke,
            borderBottomRightRadius: radius.mark,
          }}
        />
      </RNHostView>
    ) : null}
  </Row>
);
