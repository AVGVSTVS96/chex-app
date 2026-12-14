import { ChannelId, generalOf, sidebarChannelsOf } from "./channels";
import type { Channel } from "./channels";
import { WorkId } from "./tasks";
import type { RevealQuestion } from "./thread";
import { isWorkId } from "./work";

export type ThreadId = ChannelId | WorkId;

export const threadId = (value: string) =>
  ChannelId.safeParse(value).data ?? WorkId.safeParse(value).data ?? null;

export const threadRoute = (id: ThreadId) =>
  isWorkId(id)
    ? { pathname: "/tasks" as const, params: { task: id } }
    : { pathname: "/chat" as const, params: { channel: id } };

export const threadLink = (url: string): ThreadId | undefined => {
  const match = /^chex:\/\/(?<kind>channel|task)\/(?<id>[^/?#\s]+)$/u.exec(url)?.groups;

  if (!match) {
    return undefined;
  }

  return match.kind === "channel"
    ? ChannelId.safeParse(match.id).data
    : WorkId.safeParse(match.id).data;
};

export const linkLabel = (url: string): string | undefined => {
  const id = threadLink(url);

  if (id) {
    return isWorkId(id) ? "View task" : "View channel";
  }

  if (/^https?:\/\/\S+$/u.test(url)) {
    try {
      return new URL(url).host;
    } catch {
      return undefined;
    }
  }

  return undefined;
};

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
  thread: ThreadId | null;
  reveal?: RevealQuestion;
}

export type Action =
  | { to: "enable"; enabled: boolean }
  | { to: "show"; open: boolean }
  | { to: "thread"; id: ThreadId | null; ask?: string | undefined }
  | { to: "archive"; id: ChannelId }
  | { to: "select"; id: ChannelId | null; ask?: string | undefined };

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
      const thread = action.id === sidebar.selected ? null : action.id;

      return {
        mode: sidebar.mode,
        selected: sidebar.selected,
        thread,
        ...(thread &&
          isWorkId(thread) && {
            reveal: { visit: (sidebar.reveal?.visit ?? 0) + 1, ask: action.ask },
          }),
      };
    }

    case "archive": {
      return {
        mode: sidebar.mode === "disabled" ? "disabled" : "closed",
        selected: action.id === sidebar.selected ? null : sidebar.selected,
        thread: action.id,
      };
    }

    case "select": {
      return {
        mode: sidebar.mode === "disabled" ? "disabled" : "closed",
        selected: action.id,
        thread: null,
        ...(action.ask !== undefined && {
          reveal: { visit: (sidebar.reveal?.visit ?? 0) + 1, ask: action.ask },
        }),
      };
    }

    default: {
      return action satisfies never;
    }
  }
};
