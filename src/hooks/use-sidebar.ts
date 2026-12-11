import { useEffect, useSyncExternalStore } from "react";

import type { ChannelId } from "@/live/channels";

interface Sidebar {
  open: boolean;
  enabled: boolean;
  selected: ChannelId | null;
}

let sidebar: Sidebar = { open: false, enabled: false, selected: null };
const listeners = new Set<() => void>();

const set = (next: Partial<Sidebar>) => {
  sidebar = { ...sidebar, ...next };

  for (const heard of listeners) {
    heard();
  }
};

export const setSidebarOpen = (open: boolean) => {
  if (open !== sidebar.open) {
    set({ open });
  }
};

export const openSidebar = () => {
  setSidebarOpen(true);
};

export const closeSidebar = () => {
  setSidebarOpen(false);
};

export const selectChannel = (id: ChannelId | null) => {
  set({ selected: id });
};

const OFF = { enabled: false, open: false };

const listen = (heard: () => void) => {
  listeners.add(heard);

  return () => {
    listeners.delete(heard);
  };
};

export const useSidebar = () => useSyncExternalStore(listen, () => sidebar);

// WHY: the sidebar belongs to the screen that holds the leading edge. Once that screen gives the edge up, or goes, nothing is left to close a sidebar it opened.
export const useSidebarEdge = (on: boolean) => {
  useEffect(() => {
    set(on ? { enabled: true } : OFF);

    return () => {
      set(OFF);
    };
  }, [on]);
};
