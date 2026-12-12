import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";

import { useCall, useMicHeld } from "@/call/use-call";
import { General } from "@/components/chat/general";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { TaskThread, WaitingThread } from "@/components/thread/task-thread";
import { useWorkDetail } from "@/hooks/use-channels";
import { useChat } from "@/hooks/use-general";
import { openSidebar, useSidebarEdge } from "@/hooks/use-sidebar";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import { linesOf } from "@/live/general";
import { WorkId } from "@/live/work";
import { AdaptivePages } from "@/screens/tab-page";

const Chat = () => {
  const open = useIsFocused();
  const { thread, sidebar } = useLocalSearchParams<{ thread?: string; sidebar?: string }>();
  const navigation = useRouter();
  const { channel, channels, chat, offline, pending, send, answer, dismiss, retry } = useChat(open);
  const callChex = useCallChex();
  const work = WorkId.safeParse(thread).data;
  const { detail, offline: disconnected } = useWorkDetail(work ?? null, open);
  const linked = channels?.find((one) => one.id === thread && one.kind === "channel");
  const item = work ? detail?.task : linked;

  const select = (id?: string) => {
    navigation.setParams({ thread: id });
  };

  return (
    <AdaptivePages
      tab="chat"
      detail={
        thread !== undefined && thread !== "" && thread !== channel?.id
          ? {
              id: thread,
              back: {
                to: channel?.name ?? "Chat",
                onPress: () => {
                  select();
                },
              },
              render: ({ active, foot }) =>
                item ? (
                  <TaskThread key={item.id} item={item} open={active} foot={foot} />
                ) : (
                  <WaitingThread offline={disconnected || offline} missing={!work && !!channels} />
                ),
            }
          : null
      }
    >
      {({ active, paired, foot }) => (
        <>
          <MenuEdge active={active} show={sidebar === "open"} />
          {channel ? (
            <General
              key={channel.session}
              channel={channel}
              lines={linesOf(chat, channels?.filter((one) => one.id !== channel.id) ?? [], pending)}
              foot={foot}
              beside={paired ? (linked?.id ?? null) : null}
              call={{ label: "Call chex", testID: "chat-call", onPress: callChex }}
              onOpen={({ id }) => {
                select(id);
              }}
              onOpenTask={select}
              onSend={send}
              onAnswer={answer}
              onDismiss={dismiss}
              onRetry={retry}
            />
          ) : (
            <Unready text={whyNot(!!channels, offline)} />
          )}
        </>
      )}
    </AdaptivePages>
  );
};

const MenuEdge = ({ active, show }: { active: boolean; show: boolean }) => {
  const navigation = useRouter();
  useSidebarEdge(active);
  useEffect(() => {
    if (show && active) {
      openSidebar();
      navigation.setParams({ sidebar: undefined });
    }
  }, [show, active, navigation]);

  return null;
};

const whyNot = (listed: boolean, offline: boolean) => {
  if (listed) {
    return "chex has no General yet";
  }

  return offline ? UNREACHED : undefined;
};

const Unready = ({ text }: { text: string | undefined }) =>
  text === undefined ? <Loading /> : <Empty text={text} />;

const useCallChex = () => {
  const router = useRouter();
  const onCall = useMicHeld();
  const { start } = useCall(null);
  const { voice, loaded } = useVoicePreference();

  return () => {
    if (!onCall && loaded) {
      void start(voice);
    }

    router.navigate("/");
  };
};

export default Chat;
