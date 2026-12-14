import { Column, Icon, Row } from "@expo/ui";
import { Button, Circle, HStack } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  opacity,
  padding,
  shapes,
  strokeBorder,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { ReactNode } from "react";
import { Alert } from "react-native";

import { Failure } from "@/components/tasks/parts";
import { openURL, useFailures } from "@/hooks/use-failures";
import { useNow } from "@/hooks/use-now";
import type { Sent } from "@/hooks/use-sends";
import type { Answer } from "@/live/chat";
import type { AskTurn } from "@/live/tasks";
import { askAction } from "@/live/thread";
import { motion } from "@/motion";
import { hairline, theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

import { Press } from "../../../modules/rows";

const { slip } = metrics.thread;
const { head, tile, closed } = slip;

interface Props {
  ask: AskTurn;
  count?: { index: number; total: number };
  sent?: Sent;
  onAnswer: (answer: Answer) => void;
  onRetry: (sent: Sent) => void;
}

export const AskCard = ({ ask, count, sent, onAnswer, onRetry }: Props) => {
  if (sent?.failed) {
    return <NotSent ask={ask} sent={sent} failed={sent.failed} onRetry={onRetry} />;
  }

  if (sent) {
    return (
      <Settled
        question={ask.question}
        answer={sent.text}
        state={sent.settles?.answer === null ? "dismissed" : "answered"}
        sending
      />
    );
  }

  if (ask.state === "open") {
    return <Open ask={ask} {...(count && { count })} onAnswer={onAnswer} />;
  }

  return (
    <Settled question={ask.question} answer={ask.choices?.join(", ") ?? ""} state={ask.state} />
  );
};

const Open = ({ ask, count, onAnswer }: Pick<Props, "ask" | "count" | "onAnswer">) => {
  const [ticked, setTicked] = useState<string[]>([]);

  const beside =
    ask.options.length === 2 && ask.options.every((option) => option.length <= tile.short);

  const press = (option: string) => {
    if (!ask.multiple) {
      onAnswer({ choices: [option] });

      return;
    }

    setTicked((now) =>
      now.includes(option) ? now.filter((one) => one !== option) : [...now, option],
    );
  };

  const tiles = ask.options.map((option) => (
    <Tile
      key={option}
      label={option}
      pick={option === ask.pick}
      ticked={ticked.includes(option)}
      centered={beside}
      onPress={() => {
        press(option);
      }}
    />
  ));

  return (
    <Card testID={`ask-${ask.id}`}>
      <Column
        alignment="start"
        spacing={head.gap}
        modifiers={[
          padding({
            top: head.top,
            leading: head.side,
            trailing: head.side,
            bottom: head.below,
          }),
        ]}
      >
        <Row alignment="center" spacing={head.mark}>
          <Circle
            modifiers={[frame({ width: head.dot, height: head.dot }), foregroundStyle(theme.needs)]}
          />
          <Text
            numberOfLines={1}
            variant="note"
            tone="needs"
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            Needs you
          </Text>
          <Button
            label="Write"
            systemImage="square.and.pencil"
            testID="ask-write"
            modifiers={[accessibilityLabel("Answer in words")]}
            onPress={() => {
              Alert.prompt("Answer in words", ask.question, [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Answer",
                  onPress: (value) => {
                    const text = value?.trim();

                    if (text !== undefined && text !== "") {
                      onAnswer({ text });
                    }
                  },
                },
              ]);
            }}
          />
          {count && count.total > 1 ? (
            <Text numberOfLines={1} variant="note" tone="secondary">
              {`${count.index} of ${count.total}`}
            </Text>
          ) : null}
        </Row>
        <Text variant="words" weight="medium">
          {ask.question}
        </Text>
        {ask.url !== undefined || ask.expiresAt !== undefined ? <Action ask={ask} /> : null}
      </Column>
      <Column alignment="start" spacing={tile.gap}>
        {beside ? (
          <HStack alignment="center" spacing={tile.gap}>
            {tiles}
          </HStack>
        ) : (
          tiles
        )}
        {ticked.length ? (
          <Tile
            label={`Answer with ${ticked.length}`}
            solid
            centered
            onPress={() => {
              onAnswer({ choices: ask.options.filter((option) => ticked.includes(option)) });
            }}
          />
        ) : null}
      </Column>
    </Card>
  );
};

const Action = ({ ask }: { ask: AskTurn }) => {
  const now = useNow(ask.expiresAt !== undefined, Date.parse(ask.expiresAt ?? ""));
  const { link, note } = askAction(ask, now);
  const { failed, attempt } = useFailures();

  return (
    <>
      {link ? (
        <Button
          testID={`ask-link-${ask.id}`}
          label={link.label}
          systemImage="arrow.up.right"
          onPress={() => {
            if (askAction(ask).link) {
              void attempt("link", "Not opened", async () => {
                await openURL(link.url);
              });
            }
          }}
        />
      ) : null}
      {note === undefined ? null : (
        <Text variant="note" tone="secondary">
          {note}
        </Text>
      )}
      <Failure text={failed.link} />
    </>
  );
};

const saysOf = (label: string, pick: boolean, ticked: boolean) =>
  [label, ...(pick ? ["chex’s pick"] : []), ...(ticked ? ["chosen"] : [])].join(", ");

const Tile = ({
  label,
  pick = false,
  ticked = false,
  solid = false,
  centered,
  onPress,
}: {
  label: string;
  pick?: boolean;
  ticked?: boolean;
  solid?: boolean;
  centered: boolean;
  onPress: () => void;
}) => {
  const fill = ticked ? theme.accentMuted : theme.quiet;

  return (
    <Press
      scale={motion.press.row.answer}
      duration={motion.press.row.duration}
      onPress={onPress}
      modifiers={[
        accessibilityLabel(saysOf(label, pick, ticked)),
        accessibilityIdentifier(`answer-${label}`),
      ]}
    >
      <Row
        alignment="center"
        spacing={tile.x}
        modifiers={[
          padding({ leading: tile.x, trailing: tile.x, top: tile.y, bottom: tile.y }),
          frame({ maxWidth: Infinity, minHeight: tile.height }),
          background(solid ? theme.prominent : fill),
          clipShape("roundedRectangle", radius.block),
          ...(pick
            ? [
                strokeBorder({
                  content: theme.accent,
                  style: { lineWidth: hairline },
                  shape: "roundedRectangle",
                  cornerRadius: radius.block,
                }),
              ]
            : []),
          contentShape(shapes.rectangle()),
        ]}
      >
        <Text
          variant={solid ? "headline" : "body"}
          tone={solid ? "onProminent" : "text"}
          {...(centered && { align: "center" })}
          modifiers={[frame({ maxWidth: Infinity, alignment: centered ? "center" : "leading" })]}
        >
          {label}
        </Text>
        {ticked ? <Icon name="checkmark" size={metrics.symbol.pick} color={theme.accent} /> : null}
      </Row>
    </Press>
  );
};

const Settled = ({
  question,
  answer,
  state,
  sending = false,
}: {
  question: string;
  answer: string;
  state: Exclude<AskTurn["state"], "open">;
  sending?: boolean;
}) => (
  <Card dim={sending}>
    <Row
      alignment="center"
      spacing={closed.mark}
      modifiers={[
        padding({ leading: closed.x, trailing: closed.x, top: closed.y, bottom: closed.y }),
      ]}
    >
      <Column
        alignment="start"
        spacing={closed.gap}
        modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
      >
        <Text
          numberOfLines={answer ? 1 : 2}
          variant="detail"
          tone={state === "answered" ? "secondary" : "tertiary"}
        >
          {question}
        </Text>
        {answer ? (
          <Text numberOfLines={2} variant="headline">
            {answer}
          </Text>
        ) : null}
      </Column>
      {state === "answered" ? (
        <Icon name="checkmark" size={metrics.symbol.pick} color={theme.secondary} />
      ) : (
        <Text numberOfLines={1} variant="note" tone="tertiary">
          {state.charAt(0).toUpperCase() + state.slice(1)}
        </Text>
      )}
    </Row>
  </Card>
);

const NotSent = ({
  ask,
  sent,
  failed,
  onRetry,
}: {
  ask: AskTurn;
  sent: Sent;
  failed: NonNullable<Sent["failed"]>;
  onRetry: (sent: Sent) => void;
}) => {
  const card = (
    <Card>
      <Column
        alignment="start"
        spacing={closed.gap}
        modifiers={[
          padding({ leading: closed.x, trailing: closed.x, top: closed.y, bottom: closed.y }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          contentShape(shapes.rectangle()),
        ]}
      >
        <Text numberOfLines={1} variant="detail" tone="danger">
          {failed.again ? "Not sent · Tap to try again" : failed.why}
        </Text>
        <Text numberOfLines={2} variant="headline">
          {sent.text || ask.question}
        </Text>
      </Column>
    </Card>
  );

  return failed.again ? (
    <Press
      scale={motion.press.row.scale}
      duration={motion.press.row.duration}
      onPress={() => {
        onRetry(sent);
      }}
    >
      {card}
    </Press>
  ) : (
    card
  );
};

const Card = ({
  dim = false,
  testID,
  children,
}: {
  dim?: boolean;
  testID?: string;
  children: ReactNode;
}) => (
  <Column
    alignment="start"
    spacing={0}
    modifiers={[
      padding({ all: slip.pad }),
      frame({ maxWidth: Infinity, alignment: "leading" }),
      background(theme.card),
      clipShape("roundedRectangle", radius.capsule),
      ...(dim ? [opacity(slip.sending)] : []),
      ...(testID === undefined ? [] : [accessibilityIdentifier(testID)]),
    ]}
  >
    {children}
  </Column>
);
