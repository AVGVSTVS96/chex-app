import { useGlobalSearchParams } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { Stack } from "expo-router/stack";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { CallProvider, useMicHeld } from "@/call/use-call";
import { TaskDrawer } from "@/components/drawer/task-drawer";
import { touch, useFront } from "@/hooks/use-front";
import { usePeek } from "@/hooks/use-peek";
import { server } from "@/hooks/use-server";
import { useTaskCounts } from "@/hooks/use-tasks";
import { Shell } from "@/screens/shell";
import { Update } from "@/screens/update";
import { WindowRoom } from "@/screens/window-room";
import { theme } from "@/theme";

const RootLayout = () => {
  const system = useColorScheme() === "light" ? DefaultTheme : DarkTheme;
  const { demo, update } = useGlobalSearchParams<{ demo?: string; update?: string }>();
  const epoch = usePeek();
  useFront();

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }} onTouchStart={touch}>
      <ThemeProvider
        value={{
          ...system,
          colors: {
            ...system.colors,
            background: theme.bg,
            card: theme.surface,
            primary: theme.accent,
          },
        }}
      >
        <StatusBar />
        <CallProvider key={epoch} demo={demo === "call"}>
          <WindowRoom>
            {(room) => (
              <>
                {server.tasks === "hex" ? (
                  <CallOnly />
                ) : (
                  <Shell room={room}>
                    <Tabs />
                  </Shell>
                )}
                {room && server.tasks !== "hex" && <TaskDrawer room={room} />}
                {room && <Update room={room} demo={update === "demo" ? DEMO_UPDATE : undefined} />}
              </>
            )}
          </WindowRoom>
        </CallProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
};

const CallOnly = () => (
  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
    <Stack.Screen name="index" />
  </Stack>
);

const Tabs = () => {
  const { needs } = useTaskCounts(undefined);
  const onCall = useMicHeld();

  return (
    <NativeTabs tintColor={theme.tint} badgeBackgroundColor={theme.needs}>
      <NativeTabs.Trigger name="chat" testID="chat-tab">
        <NativeTabs.Trigger.Icon sf={{ default: "bubble.left", selected: "bubble.left.fill" }} />
        <NativeTabs.Trigger.Label>Chat</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tasks" testID="tasks-tab">
        <NativeTabs.Trigger.Icon sf="checklist" />
        <NativeTabs.Trigger.Label>Tasks</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={!needs}>{String(needs)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="index"
        testID="calls-tab"
        unstable_nativeProps={{
          ios: { standardAppearance: CALLS_TAB, scrollEdgeAppearance: CALLS_TAB },
        }}
      >
        <NativeTabs.Trigger.Icon sf="waveform" />
        <NativeTabs.Trigger.Label>Calls</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={!onCall} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
};

// WHY: iOS draws a tab's badge in its own item's colour, and NativeTabs gives every tab one colour, so Calls states its own appearance: the badge in plus, the selected tab in the tint as the others are.
const callsTab = {
  normal: { tabBarItemBadgeBackgroundColor: theme.plus },
  selected: {
    tabBarItemBadgeBackgroundColor: theme.plus,
    tabBarItemIconColor: theme.tint,
    tabBarItemTitleFontColor: theme.tint,
  },
};

const callsItem = { ...callsTab, focused: callsTab.selected };
const CALLS_TAB = { stacked: callsItem, inline: callsItem, compactInline: callsItem };

const DEMO_UPDATE = { version: 0, runtime: "demo", install: "" };

export default RootLayout;
