import { useGlobalSearchParams } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { CallProvider, useMicHeld } from "@/call/use-call";
import { TaskDrawer } from "@/components/drawer/task-drawer";
import { touch, useFront } from "@/hooks/use-front";
import { NotificationSettings, useNotifications } from "@/hooks/use-notifications";
import { usePeek } from "@/hooks/use-peek";
import { useTaskCounts } from "@/hooks/use-tasks";
import { Shell } from "@/screens/shell";
import { Sidebar } from "@/screens/sidebar";
import { Update } from "@/screens/update";
import { WindowRoom } from "@/screens/window-room";
import { theme } from "@/theme";

const RootLayout = () => {
  const system = useColorScheme() === "light" ? DefaultTheme : DarkTheme;
  const { demo, update } = useGlobalSearchParams<{ demo?: string; update?: string }>();
  const epoch = usePeek();
  const { needs, working } = useTaskCounts();
  const notifications = useNotifications(working);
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
        <NotificationSettings value={notifications}>
          <CallProvider key={epoch} demo={demo === "call"}>
            <WindowRoom>
              {(room) => (
                <>
                  <Sidebar room={room}>
                    <Shell room={room}>
                      <Tabs needs={needs} />
                    </Shell>
                  </Sidebar>
                  {room && <TaskDrawer room={room} />}
                  {room && (
                    <Update room={room} demo={update === "demo" ? DEMO_UPDATE : undefined} />
                  )}
                </>
              )}
            </WindowRoom>
          </CallProvider>
        </NotificationSettings>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
};

const Tabs = ({ needs }: { needs: number }) => {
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
        {needs > 0 ? <NativeTabs.Trigger.Badge>{String(needs)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="index" testID="calls-tab">
        <NativeTabs.Trigger.Icon sf="waveform" />
        <NativeTabs.Trigger.Label>Calls</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={!onCall} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
};

const DEMO_UPDATE = { version: 0, runtime: "demo", install: "" };

export default RootLayout;
