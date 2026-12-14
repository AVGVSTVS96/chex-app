import { Column } from "@expo/ui";
import { contentShape, frame, onTapGesture, padding, shapes } from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";

import { Composer } from "@/components/thread/composer";
import type { Idle, Send } from "@/components/thread/composer";
import { useReply } from "@/hooks/use-draft";
import { useField } from "@/hooks/use-field";
import { conversationKey } from "@/live/read";
import { workSign } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import type { ReplyTarget } from "@/live/tasks";
import { gaps, mask, metrics } from "@/ui/tokens";

import { ConversationView } from "../../../modules/pages/conversation";

export const Conversation = ({
  channel,
  variant,
  foot,
  idle,
  status,
  onSend,
  children,
}: {
  channel: TaskItem;
  variant: "chat" | "thread";
  foot: number;
  idle?: Idle | undefined;
  status?: ReactNode;
  onSend: Send | undefined;
  children: (onReply: (quote: ReplyTarget) => void) => ReactNode;
}) => {
  const field = useField();
  const draft = conversationKey(channel);
  const [replying, setReplying] = useReply(draft);
  const chat = variant === "chat";
  const placeholder = chat ? "Message chex" : "Add a reply";
  const prompt = "archived" in channel && channel.archived ? "Reply to reopen" : placeholder;
  const closed = "sessionId" in channel && workSign(channel) === "done";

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
          <Composer
            input={field}
            draft={draft}
            placeholder={closed ? "Reopen to reply" : prompt}
            idle={idle}
            foot={foot}
            quote={replying ?? undefined}
            onUnquote={() => {
              setReplying(null);
            }}
            onSend={closed ? undefined : onSend}
          />
        </Column>
      </ConversationView>
    )
  );
};
