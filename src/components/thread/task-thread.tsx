import { ZStack } from "@expo/ui/swift-ui";
import { frame } from "@expo/ui/swift-ui/modifiers";

import { Thread } from "@/components/thread/thread";
import { ThreadHeader } from "@/components/thread/thread-header";
import { openDrawer } from "@/hooks/use-drawer";
import { useThread } from "@/hooks/use-thread";
import type { Channel } from "@/live/channels";
import { metrics } from "@/ui/tokens";

export const TaskThread = ({
  channel: listed,
  open,
  foot,
}: {
  channel: Channel;
  open: boolean;
  foot: number;
}) => {
  const thread = useThread(listed.id, open);
  const channel = thread.detail?.channel ?? listed;

  const onDrawer = () => {
    openDrawer(channel.id);
  };

  return (
    <ZStack
      alignment="top"
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      <Thread
        channel={channel}
        thread={thread}
        foot={foot}
        head={metrics.head.under}
        onDrawer={onDrawer}
      />
      <ThreadHeader channel={channel} onDrawer={onDrawer} onDone={thread.setDone} />
    </ZStack>
  );
};
