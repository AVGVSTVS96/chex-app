import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";

import { useCall, useMicHeld } from "@/call/use-call";
import { General } from "@/components/chat/general";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { TaskThread, WaitingThread } from "@/components/thread/task-thread";
import { useWorkDetail } from "@/hooks/use-channels";
import { useChat } from "@/hooks/use-general";
import { openSidebar, showThread, useSidebarEdge } from "@/hooks/use-sidebar";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import { linesOf } from "@/live/general";
import { WorkId } from "@/live/work";
import { AdaptivePages } from "@/screens/tab-page";

const Chat = () => {
  const open = useIsFocused();

  const { thread: linkedId, sidebar } = useLocalSearchParams<{
    thread?: string;
    sidebar?: string;
  }>();

  const navigation = useRouter();

  const { channel, channels, thread, chat, offline, pending, send, answer, dismiss, retry } =
    useChat(open);

  const callChex = useCallChex();
  const work = WorkId.safeParse(thread).data;
  const { detail, offline: disconnected, missing } = useWorkDetail(work ?? null, open);
  const linked = channels?.find((one) => one.id === thread && one.kind === "channel");
  const item = work ? detail?.task : linked;

  useEffect(() => {
    if (open && linkedId !== undefined) {
      showThread(linkedId);
      navigation.setParams({ thread: undefined });
    }
  }, [open, linkedId, navigation]);

  return (
    <AdaptivePages
      tab="chat"
      detail={
        thread !== null && thread !== ""
          ? {
              id: thread,
              back: {
                to: channel?.name ?? "Chat",
                onPress: () => {
                  showThread(null);
                },
              },
              render: ({ active, foot }) =>
                item ? (
                  <TaskThread key={item.id} item={item} open={active} foot={foot} />
                ) : (
                  <WaitingThread
                    offline={disconnected || offline}
                    missing={missing || (!work && !!channels)}
                  />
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
                showThread(id);
              }}
              onOpenTask={showThread}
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
