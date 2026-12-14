import { Column } from "@expo/ui";
import { frame, padding } from "@expo/ui/swift-ui/modifiers";

import { Failure, UNREACHED } from "@/components/tasks/parts";
import { Conversation, Earlier } from "@/components/thread/conversation";
import { Asked, Said, Sending, Stamp, Swiped, askKey } from "@/components/thread/messages";
import { WorkLine } from "@/components/thread/work-line";
import type { Thread as Read } from "@/hooks/use-thread";
import { workOf } from "@/live/channels";
import { workLineOf } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import type { ReplyTarget } from "@/live/tasks";
import { threadOf } from "@/live/thread";
import { Text } from "@/ui/text";
import { gutters, space } from "@/ui/tokens";

export const Thread = ({
  channel,
  thread,
  foot,
  onDrawer,
}: {
  channel: TaskItem;
  thread: Read;
  foot: number;
  onDrawer?: (() => void) | undefined;
}) => {
  const { detail } = thread;
  const work = thread.work ? workLineOf(thread.work) : detail && workOf(detail);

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
      {(onReply) => <Messages thread={thread} onDrawer={onDrawer} onReply={onReply} />}
    </Conversation>
  );
};

const Messages = ({
  thread,
  onDrawer,
  onReply,
}: {
  thread: Read;
  onDrawer: (() => void) | undefined;
  onReply: (quote: ReplyTarget) => void;
}) => {
  const { chat, pending } = thread;

  return (
    <>
      {thread.offline ? <Unread text={UNREACHED} /> : null}
      {chat?.total === 0 && !pending.length ? <Unread text="Nothing here yet" /> : null}
      {threadOf(chat, pending).map((entry) => {
        if (entry.kind === "earlier") {
          return <Earlier key={entry.key} history={thread.history} />;
        }

        if (entry.kind === "stamp") {
          return <Stamp key={entry.key} text={entry.text} />;
        }

        return entry.kind === "ask" ? (
          <Asked
            key={askKey(entry)}
            asked={entry}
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
