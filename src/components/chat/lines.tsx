import { Column, RNHostView, Row } from "@expo/ui";
import { Text as Words } from "@expo/ui/swift-ui";
import {
  background,
  clipShape,
  containerRelativeFrame,
  contentShape,
  frame,
  onTapGesture,
  padding,
  shapes,
  textSelection,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";

import { Chips, Pointer } from "@/components/chat/pointer";
import { Album } from "@/components/media/thumb";
import { AskCard } from "@/components/thread/ask-card";
import { Assistant, Stamp, Swiped, askKey, inBubble } from "@/components/thread/messages";
import { Quoted } from "@/components/thread/quote";
import { sentNote } from "@/live/general";
import type { Line, Posted, PointerTarget } from "@/live/general";
import type { ReplyTarget } from "@/live/tasks";
import { theme } from "@/theme";
import { Text, textLook } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

const { bubble, under, pointer } = metrics.chat;

export const Lines = ({
  lines,
  beside,
  onOpen,
  onAnswer,
  onReply,
  onDismiss,
  onRetry,
}: {
  lines: Line[];
  beside: PointerTarget["id"] | null;
  onOpen: (id: PointerTarget["id"]) => void;
  onAnswer: (ask: string, choices: string[]) => void;
  onReply: (quote: ReplyTarget) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Posted) => void;
}) => (
  <>
    {lines.map((line) => {
      if (line.kind === "stamp") {
        return <Stamp key={line.key} text={line.text} />;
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
        const { linked, turn, text } = line;
        const [one] = linked;

        return (
          <Swiped key={line.key} turn={turn} gutter={0} onReply={onReply}>
            <Assistant turn={turn} text={text} gutter={0}>
              {one && linked.length === 1 ? (
                <Pointer channel={one} lit={one.id === beside} onOpen={onOpen} />
              ) : null}
              {linked.length > 1 ? (
                <Column
                  alignment="start"
                  spacing={0}
                  modifiers={[padding({ bottom: pointer.above })]}
                >
                  <Chips channels={linked} onOpen={onOpen} />
                </Column>
              ) : null}
            </Assistant>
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
          span: bubble.mine.span,
          spacing: 0,
          alignment: "trailing",
        }),
        frame({ maxWidth: Infinity, alignment: "trailing" }),
        contentShape(shapes.rectangle()),
      ]}
    >
      {quote ? <Quoted quote={quote} side="trailing" /> : null}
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
