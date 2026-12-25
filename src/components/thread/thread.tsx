import { Column } from "@expo/ui";
import { frame, padding } from "@expo/ui/swift-ui/modifiers";
import { use, useState } from "react";

import { Failure, Loading, UNREACHED } from "@/components/tasks/parts";
import { Conversation, Earlier } from "@/components/thread/conversation";
import { Asked, Said, Sending, Stamp, Swiped, askKey } from "@/components/thread/messages";
import { WorkLine } from "@/components/thread/work-line";
import { Showing } from "@/hooks/use-field";
import { useLate } from "@/hooks/use-late";
import type { Thread as Read } from "@/hooks/use-thread";
import { activeWork } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import type { ReplyTarget } from "@/live/tasks";
import { needsAnswer, openQuestion, threadOf } from "@/live/thread";
import type { RevealQuestion } from "@/live/thread";
import { Text } from "@/ui/text";
import { gutters, space } from "@/ui/tokens";

export const Thread = ({
  channel,
  thread,
  reveal,
  foot,
  onDrawer,
}: {
  channel: TaskItem;
  thread: Read;
  reveal: RevealQuestion;
  foot: number;
  onDrawer?: (() => void) | undefined;
}) => {
  const work = activeWork(channel, thread.workers);

  return (
    <Conversation
      channel={channel}
      prepended={thread.history.prepended}
      variant="thread"
      foot={foot}
      onSend={thread.send}
      waiting={(thread.chat?.waiting.length ?? 0) > 0}
      status={
        <>
          <Failure
            text={thread.failed}
            modifiers={[padding({ leading: gutters.thread, trailing: gutters.thread })]}
          />
          {work ? (
            <Column alignment="start" spacing={0} modifiers={[padding({ leading: gutters.dock })]}>
              <WorkLine {...work} onPress={onDrawer} />
            </Column>
          ) : null}
        </>
      }
    >
      {(onReply) => (
        <Messages
          thread={thread}
          reveal={"subject" in channel ? reveal : undefined}
          onDrawer={onDrawer}
          onReply={onReply}
        />
      )}
    </Conversation>
  );
};

const Messages = ({
  thread,
  reveal,
  onDrawer,
  onReply,
}: {
  thread: Read;
  reveal: RevealQuestion | undefined;
  onDrawer: (() => void) | undefined;
  onReply: (quote: ReplyTarget) => void;
}) => {
  const { chat, pending } = thread;
  const entries = threadOf(chat, pending);
  const showing = use(Showing);
  const late = useLate(!chat && !thread.offline);
  const [target, setTarget] = useState<RevealQuestion>();

  // WHY: refresh a retained tab once per visit. Later replies mustn't pull the reader around.
  if (!showing && target) {
    setTarget(undefined);
  } else if (showing && reveal && target?.visit !== reveal.visit && thread.current && chat) {
    setTarget({
      visit: reveal.visit,
      ask: chat.sends ? openQuestion(entries, reveal.ask) : undefined,
    });
  }

  return (
    <>
      {thread.offline ? <Unread text={UNREACHED} /> : null}
      {late ? <Loading /> : null}
      {chat?.total === 0 && !pending.length ? <Unread text="Nothing here yet" /> : null}
      {entries.map((entry) => {
        if (entry.kind === "earlier") {
          return (
            <Earlier
              key={entry.key}
              history={thread.history}
              pinned={!!reveal && chat?.turns[0]?.id !== chat?.before}
            />
          );
        }

        if (entry.kind === "stamp") {
          return <Stamp key={entry.key} text={entry.text} />;
        }

        return entry.kind === "ask" ? (
          <Asked
            key={askKey(entry)}
            asked={entry}
            reveal={entry.ask.id === target?.ask && needsAnswer(entry) ? target.visit : undefined}
            onAnswer={thread.answer}
            onReply={onReply}
            onDismiss={thread.dismiss}
            onRetry={thread.retry}
          />
        ) : (
          <Swiped key={entry.key} turn={entry.turn} onReply={onReply}>
            <Said turn={entry.turn} onDrawer={onDrawer} />
          </Swiped>
        );
      })}
      {pending.map((sent) =>
        sent.settles ? null : (
          <Sending
            key={sent.key}
            sent={sent}
            onRetry={() => {
              thread.retry(sent);
            }}
          />
        ),
      )}
    </>
  );
};

const Unread = ({ text }: { text: string }) => (
  <Text
    variant="detail"
    tone="tertiary"
    modifiers={[padding({ top: space[10] }), frame({ maxWidth: Infinity })]}
  >
    {text}
  </Text>
);
