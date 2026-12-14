import { Row } from "@expo/ui";
import { ZStack } from "@expo/ui/swift-ui";
import { accessibilityAddTraits, frame, padding } from "@expo/ui/swift-ui/modifiers";
import { use } from "react";

import { Lines } from "@/components/chat/lines";
import { Orb } from "@/components/chat/orb";
import type { Idle, Send } from "@/components/thread/composer";
import { Conversation } from "@/components/thread/conversation";
import type { HistoryControls } from "@/hooks/use-channels";
import { openDrawer } from "@/hooks/use-drawer";
import { Showing } from "@/hooks/use-field";
import { openSidebar } from "@/hooks/use-sidebar";
import type { Channel } from "@/live/channels";
import type { Answer } from "@/live/chat";
import type { Line, Posted, PointerTarget } from "@/live/general";
import type { RevealQuestion } from "@/live/thread";
import { GlassButton, glass } from "@/ui/glass-button";
import { Pressed } from "@/ui/pressed";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";

const { chat } = metrics;

export const General = ({
  channel,
  question,
  lines,
  history,
  foot,
  beside,
  call,
  waiting,
  onOpen,
  onSend,
  onAnswer,
  onDismiss,
  onRetry,
}: {
  channel: Channel;
  question: RevealQuestion | undefined;
  lines: Line[];
  history: HistoryControls;
  foot: number;
  beside: PointerTarget["id"] | null;
  call: Idle;
  waiting: boolean;
  onOpen: (id: PointerTarget["id"], ask?: string) => void;
  onSend: Send | undefined;
  onAnswer: (ask: string, answer: Answer) => void;
  onDismiss: (ask: string) => void;
  onRetry: (sent: Posted) => void;
}) => (
  <ZStack
    alignment="top"
    modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
  >
    <Conversation
      variant="chat"
      prepended={history.prepended}
      channel={channel}
      foot={foot}
      idle={call}
      waiting={waiting}
      onSend={onSend}
    >
      {(onReply) => (
        <Lines
          question={question}
          lines={lines}
          history={history}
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
      <Pressed
        label={channel.name}
        testID="chat-channel"
        onPress={() => {
          openDrawer(channel.id);
        }}
      >
        <Text
          variant="detail"
          weight="semibold"
          numberOfLines={1}
          modifiers={[
            accessibilityAddTraits(["isHeader"]),
            padding({ horizontal: chat.gutter }),
            frame({ height: metrics.tool }),
            glass("capsule"),
            padding({
              top: chat.orb.top,
              horizontal: chat.gutter + metrics.tool + metrics.head.gap,
            }),
          ]}
        >
          {channel.name}
        </Text>
      </Pressed>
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
