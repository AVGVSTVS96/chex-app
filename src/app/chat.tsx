import { useIsFocused, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";
import { useEffect } from "react";

import { useCall, useMicHeld } from "@/call/use-call";
import { General } from "@/components/chat/general";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { closeDrawer } from "@/hooks/use-drawer";
import { useChat } from "@/hooks/use-general";
import {
  openSidebar,
  selectArchived,
  selectChannel,
  showThread,
  useSidebarEdge,
} from "@/hooks/use-sidebar";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import { ChannelId, sidebarChannelsOf } from "@/live/channels";
import { linesOf } from "@/live/general";
import { threadId } from "@/live/sidebar";
import { AdaptivePages } from "@/screens/tab-page";

type Params = Partial<Record<"channel" | "thread" | "sidebar", string | undefined>>;

type ChatNavigation = NavigationProp<{ chat: Params }>;

const Chat = () => {
  const open = useIsFocused();
  const { channel: requested, thread: linkedId, sidebar } = useLocalSearchParams<Params>();
  const navigation = useNavigation<ChatNavigation>();

  const {
    channel,
    channels,
    thread,
    chat,
    history,
    offline,
    pending,
    send,
    answer,
    dismiss,
    retry,
  } = useChat(open);

  const callChex = useCallChex();
  const linked = channels?.find((one) => one.id === thread && one.kind === "channel");

  useEffect(() => {
    if (open && requested !== undefined && channels) {
      closeDrawer();
      const id = ChannelId.safeParse(requested).data;
      const target = sidebarChannelsOf(channels).find((one) => one.id === id);

      if (target) {
        selectChannel(target.kind === "general" ? null : target.id);
      } else if (id) {
        selectArchived(id);
      }

      navigation.setParams({ channel: undefined });
    }
  }, [open, requested, channels, navigation]);

  useEffect(() => {
    if (open && linkedId !== undefined) {
      closeDrawer();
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
              history={history}
              lines={linesOf(chat, channels?.filter((one) => one.id !== channel.id) ?? [], pending)}
              foot={foot}
              beside={paired ? thread : null}
              call={{ label: "Call chex", testID: "chat-call", onPress: callChex }}
              waiting={(chat?.waiting.length ?? 0) > 0}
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
