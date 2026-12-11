import { Column, Row, Spacer } from "@expo/ui";
import { Mask, Rectangle, ScrollView, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  contentShape,
  defaultScrollAnchor,
  foregroundStyle,
  frame,
  onTapGesture,
  padding,
  scrollClipDisabled,
  scrollDismissesKeyboard,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";

import { Lines } from "@/components/chat/lines";
import { Orb } from "@/components/chat/orb";
import { useField } from "@/components/tasks/pages";
import { Composer } from "@/components/thread/composer";
import type { Idle } from "@/components/thread/composer";
import { openSidebar } from "@/hooks/use-sidebar";
import type { Channel, ChannelId } from "@/live/channels";
import type { Line, Posted } from "@/live/general";
import type { Picked } from "@/live/media";
import type { ReplyTarget } from "@/live/tasks";
import { useBleed } from "@/screens/tab-page";
import { GlassButton } from "@/ui/glass-button";
import { mask, metrics } from "@/ui/tokens";

const { chat } = metrics;
const FILLS = frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" });

export const General = ({
  id,
  lines,
  width,
  foot,
  beside,
  call,
  onOpen,
  onSend,
  onAnswer,
  onDismiss,
  onRetry,
}: {
  id: ChannelId;
  lines: Line[];
  width: number;
  foot: number;
  beside: ChannelId | null;
  call: Idle;
  onOpen: (channel: Channel) => void;
  onSend: (text: string, media: Picked[], replyTo?: ReplyTarget) => void;
  onAnswer: (ask: string, choices: string[]) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Posted) => void;
}) => {
  const field = useField();
  const bleed = useBleed();
  const [replying, setReplying] = useState<ReplyTarget | null>(null);
  const dock = foot + metrics.field + chat.foot + (replying ? metrics.thread.quote.room : 0);

  return (
    <ZStack alignment="top" modifiers={[FILLS]}>
      <Mask alignment="top" modifiers={[FILLS]}>
        <ScrollView
          showsIndicators={false}
          modifiers={[
            scrollClipDisabled(),
            scrollDismissesKeyboard("immediately"),
            defaultScrollAnchor("bottom"),
            accessibilityIdentifier("thread-messages"),
            FILLS,
          ]}
        >
          <Column
            alignment="start"
            spacing={chat.gap}
            modifiers={[
              padding({
                top: chat.head,
                bottom: dock,
                leading: chat.gutter,
                trailing: chat.gutter,
              }),
              frame({ maxWidth: Infinity, alignment: "leading" }),
              contentShape(shapes.rectangle()),
              onTapGesture(() => field.current?.blur()),
            ]}
          >
            <Lines
              lines={lines}
              width={width}
              beside={beside}
              onOpen={onOpen}
              onAnswer={onAnswer}
              onReply={setReplying}
              onDismiss={onDismiss}
              onRetry={onRetry}
            />
          </Column>
        </ScrollView>
        <Mask.Content>
          <Column
            alignment="center"
            spacing={0}
            modifiers={[FILLS, padding({ leading: -bleed.leading, trailing: -bleed.trailing })]}
          >
            <Fade colors={mask.chat.head} height={chat.head} />
            <Rectangle
              modifiers={[
                frame({ maxWidth: Infinity, maxHeight: Infinity }),
                foregroundStyle(mask.shown),
              ]}
            />
            <Fade colors={mask.chat.foot} height={dock} />
          </Column>
        </Mask.Content>
      </Mask>
      <Orb />
      <Row
        alignment="center"
        spacing={0}
        modifiers={[
          padding({ top: chat.orb.top, leading: chat.gutter }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
        ]}
      >
        <GlassButton icon="menu" label="Channels" testID="chat-menu" onPress={openSidebar} />
      </Row>
      <Column alignment="center" spacing={0} modifiers={[FILLS]}>
        <Spacer flexible />
        <Composer
          input={field}
          draft={`channel:${id}`}
          placeholder="Message chex"
          idle={call}
          foot={foot}
          quote={replying ?? undefined}
          onUnquote={() => {
            setReplying(null);
          }}
          onSend={(text, media) => {
            onSend(text, media, replying ?? undefined);
            setReplying(null);
          }}
        />
      </Column>
    </ZStack>
  );
};

const Fade = ({ colors, height }: { colors: readonly string[]; height: number }) => (
  <Rectangle
    modifiers={[
      frame({ height }),
      frame({ maxWidth: Infinity }),
      foregroundStyle({
        type: "linearGradient",
        colors: [...colors],
        startPoint: { x: 0.5, y: 0 },
        endPoint: { x: 0.5, y: 1 },
      }),
    ]}
  />
);
