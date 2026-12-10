import { Column } from "@expo/ui";
import { frame } from "@expo/ui/swift-ui/modifiers";
import { useIsFocused } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Empty, UNREACHED, Waiting } from "@/components/tasks/parts";
import { SessionThread } from "@/components/tasks/session-thread";
import { useChannels } from "@/hooks/use-channels";
import { useChat } from "@/hooks/use-chat";
import { useTask } from "@/hooks/use-tasks";
import { generalOf } from "@/live/channels";
import { TabPage } from "@/screens/tab-page";
import { theme } from "@/theme";
import { Host } from "@/ui/host";
import { space } from "@/ui/tokens";

const Chat = () => (
  <TabPage color={theme.sheet} edges={["top", "left", "right"]}>
    <Host seedColor={theme.tint} avoids="keyboard" testID="chat-page" style={{ flex: 1 }}>
      <General open={useIsFocused()} />
    </Host>
  </TabPage>
);

const General = ({ open }: { open: boolean }) => {
  const { channels, version, offline } = useChannels(open);
  const session = (channels && generalOf(channels)?.session) ?? null;
  const { task, ...answered } = useTask(session, version);
  const said = useChat(session, open);
  const foot = useSafeAreaInsets().bottom + space[2];

  if (task) {
    return (
      <SessionThread
        thread={task}
        task={task}
        answered={answered}
        chat={said.chat}
        pending={said.pending}
        failed={said.failed}
        agent={null}
        foot={foot}
        onSend={said.send}
        onRetry={said.retry}
        onStop={() => {
          void said.stop();
        }}
      />
    );
  }

  return (
    <Column
      alignment="center"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      {channels && !session ? (
        <Empty text="chex has no General yet" />
      ) : (
        <Waiting
          {...answered}
          failed={answered.failed || (offline && !channels)}
          gone={UNREACHED}
        />
      )}
    </Column>
  );
};

export default Chat;
