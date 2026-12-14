import { Column } from "@expo/ui";
import { contentShape, frame, onTapGesture, padding, shapes } from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";

import { Failure } from "@/components/tasks/parts";
import { Composer } from "@/components/thread/composer";
import type { Idle, Send } from "@/components/thread/composer";
import { useReply } from "@/hooks/use-draft";
import { useField } from "@/hooks/use-field";
import { useExecution } from "@/hooks/use-thread";
import { freshRequest } from "@/live/chat";
import { conversationKey } from "@/live/read";
import { workSign } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import type { ReplyTarget } from "@/live/tasks";
import { Text } from "@/ui/text";
import { gaps, mask, metrics, gutters } from "@/ui/tokens";

import { ConversationView } from "../../../modules/pages/conversation";

export const Conversation = ({
  channel,
  variant,
  foot,
  idle,
  waiting,
  status,
  onSend,
  children,
}: {
  channel: TaskItem;
  variant: "chat" | "thread";
  foot: number;
  idle?: Idle | undefined;
  waiting: boolean;
  status?: ReactNode;
  onSend: Send | undefined;
  children: (onReply: (quote: ReplyTarget) => void) => ReactNode;
}) => {
  const field = useField();
  const execution = useExecution(channel);
  const draft = conversationKey(channel);
  const [replying, setReplying] = useReply(draft);
  const chat = variant === "chat";
  const placeholder = chat ? "Message chex" : "Add a reply";
  const prompt = "archived" in channel && channel.archived ? "Reply to reopen" : placeholder;
  const closed = "sessionId" in channel && workSign(channel) === "done";

  const stop: Idle = { label: "Stop", testID: "thread-stop", onPress: execution.stop };

  const send: Send = (text, media, quote) => {
    const first = freshRequest(text, media, quote);
    execution.clear();

    if (first === "") {
      execution.fresh();
    } else {
      onSend?.(first ?? text, media, quote, first !== undefined);
    }
  };

  return (
    ConversationView && (
      <ConversationView
        key={draft}
        head={chat ? metrics.chat.head : metrics.head.under}
        clearance={metrics.chat.foot}
        headColors={mask.chat.head}
        footColors={mask.chat.foot}
      >
        <Column
          alignment="start"
          spacing={gaps[variant]}
          modifiers={[
            padding({ horizontal: chat ? metrics.chat.gutter : 0 }),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            contentShape(shapes.rectangle()),
            onTapGesture(() => field.current?.blur()),
          ]}
        >
          {children(setReplying)}
        </Column>
        <Column
          alignment="start"
          spacing={metrics.thread.workLine.above}
          modifiers={[frame({ maxWidth: Infinity })]}
        >
          {status}
          <Failure text={execution.failed} modifiers={[padding({ horizontal: gutters.dock })]} />
          {execution.status === undefined ? null : (
            <Text
              variant="caption"
              tone="secondary"
              modifiers={[padding({ horizontal: gutters.dock })]}
            >
              {execution.status}
            </Text>
          )}
          <Composer
            input={field}
            draft={draft}
            placeholder={closed ? "Reopen to reply" : prompt}
            idle={execution.active && (execution.running || waiting) ? stop : idle}
            foot={foot}
            quote={replying ?? undefined}
            onUnquote={() => {
              setReplying(null);
            }}
            onSend={closed || !onSend || execution.busy ? undefined : send}
          />
        </Column>
      </ConversationView>
    )
  );
};
