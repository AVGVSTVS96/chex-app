import { router } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import type { ChannelId } from "@/live/channels";
import { step, threadRoute } from "@/live/sidebar";
import type { Action, Sidebar, ThreadId } from "@/live/sidebar";

let sidebar: Sidebar = { mode: "disabled", selected: null, thread: null };
const listeners = new Set<() => void>();

const send = (action: Action) => {
  const next = step(sidebar, action);

  if (
    sidebar.mode === next.mode &&
    sidebar.selected === next.selected &&
    sidebar.thread === next.thread
  ) {
    return;
  }

  sidebar = next;

  for (const heard of listeners) {
    heard();
  }
};

export const setSidebarOpen = (open: boolean) => {
  send({ to: "show", open });
};

export const openSidebar = () => {
  setSidebarOpen(true);
};

export const showThread = (id: ThreadId | null) => {
  send({ to: "thread", id });
};

export const selectChannel = (id: ChannelId | null) => {
  send({ to: "select", id });
};

export const selectArchived = (id: ChannelId) => {
  send({ to: "archive", id });
};

export const openChannel = (id: ChannelId) => {
  router.navigate(threadRoute(id));
};

const listen = (heard: () => void) => {
  listeners.add(heard);

  return () => {
    listeners.delete(heard);
  };
};

export const useSidebar = () => {
  const { mode, selected, thread } = useSyncExternalStore(listen, () => sidebar);

  return { open: mode === "open", enabled: mode !== "disabled", selected, thread };
};

export const useSidebarEdge = (on: boolean) => {
  useEffect(() => {
    send({ to: "enable", enabled: on });

    return () => {
      send({ to: "enable", enabled: false });
    };
  }, [on]);
};
