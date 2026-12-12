import { generalOf, sidebarChannelsOf } from "./channels";
import type { Channel, ChannelId } from "./channels";

export const selectionOf = (channels: Channel[], selected: ChannelId | null) => {
  const listed = sidebarChannelsOf(channels);
  const general = generalOf(listed);
  const named = listed.filter((channel) => channel.kind === "channel");
  const channel = named.find((one) => one.id === selected) ?? general;

  return { general, named, channel };
};

export interface Sidebar {
  mode: "disabled" | "closed" | "open";
  selected: ChannelId | null;
  thread: string | null;
}

export type Action =
  | { to: "enable"; enabled: boolean }
  | { to: "show"; open: boolean }
  | { to: "thread"; id: string | null }
  | { to: "select"; id: ChannelId | null };

export const step = (sidebar: Sidebar, action: Action): Sidebar => {
  switch (action.to) {
    case "enable": {
      return { ...sidebar, mode: action.enabled ? "closed" : "disabled" };
    }

    case "show": {
      return sidebar.mode === "disabled"
        ? sidebar
        : { ...sidebar, mode: action.open ? "open" : "closed" };
    }

    case "thread": {
      return { ...sidebar, thread: action.id === sidebar.selected ? null : action.id };
    }

    case "select": {
      return {
        mode: sidebar.mode === "disabled" ? "disabled" : "closed",
        selected: action.id,
        thread: null,
      };
    }

    default: {
      return action satisfies never;
    }
  }
};
