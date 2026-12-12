import { useEffect, useSyncExternalStore } from "react";

import type { ChannelId } from "@/live/channels";
import { step } from "@/live/sidebar";
import type { Action, Sidebar } from "@/live/sidebar";

let sidebar: Sidebar = { mode: "disabled", selected: null };
const listeners = new Set<() => void>();

const send = (action: Action) => {
  const next = step(sidebar, action);

  if (sidebar.mode === next.mode && sidebar.selected === next.selected) {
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

export const selectChannel = (id: ChannelId | null) => {
  send({ to: "select", id });
};

const listen = (heard: () => void) => {
  listeners.add(heard);

  return () => {
    listeners.delete(heard);
  };
};

export const useSidebar = () => {
  const { mode, selected } = useSyncExternalStore(listen, () => sidebar);

  return { open: mode === "open", enabled: mode !== "disabled", selected };
};

export const useSidebarEdge = (on: boolean) => {
  useEffect(() => {
    send({ to: "enable", enabled: on });

    return () => {
      send({ to: "enable", enabled: false });
    };
  }, [on]);
};
