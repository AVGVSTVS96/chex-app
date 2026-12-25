import { Column } from "@expo/ui";
import { Button, VStack } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  contentShape,
  disabled,
  frame,
  onGeometryChange,
  onTapGesture,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { ReactNode } from "react";

import { Failure } from "@/components/tasks/parts";
import { Composer } from "@/components/thread/composer";
import type { Idle, Send } from "@/components/thread/composer";
import { useAgent } from "@/hooks/use-agent";
import type { HistoryControls } from "@/hooks/use-channels";
import { useReply } from "@/hooks/use-draft";
import { useField } from "@/hooks/use-field";
import { useVisibleThread } from "@/hooks/use-notifications";
import { useExecution } from "@/hooks/use-thread";
import { freshRequest } from "@/live/chat";
import { conversationKey } from "@/live/read";
import { taskTitle } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import type { ReplyTarget } from "@/live/tasks";
import { GlassButton } from "@/ui/glass-button";
import { Text } from "@/ui/text";
import { gaps, mask, metrics, gutters } from "@/ui/tokens";

import { ConversationView } from "../../../modules/pages/conversation";

export const Earlier = ({
  history,
  pinned = false,
}: {
  history: HistoryControls;
  pinned?: boolean;
}) => {
  const { loading, failed, load } = history;
  // WHY: after a prepend the next button briefly appears before SwiftUI restores the scroll position.
  const [armed, setArmed] = useState(history.prepended === undefined);

  const label = failed ? "Couldn’t load older messages · Retry" : "Load older messages";

  return (
    <Button
      testID="thread-earlier"
      onPress={load}
      modifiers={[
        buttonStyle("plain"),
        disabled(loading),
        frame({ maxWidth: Infinity }),
        onGeometryChange(({ y, height }) => {
          if (y + height <= 0) {
            setArmed(true);
          } else if (!pinned && armed && !failed && !loading) {
            setArmed(false);
            load();
          }
        }),
      ]}
    >
      <Text variant="caption" tone="accent" modifiers={[frame({ minHeight: metrics.tool })]}>
        {loading ? "Loading older messages…" : label}
      </Text>
    </Button>
  );
};

export const Conversation = ({
  channel,
  prepended,
  variant,
  foot,
  idle,
  waiting,
  status,
  onSend,
  children,
}: {
  channel: TaskItem;
  prepended: string | undefined;
  variant: "chat" | "thread";
  foot: number;
  idle?: Idle | undefined;
  waiting: boolean;
  status?: ReactNode;
  onSend: Send | undefined;
  children: (onReply: (quote: ReplyTarget) => void) => ReactNode;
}) => {
  useVisibleThread(channel.id);
  const field = useField();
  const execution = useExecution(channel);
  const agent = useAgent(channel);
  const draft = conversationKey(channel);
  const [replying, setReplying] = useReply(draft);
  const [latest, setLatest] = useState(0);
  const chat = variant === "chat";
  const placeholder = chat ? "Message chex" : "Add a reply";
  const closed = taskTitle(channel).sign === "done";

  const toLatest = () => {
    setLatest((times) => times + 1);
  };

  const stop: Idle = { label: "Stop", testID: "thread-stop", onPress: execution.stop };

  const send: Send = (text, media, quote) => {
    const first = freshRequest(text, media, quote);
    execution.clear();

    if (first === "") {
      execution.fresh();

      return true;
    }

    const sent = onSend?.(first ?? text, media, quote, first !== undefined) ?? false;

    if (sent) {
      toLatest();
    }

    return sent;
  };

  return (
    ConversationView && (
      <ConversationView
        key={draft}
        prepended={prepended}
        head={chat ? metrics.chat.head : metrics.head.under}
        clearance={metrics.chat.foot}
        latest={latest}
        headColors={mask.chat.head}
        footColors={mask.chat.foot}
      >
        <VStack
          alignment="leading"
          spacing={gaps[variant]}
          modifiers={[
            padding({ horizontal: chat ? metrics.chat.gutter : 0 }),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            contentShape(shapes.rectangle()),
            onTapGesture(() => field.current?.blur()),
          ]}
        >
          {children(setReplying)}
        </VStack>
        <Column
          alignment="start"
          spacing={metrics.thread.workLine.above}
          modifiers={[frame({ maxWidth: Infinity })]}
        >
          {status}
          <Failure text={execution.failed} modifiers={[padding({ horizontal: gutters.dock })]} />
          <Failure text={agent.failed} modifiers={[padding({ horizontal: gutters.dock })]} />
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
            placeholder={closed ? "Reopen to reply" : placeholder}
            idle={execution.active && (execution.running || waiting) ? stop : idle}
            foot={foot}
            model={closed ? undefined : agent.choice}
            quote={replying ?? undefined}
            onUnquote={() => {
              setReplying(null);
            }}
            onSend={closed || !onSend || execution.busy ? undefined : send}
          />
        </Column>
        <Column alignment="end" spacing={0} modifiers={[padding({ trailing: gutters.dock })]}>
          <GlassButton
            icon="latest"
            label="Latest message"
            testID="thread-latest"
            onPress={toLatest}
          />
        </Column>
      </ConversationView>
    )
  );
};
