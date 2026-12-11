import { Spacer } from "@expo/ui";
import { animation, frame } from "@expo/ui/swift-ui/modifiers";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCall, useMicHeld } from "@/call/use-call";
import { General } from "@/components/chat/general";
import { PageChrome } from "@/components/tasks/bar";
import { PAGED, PageAt, upTo } from "@/components/tasks/page-at";
import { Showing } from "@/components/tasks/pages";
import type { Shape } from "@/components/tasks/pages";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { TaskThread } from "@/components/thread/task-thread";
import { useGeneral } from "@/hooks/use-general";
import { openSidebar, useSidebarEdge } from "@/hooks/use-sidebar";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import type { ChannelId } from "@/live/channels";
import { linesOf } from "@/live/general";
import { motion, rowsKey } from "@/motion";
import { useColumnBack, useDockFoot } from "@/screens/shell";
import { TabPage, useBleed } from "@/screens/tab-page";
import { theme } from "@/theme";
import { Host } from "@/ui/host";

import { PagesView } from "../../modules/pages";

const Chat = () => {
  const [width, setWidth] = useState<number>();

  return (
    <TabPage color={theme.sheet} edges={["top", "left", "right"]}>
      <View
        style={{ flex: 1 }}
        onLayout={({ nativeEvent: { layout } }) => {
          setWidth(layout.width);
        }}
      >
        <Host seedColor={theme.tint} avoids="keyboard" testID="chat-page" style={{ flex: 1 }}>
          {width === undefined ? null : <Pages width={width} />}
        </Host>
      </View>
    </TabPage>
  );
};

// WHY: a thread a message links opens here, not in Tasks: beside General where the open Duo stands upright, and in General's place elsewhere, with Back to it.
const Pages = ({ width }: { width: number }) => {
  const open = useIsFocused();

  const { thread: linked, sidebar } = useLocalSearchParams<{
    thread?: string;
    sidebar?: string;
  }>();

  const [opened, setOpened] = useState<string | null>(linked ?? null);
  const [from, setFrom] = useState(linked);
  const [shape, setShape] = useState<Shape>("one");
  const { left, right } = useSafeAreaInsets();

  const { channels, general, chat, offline, pending, send, answer, dismiss, retry } =
    useGeneral(open);

  const foot = useDockFoot();
  const bleed = useBleed();
  const callChex = useCallChex();

  if (from !== linked) {
    setFrom(linked);
    setOpened(linked ?? null);
  }

  const thread = channels?.find((one) => one.id === opened && one.kind === "channel");
  const meet = (right - left) / 2;
  const beside = shape === "panes" && thread !== undefined;
  const levels = thread ? ["chat", "thread"] : ["chat"];

  const threaded = thread !== undefined;

  useSidebarEdge(open && (!thread || beside));

  // WHY: after the edge is on, which shuts the sidebar whenever it turns off.
  useEffect(() => {
    if (sidebar === "open") {
      openSidebar();
    }
  }, [sidebar]);

  const back = useMemo(
    () =>
      threaded
        ? {
            to: "Chat",
            onPress: () => {
              setOpened(null);
            },
          }
        : undefined,
    [threaded],
  );

  const inColumn = useColumnBack(back);
  const chrome = useMemo(() => (inColumn ? {} : { back }), [inColumn, back]);

  return (
    <PagesView
      pages={["chat", "thread"]}
      one={levels}
      two={levels}
      columns={levels}
      {...PAGED}
      meet={meet}
      edge={theme.edge}
      bleed={bleed}
      onShape={setShape}
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "top" }),
        upTo(),
        animation(motion.page, rowsKey([thread?.id ?? ""])),
      ]}
    >
      <PageAt key="chat" paged>
        <Showing.Provider value={open && (beside || !thread)}>
          {general ? (
            <General
              id={general.id}
              lines={linesOf(chat, channels ?? [], pending)}
              width={beside ? width / 2 + meet : width}
              foot={foot}
              beside={beside ? thread.id : null}
              call={{ label: "Call chex", testID: "chat-call", onPress: callChex }}
              onOpen={({ id }: { id: ChannelId }) => {
                setOpened(id);
              }}
              onSend={send}
              onAnswer={answer}
              onDismiss={dismiss}
              onRetry={retry}
            />
          ) : (
            <Unready text={whyNot(!!channels, offline)} />
          )}
        </Showing.Provider>
      </PageAt>
      <PageAt key="thread" paged>
        <PageChrome.Provider value={chrome}>
          <Showing.Provider value={open && thread !== undefined}>
            {thread ? (
              <TaskThread key={thread.id} channel={thread} open={open} foot={foot} />
            ) : (
              <Spacer />
            )}
          </Showing.Provider>
        </PageChrome.Provider>
      </PageAt>
    </PagesView>
  );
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
