import { Row } from "@expo/ui";
import { ZStack } from "@expo/ui/swift-ui";
import { frame, padding } from "@expo/ui/swift-ui/modifiers";

import type { Back } from "@/components/tasks/bar";
import { useChrome } from "@/components/tasks/bar";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { UnstartedTask } from "@/components/tasks/unstarted-task";
import { Thread } from "@/components/thread/thread";
import { ThreadHeader } from "@/components/thread/thread-header";
import { useWorkDetail } from "@/hooks/use-channels";
import { openDrawer } from "@/hooks/use-drawer";
import { useThread } from "@/hooks/use-thread";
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
  const direct = useWorkDetail(work ?? null, open && !listed);
  const item = listed ?? direct.detail?.task;

  return item ? (
    <TaskThread key={item.id} item={item} open={open} foot={foot} />
  ) : (
    <WaitingThread offline={offline || direct.offline} missing={work ? direct.missing : loaded} />
  );
};

const TaskThread = ({ item, open, foot }: { item: TaskItem; open: boolean; foot: number }) => {
  const thread = useThread(item, open);
  const channel = thread.work?.task ?? thread.detail?.channel ?? item;

  if ("sessionId" in channel && channel.sessionId === null) {
    return <UnstartedTask task={channel} foot={foot} />;
  }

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
