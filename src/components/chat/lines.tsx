import { Column, RNHostView, Row } from "@expo/ui";
import { Text as Words } from "@expo/ui/swift-ui";
import {
  background,
  clipShape,
  containerRelativeFrame,
  frame,
  onTapGesture,
  padding,
  textSelection,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";

import { Chips, Pointer } from "@/components/chat/pointer";
import { Markdown } from "@/components/markdown";
import { Album } from "@/components/media/thumb";
import { AskCard } from "@/components/thread/ask-card";
import { Swiped, askKey } from "@/components/thread/messages";
import { Quoted } from "@/components/thread/quote";
import type { Channel, ChannelId } from "@/live/channels";
import { sentNote } from "@/live/general";
import type { Line, Posted, PointerTarget } from "@/live/general";
import type { ReplyTarget, WorkId } from "@/live/tasks";
import { stampOf } from "@/live/thread";
import { theme } from "@/theme";
import { Text, textLook } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

const { bubble, under, pointer } = metrics.chat;

const inBubble = padding({
  leading: bubble.x,
  trailing: bubble.x,
  top: bubble.y,
  bottom: bubble.y,
});

export const Lines = ({
  lines,
  beside,
  onOpen,
  onOpenTask,
  onAnswer,
  onReply,
  onDismiss,
  onRetry,
}: {
  lines: Line[];
  beside: ChannelId | null;
  onOpen: (channel: Channel) => void;
  onOpenTask: (id: WorkId) => void;
  onAnswer: (ask: string, choices: string[]) => void;
  onReply: (quote: ReplyTarget) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Posted) => void;
}) => (
  <>
    {lines.map((line) => {
      if (line.kind === "stamp") {
        return (
          <Text
            key={line.key}
            variant="caption"
            tone="tertiary"
            modifiers={[frame({ maxWidth: Infinity })]}
          >
            {stampOf(line.at)}
          </Text>
        );
      }

      if (line.kind === "ask") {
        const { ask, count, sent } = line;

        return (
          <Swiped
            key={askKey(line)}
            turn={line.turn}
            asked={line}
            onReply={onReply}
            onDismiss={onDismiss}
          >
            <AskCard
              ask={ask}
              {...(count && { count })}
              {...(sent && { sent })}
              onAnswer={(choices) => {
                onAnswer(ask.id, choices);
              }}
              onRetry={onRetry}
            />
          </Swiped>
        );
      }

      if (line.kind === "chex") {
        return (
          <Swiped key={line.key} turn={line.turn} gutter={0} onReply={onReply}>
            <Chex
              line={line}
              beside={beside}
              onOpen={(target) => {
                if ("kind" in target) {
                  onOpen(target);
                } else {
                  onOpenTask(target.id);
                }
              }}
            />
          </Swiped>
        );
      }

      return line.turn ? (
        <Swiped key={line.key} turn={line.turn} gutter={0} onReply={onReply}>
          <Mine line={line} onRetry={onRetry} />
        </Swiped>
      ) : (
        <Mine key={line.key} line={line} onRetry={onRetry} />
      );
    })}
  </>
);

const Chex = ({
  line: { turn, text, linked },
  beside,
  onOpen,
}: {
  line: Extract<Line, { kind: "chex" }>;
  beside: ChannelId | null;
  onOpen: (channel: PointerTarget) => void;
}) => {
  const [one] = linked;

  return (
    <Column
      alignment="start"
      spacing={0}
      modifiers={[
        frame({ maxWidth: bubble.chex.most, alignment: "leading" }),
        padding({ trailing: bubble.chex.free - metrics.chat.gutter }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
      ]}
    >
      {turn.replyTo ? (
        <Column alignment="start" spacing={0} modifiers={[padding({ bottom: under.gap })]}>
          <Quoted quote={turn.replyTo} />
        </Column>
      ) : null}
      {one && linked.length === 1 ? (
        <Pointer channel={one} lit={one.id === beside} onOpen={onOpen} />
      ) : null}
      {linked.length > 1 ? (
        <Column alignment="start" spacing={0} modifiers={[padding({ bottom: pointer.above })]}>
          <Chips channels={linked} onOpen={onOpen} />
        </Column>
      ) : null}
      {text ? (
        <Markdown
          hugs
          selectable
          variant="bubble"
          modifiers={[
            inBubble,
            background(theme.card),
            clipShape("roundedRectangle", radius.bubble),
          ]}
        >
          {text}
        </Markdown>
      ) : null}
    </Column>
  );
};

const Mine = ({
  line: { turn, text, under: said, forwarded, sent },
  onRetry,
}: {
  line: Extract<Line, { kind: "mine" }>;
  onRetry: (sent: Posted) => void;
}) => {
  const note = sent ? sentNote(sent) : said;
  const quote = turn?.replyTo ?? sent?.replyTo;

  return (
    <Column
      alignment="end"
      spacing={under.gap}
      modifiers={[
        frame({ maxWidth: bubble.mine.most, alignment: "trailing" }),
        containerRelativeFrame({
          axes: "horizontal",
          count: 100,
          span: Math.round(bubble.mine.share * 100),
          spacing: 0,
          alignment: "trailing",
        }),
        frame({ maxWidth: Infinity, alignment: "trailing" }),
      ]}
    >
      {quote ? <Quoted quote={quote} /> : null}
      {sent && sent.media.length > 0 ? (
        <RNHostView matchContents>
          <Album media={sent.media} width={metrics.media.turn} side="end" dim={!sent.failed} />
        </RNHostView>
      ) : null}
      {text ? (
        <Words
          modifiers={[
            ...textLook({
              variant: "bubble",
              tone: sent && !sent.failed ? "secondary" : "text",
              paragraph: true,
            }),
            textSelection(true),
            inBubble,
            background(theme.bubble),
            clipShape("roundedRectangle", radius.bubble),
          ]}
        >
          {text}
        </Words>
      ) : null}
      {note === undefined ? null : (
        <Row
          alignment="start"
          spacing={under.hook.before}
          modifiers={[
            frame({ height: under.height }),
            ...(sent?.failed?.again === true
              ? [
                  onTapGesture(() => {
                    onRetry(sent);
                  }),
                ]
              : []),
          ]}
        >
          <Text
            numberOfLines={1}
            variant="note"
            tone={sent?.failed ? "danger" : "secondary"}
            modifiers={[frame({ height: under.height })]}
          >
            {note}
          </Text>
          {forwarded === true ? (
            <RNHostView matchContents>
              <View style={styles.hooked}>
                <View style={styles.hook} />
              </View>
            </RNHostView>
          ) : null}
        </Row>
      )}
    </Column>
  );
};

const styles = StyleSheet.create({
  hooked: { width: under.hook.width + under.hook.edge, height: under.hook.height },
  hook: {
    width: under.hook.width,
    height: under.hook.height,
    borderRightWidth: pointer.hook.stroke,
    borderBottomWidth: pointer.hook.stroke,
    borderBottomRightRadius: pointer.hook.turn,
    borderColor: theme.tertiary,
  },
});
