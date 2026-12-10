import type { TextInputRef } from "@expo/ui";
import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { useCall, useMicHeld } from "@/call/use-call";
import { Composer } from "@/components/chat/composer";
import { General } from "@/components/chat/general";
import { Empty, Loading, UNREACHED } from "@/components/tasks/parts";
import { useGeneral } from "@/hooks/use-general";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import { linesOf } from "@/live/general";
import { useDockFoot } from "@/screens/shell";
import { TabPage } from "@/screens/tab-page";
import { theme } from "@/theme";
import { Host } from "@/ui/host";
import { metrics } from "@/ui/tokens";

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
          {width === undefined ? null : <Page width={width} />}
        </Host>
      </View>
    </TabPage>
  );
};

const Page = ({ width }: { width: number }) => {
  const open = useIsFocused();
  const router = useRouter();
  const { channels, general, chat, offline, pending, send, retry } = useGeneral(open);
  const field = useRef<TextInputRef>(null);
  const foot = useDockFoot();
  const callHex = useCallHex();
  useEffect(() => {
    if (!open) {
      field.current?.blur();
    }
  }, [open]);

  if (!general) {
    return <Unready text={whyNot(!!channels, offline)} />;
  }

  return (
    <General
      lines={linesOf(chat, channels ?? [], pending)}
      width={width}
      dock={foot + metrics.field + metrics.chat.foot}
      field={field}
      onOpen={({ session }) => {
        router.navigate({ pathname: "/tasks", params: { task: session } });
      }}
      onRetry={retry}
    >
      <Composer
        field={field}
        draft={`channel:${general.id}`}
        foot={foot}
        onSend={send}
        onCall={callHex}
      />
    </General>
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

const useCallHex = () => {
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
