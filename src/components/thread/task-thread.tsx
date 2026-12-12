import { Row } from "@expo/ui";
import { ZStack } from "@expo/ui/swift-ui";
import { frame, padding } from "@expo/ui/swift-ui/modifiers";
import { useLayoutEffect } from "react";

import type { Back } from "@/components/tasks/bar";
import { useChrome } from "@/components/tasks/bar";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { Thread } from "@/components/thread/thread";
import { ThreadHeader } from "@/components/thread/thread-header";
import { useWorkDetail } from "@/hooks/use-channels";
import { openDrawer } from "@/hooks/use-drawer";
import { openChannel } from "@/hooks/use-sidebar";
import { useThread } from "@/hooks/use-thread";
import { earlierConversation } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import { WorkId } from "@/live/work";
import { GlassButton } from "@/ui/glass-button";
import { metrics } from "@/ui/tokens";

export interface ThreadSelection {
  id: string;
  back: Back;
  listed: TaskItem | undefined;
  offline: boolean;
  loaded: boolean;
}

export const ThreadDetail = ({
  selection,
  open,
  foot,
}: {
  selection: ThreadSelection;
  open: boolean;
  foot: number;
}) => {
  const { id, listed, loaded, offline } = selection;
  const work = WorkId.safeParse(id).data;

  // WHY: a link can arrive before the list has caught up with Start task.
  const started = listed !== undefined && !("sessionId" in listed && listed.sessionId === null);
  const direct = useWorkDetail(work ?? null, open && !started);
  const item = started ? listed : direct.detail?.task;
  const brief = item && "sessionId" in item && item.sessionId === null ? item : undefined;

  useLayoutEffect(() => {
    if (open && brief) {
      selection.back.onPress();
      const channel = earlierConversation(brief);

      if (channel) {
        openChannel(channel);
      } else {
        openDrawer(brief.id);
      }
    }
  }, [open, brief, selection.back]);

  if (brief) {
    return null;
  }

  return item ? (
    <TaskThread key={item.id} item={item} open={open} foot={foot} />
  ) : (
    <WaitingThread offline={offline || direct.offline} missing={work ? direct.missing : loaded} />
  );
};

const TaskThread = ({ item, open, foot }: { item: TaskItem; open: boolean; foot: number }) => {
  const thread = useThread(item, open);
  const channel = thread.work?.task ?? thread.detail?.channel ?? item;

  const onDrawer = () => {
    openDrawer(channel.id);
  };

  return (
    <ZStack
      alignment="top"
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      <Thread channel={channel} thread={thread} foot={foot} onDrawer={onDrawer} />
      <ThreadHeader channel={channel} onDrawer={onDrawer} onDone={thread.setDone} />
    </ZStack>
  );
};

// WHY: A link may be stale or arrive before the list. Back must work in either case.
const WaitingThread = ({ offline, missing }: { offline: boolean; missing: boolean }) => {
  const { back } = useChrome();

  return (
    <ZStack
      alignment="topLeading"
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" })]}
    >
      {offline || missing ? (
        <Empty text={offline ? UNREACHED : "This thread is unavailable."} />
      ) : (
        <Loading />
      )}
      {back && (
        <Row
          alignment="center"
          spacing={0}
          modifiers={[padding({ leading: metrics.head.side, top: metrics.head.top })]}
        >
          <GlassButton
            icon="back"
            label={`Back to ${back.to}`}
            testID="back"
            onPress={back.onPress}
          />
        </Row>
      )}
    </ZStack>
  );
};
