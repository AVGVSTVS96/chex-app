import { useCallback, useEffect, useSyncExternalStore } from "react";

import { chex } from "@/chex";
import { restore, store } from "@/hooks/use-kept";
import { useSends } from "@/hooks/use-sends";
import { useActive } from "@/hooks/use-watch";
import { ChannelList } from "@/live/channels";
import type { ChannelId } from "@/live/channels";
import { conversationKey, sharedRead } from "@/live/read";
import type { SharedRead } from "@/live/read";
import type { TaskItem } from "@/live/task-list";
import { Chat } from "@/live/tasks";
import { WorkList } from "@/live/work";
import type { WorkId } from "@/live/work";

const directory = sharedRead(
  async (_id: string, after, signal) => await chex.channels.withArchived(after, signal),
  {
    load: async () => await restore("kept:directory", ChannelList),
    save: (_, value) => {
      store("kept:directory", value);
    },
  },
);

const work = sharedRead(async (_id: string, after, signal) => await chex.work.list(after, signal), {
  load: async () => await restore("kept:work", WorkList),
  save: (_, value) => {
    store("kept:work", value);
  },
});

const channels = sharedRead(chex.channels.get);
const tasks = sharedRead(chex.work.get);

const chats = sharedRead(chex.chat.read, {
  load: async (key) => await restore(`kept:chat:${key}`, Chat),
  save: (key, value) => {
    store(`kept:chat:${key}`, value);
  },
});

const useRead = <K extends string, T extends { version: number }>(
  read: SharedRead<K, T>,
  id: K | null,
  open: boolean,
  key: string | null = id,
) => {
  const active = useActive();
  const listen = useCallback((hear: () => void) => read.subscribe(key, hear), [read, key]);
  const snapshot = useSyncExternalStore(listen, () => read.snapshot(key));

  useEffect(() => {
    if (active && open && id !== null && key !== null) {
      return read.watch(key, id);
    }
  }, [active, open, read, key, id]);

  return {
    value: snapshot.value,
    current: snapshot.state === "current" && active,
    offline: snapshot.state === "offline",
  };
};

export const useChannels = (open: boolean) => {
  const { value, current, offline } = useRead(directory, "channels", open);

  return { channels: value?.channels, version: value?.version, current, offline };
};

export const useWorkList = (open: boolean) => {
  const { value, current, offline } = useRead(work, "tasks", open);

  return { tasks: value?.tasks, version: value?.version, current, offline };
};

export const useChannelDetail = (id: ChannelId | null, open = true) => {
  const { value: detail, offline } = useRead(channels, id, open);

  return { detail, offline };
};

export const useWorkDetail = (id: WorkId | null, open = true) => {
  const { value: detail, offline } = useRead(tasks, id, open);

  return { detail, offline };
};

export const useConversation = (item: TaskItem | undefined, open: boolean) => {
  const active = item && !("sessionId" in item && item.sessionId === null) ? item : undefined;
  const id = active?.id ?? null;
  const key = active ? conversationKey(active) : null;
  const { value: chat, offline } = useRead(chats, id, open, key);
  const sends = useSends(id, chat, key);

  return { chat, offline, ...sends };
};
