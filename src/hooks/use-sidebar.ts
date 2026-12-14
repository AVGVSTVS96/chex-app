import { useEffect, useSyncExternalStore } from "react";

import type { ChannelId } from "@/live/channels";
import { step } from "@/live/sidebar";
import type { Action, Sidebar, ThreadId } from "@/live/sidebar";

let sidebar: Sidebar = { mode: "disabled", selected: null, thread: null };
const listeners = new Set<() => void>();

const send = (action: Action) => {
  const next = step(sidebar, action);

  if (
    sidebar.mode === next.mode &&
    sidebar.selected === next.selected &&
    sidebar.thread === next.thread &&
    sidebar.reveal === next.reveal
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

export const showThread = (id: ThreadId | null, ask?: string) => {
  send({ to: "thread", id, ask });
};

export const selectChannel = (id: ChannelId | null, ask?: string) => {
  send({ to: "select", id, ask });
};

export const selectArchived = (id: ChannelId) => {
  send({ to: "archive", id });
};

const listen = (heard: () => void) => {
  listeners.add(heard);

  return () => {
    listeners.delete(heard);
  };
};

export const useSidebar = () => {
  const { mode, selected, thread, reveal } = useSyncExternalStore(listen, () => sidebar);

  return { open: mode === "open", enabled: mode !== "disabled", selected, thread, reveal };
};

export const useSidebarEdge = (on: boolean) => {
  useEffect(() => {
    send({ to: "enable", enabled: on });

    return () => {
      send({ to: "enable", enabled: false });
    };
  }, [on]);
};
