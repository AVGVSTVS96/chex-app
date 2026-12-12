import { Row } from "@expo/ui";
import { ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityIdentifier,
  frame,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { use } from "react";

import { Lines } from "@/components/chat/lines";
import { Orb } from "@/components/chat/orb";
import type { Idle } from "@/components/thread/composer";
import { Conversation } from "@/components/thread/conversation";
import { Showing } from "@/hooks/use-field";
import { openSidebar } from "@/hooks/use-sidebar";
import type { Channel } from "@/live/channels";
import type { Line, Posted, PointerTarget } from "@/live/general";
import type { Picked } from "@/live/media";
import type { ReplyTarget } from "@/live/tasks";
import { GlassButton, glass } from "@/ui/glass-button";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";

const { chat } = metrics;

export const General = ({
  channel,
  lines,
  foot,
  beside,
  call,
  onOpen,
  onSend,
  onAnswer,
  onDismiss,
  onRetry,
}: {
  channel: Channel;
  lines: Line[];
  foot: number;
  beside: PointerTarget["id"] | null;
  call: Idle;
  onOpen: (id: PointerTarget["id"]) => void;
  onSend: (text: string, media: Picked[], replyTo?: ReplyTarget) => void;
  onAnswer: (ask: string, choices: string[]) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Posted) => void;
}) => (
  <ZStack
    alignment="top"
    modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
  >
    <Conversation variant="chat" channel={channel} foot={foot} idle={call} onSend={onSend}>
      {(onReply) => (
        <Lines
          lines={lines}
          beside={beside}
          onOpen={onOpen}
          onAnswer={onAnswer}
          onReply={onReply}
          onDismiss={onDismiss}
          onRetry={onRetry}
        />
      )}
    </Conversation>
    {channel.kind === "general" ? (
      <Orb />
    ) : (
      <Text
        variant="detail"
        weight="semibold"
        numberOfLines={1}
        modifiers={[
          accessibilityAddTraits(["isHeader"]),
          accessibilityIdentifier("chat-channel"),
          padding({ horizontal: chat.gutter }),
          frame({ height: metrics.tool }),
          glass("capsule", { disabled: true }),
          padding({
            top: chat.orb.top,
            horizontal: chat.gutter + metrics.tool + metrics.head.gap,
          }),
        ]}
      >
        {channel.name}
      </Text>
    )}
    {use(Showing) && (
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
    )}
  </ZStack>
);
