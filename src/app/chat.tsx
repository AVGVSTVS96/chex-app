import { Column } from "@expo/ui";
import { frame } from "@expo/ui/swift-ui/modifiers";
import { useIsFocused } from "expo-router";

import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { Thread } from "@/components/thread/thread";
import { useChannels } from "@/hooks/use-channels";
import { useThread } from "@/hooks/use-thread";
import { generalOf } from "@/live/channels";
import { useDockFoot } from "@/screens/shell";
import { TabPage } from "@/screens/tab-page";
import { theme } from "@/theme";
import { Host } from "@/ui/host";

const Chat = () => (
  <TabPage color={theme.sheet} edges={["top", "left", "right"]}>
    <Host seedColor={theme.tint} avoids="keyboard" testID="chat-page" style={{ flex: 1 }}>
      <General open={useIsFocused()} />
    </Host>
  </TabPage>
);

const General = ({ open }: { open: boolean }) => {
  const { channels, offline } = useChannels(open);
  const general = channels && generalOf(channels);
  const thread = useThread(general?.id ?? null, open);
  const foot = useDockFoot();

  if (general) {
    return <Thread channel={thread.detail?.channel ?? general} thread={thread} foot={foot} />;
  }

  return (
    <Column
      alignment="center"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      {channels ? <Empty text="chex has no General yet" /> : <Unloaded failed={offline} />}
    </Column>
  );
};

const Unloaded = ({ failed }: { failed: boolean }) =>
  failed ? <Empty text={UNREACHED} /> : <Loading />;

export default Chat;
