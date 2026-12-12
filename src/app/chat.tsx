import { useIsFocused, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";
import { useEffect } from "react";

import { useCall, useMicHeld } from "@/call/use-call";
import { General } from "@/components/chat/general";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { useChat } from "@/hooks/use-general";
import { openSidebar, showThread, useSidebarEdge } from "@/hooks/use-sidebar";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import { linesOf } from "@/live/general";
import { threadId } from "@/live/sidebar";
import { AdaptivePages } from "@/screens/tab-page";

type Params = Partial<Record<"thread" | "sidebar", string | undefined>>;

type ChatNavigation = NavigationProp<{ chat: Params }>;

const Chat = () => {
  const open = useIsFocused();
  const { thread: linkedId, sidebar } = useLocalSearchParams<Params>();
  const navigation = useNavigation<ChatNavigation>();

  const { channel, channels, thread, chat, offline, pending, send, answer, dismiss, retry } =
    useChat(open);

  const callChex = useCallChex();
  const linked = channels?.find((one) => one.id === thread && one.kind === "channel");

  useEffect(() => {
    if (open && linkedId !== undefined) {
      showThread(threadId(linkedId));
      navigation.setParams({ thread: undefined });
    }
  }, [open, linkedId, navigation]);

  return (
    <AdaptivePages
      tab="chat"
      detail={
        thread
          ? {
              id: thread,
              back: {
                to: channel?.name ?? "Chat",
                onPress: () => {
                  showThread(null);
                },
              },
              listed: linked,
              offline,
              loaded: !!channels,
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
              beside={paired ? thread : null}
              call={{ label: "Call chex", testID: "chat-call", onPress: callChex }}
              onOpen={showThread}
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
  const navigation = useNavigation<ChatNavigation>();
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
