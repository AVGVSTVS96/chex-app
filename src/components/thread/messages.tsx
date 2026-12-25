import { Column, RNHostView, Row } from "@expo/ui";
import {
  background,
  clipShape,
  containerRelativeFrame,
  contentShape,
  frame,
  padding,
  shapes,
  textSelection,
} from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";
import { View } from "react-native";

import { Markdown } from "@/components/markdown";
import { Media } from "@/components/tasks/said";
import { AskCard } from "@/components/thread/ask-card";
import { Quoted } from "@/components/thread/quote";
import { ResourceCard } from "@/components/thread/resource-card";
import { SendStatus } from "@/components/thread/send-status";
import type { Sent } from "@/hooks/use-thread";
import type { Answer } from "@/live/chat";
import { deliveryNote, pendingText, quoteOf, said } from "@/live/chat";
import type { Shown } from "@/live/media";
import type { ChatTurn, ReplyTarget } from "@/live/tasks";
import type { Asked as Ask } from "@/live/thread";
import { motion } from "@/motion";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { gutters, metrics, radius, space } from "@/ui/tokens";

import { CopyView } from "../../../modules/markdown";
import { questionTarget } from "../../../modules/pages/conversation";
import { Swipe } from "../../../modules/rows";

const { under } = metrics.thread;
const { bubble } = metrics.chat;

const inBubble = padding({
  leading: bubble.x,
  trailing: bubble.x,
  top: bubble.y,
  bottom: bubble.y,
});

export const Stamp = ({ text }: { text: string }) => (
  <Text variant="caption" tone="tertiary" modifiers={[frame({ maxWidth: Infinity })]}>
    {text}
  </Text>
);

const REPLY = { label: "Reply", symbol: "arrow.turn.up.left", tint: theme.accent };
const DISMISS = { label: "Dismiss", symbol: "eye.slash", tint: theme.secondary };

// WHY: Swipe keeps a dismissed card slid off until it's mounted anew, which the ask settling or its dismissal failing does here.
export const askKey = ({ key, ask, sent }: Ask & { key: string }) =>
  `${key} ${ask.state} ${sent?.failed ? sent.key : "live"}`;

export const Swiped = ({
  turn,
  asked,
  onReply,
  onDismiss,
  gutter = gutters.thread,
  children,
}: {
  turn: ChatTurn;
  asked?: Ask;
  gutter?: number;
  onReply: (quote: ReplyTarget) => void;
  onDismiss?: (ask: string) => void;
  children: ReactNode;
}) => {
  const quote = quoteOf(turn);
  const open = asked?.ask.state === "open" && !asked.sent ? asked.ask : undefined;

  return (
    <Swipe
      feel={motion.swipe}
      gutter={gutter}
      {...(asked && { cardRadius: radius.capsule })}
      {...(quote && {
        leading: REPLY,
        onLeading: () => {
          onReply(quote);
        },
      })}
      {...(open &&
        onDismiss && {
          trailing: DISMISS,
          onTrailing: () => {
            onDismiss(open.id);
          },
        })}
    >
      {children}
    </Swipe>
  );
};

export const Said = ({
  turn,
  text,
  variant = "thread",
  onDrawer,
  children,
}: {
  turn: ChatTurn;
  text?: string;
  variant?: "chat" | "thread";
  onDrawer?: (() => void) | undefined;
  children?: ReactNode;
}) => {
  const one = said(turn, text);
  const delivery = deliveryNote(turn);
  const gutter = variant === "chat" ? 0 : gutters.thread;

  if (one.kind === "chex") {
    return (
      <Assistant turn={turn} text={one.text} gutter={gutter} onDrawer={onDrawer}>
        {children}
      </Assistant>
    );
  }

  const compact = one.kind === "event" && variant === "thread";

  return (
    <InputRow gutter={gutter}>
      {turn.replyTo ? <Quoted quote={turn.replyTo} side="trailing" /> : null}
      {children}
      {compact ? (
        <Text variant="note" tone="secondary">
          {one.text ? `${one.label} · ${one.text}` : one.label}
        </Text>
      ) : (
        <Bubble text={one.text} media={turn.media ?? []} markdown={turn.from === "chex"} />
      )}
      {turn.files?.map((file) => (
        <ResourceCard key={file.id} file={file} />
      ))}
      {delivery !== undefined && (
        <Under>
          <Text variant="note" tone={turn.uncertain === true ? "danger" : "secondary"}>
            {delivery}
          </Text>
        </Under>
      )}
      {!compact && "label" in one ? (
        <Under hooked={one.kind === "routed"}>
          <Text numberOfLines={1} variant="note" tone="secondary">
            {one.label}
          </Text>
        </Under>
      ) : null}
    </InputRow>
  );
};

export const Sending = ({
  sent,
  onRetry,
  gutter = gutters.thread,
}: {
  sent: Sent;
  onRetry: () => void;
  gutter?: number;
}) => (
  <InputRow gutter={gutter}>
    {sent.replyTo ? <Quoted quote={sent.replyTo} side="trailing" /> : null}
    <Bubble text={pendingText(sent)} media={sent.media} dim={!sent.failed} />
    <Under>
      <SendStatus sent={sent} onRetry={onRetry} />
    </Under>
  </InputRow>
);

export const Asked = ({
  asked,
  reveal,
  gutter = gutters.thread,
  onAnswer,
  onReply,
  onDismiss,
  onRetry,
}: {
  asked: Ask;
  gutter?: number;
  reveal: number | undefined;
  onAnswer: (ask: string, answer: Answer) => void;
  onReply: (quote: ReplyTarget) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Sent) => void;
}) => {
  const { ask, count, sent } = asked;

  return (
    <Column
      alignment="start"
      spacing={0}
      modifiers={[
        padding({ leading: gutter, trailing: gutter }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        ...(reveal === undefined ? [] : [questionTarget(reveal)]),
      ]}
    >
      <Swiped turn={asked.turn} asked={asked} onReply={onReply} onDismiss={onDismiss}>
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
    </Column>
  );
};

const InputRow = ({ children, gutter }: { children: ReactNode; gutter: number }) => (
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
      padding({ trailing: gutter }),
      contentShape(shapes.rectangle()),
    ]}
  >
    {children}
  </Column>
);

const Assistant = ({
  turn,
  text,
  gutter,
  onDrawer,
  children,
}: {
  turn: ChatTurn;
  text: string;
  gutter: number;
  onDrawer?: (() => void) | undefined;
  children?: ReactNode;
}) => (
  <Column
    alignment="start"
    spacing={0}
    modifiers={[
      frame({ maxWidth: bubble.chex.most, alignment: "leading" }),
      padding({ leading: gutter, trailing: gutter + bubble.chex.trailing }),
      frame({ maxWidth: Infinity, alignment: "leading" }),
      contentShape(shapes.rectangle()),
    ]}
  >
    {turn.replyTo ? (
      <Column alignment="start" spacing={0} modifiers={[padding({ bottom: under.gap })]}>
        <Quoted quote={turn.replyTo} />
      </Column>
    ) : null}
    {children}
    <Column alignment="start" spacing={space[3]}>
      {turn.media ? <Media media={turn.media} size="turn" side="start" /> : null}
      {text ? (
        <Column alignment="start" spacing={0}>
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
          {CopyView && text.includes("\n\n") ? (
            <CopyView text={text} label="Copy reply" color={theme.secondary} />
          ) : null}
        </Column>
      ) : null}
      {(turn.files ?? []).map((file) => (
        <ResourceCard key={file.id} file={file} onPress={onDrawer} />
      ))}
    </Column>
  </Column>
);

const inputBubble = [
  inBubble,
  background(theme.bubble),
  clipShape("roundedRectangle", radius.bubble),
];

const Bubble = ({
  text,
  media,
  dim = false,
  markdown = false,
}: {
  text: string;
  media: Shown[];
  dim?: boolean;
  markdown?: boolean;
}) => (
  <Column alignment="end" spacing={space[1]}>
    <Media media={media} size="turn" dim={dim} />
    {text && markdown ? (
      <Markdown hugs selectable variant="bubble" modifiers={inputBubble}>
        {text}
      </Markdown>
    ) : null}
    {text && !markdown ? (
      <Text
        variant="bubble"
        paragraph
        tone={dim ? "secondary" : "text"}
        modifiers={[textSelection(true), ...inputBubble]}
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
