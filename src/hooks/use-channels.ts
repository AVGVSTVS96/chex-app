import { useCallback, useEffect, useSyncExternalStore } from "react";
import * as z from "zod/mini";

import { chex } from "@/chex";
import { restore, store } from "@/hooks/use-kept";
import { useSends } from "@/hooks/use-sends";
import { useActive } from "@/hooks/use-watch";
import { Channel } from "@/live/channels";
import type { ChannelId } from "@/live/channels";
import { conversationKey, sessionOf, sharedRead, writeTarget } from "@/live/read";
import type { SharedRead } from "@/live/read";
import type { TaskItem } from "@/live/task-list";
import { Chat } from "@/live/tasks";
import { WorkList } from "@/live/work";
import type { WorkId } from "@/live/work";

const directory = sharedRead(
  async (_id: string, after, signal) => await chex.channels.withArchived(after, signal),
  {
    load: async () => {
      const saved = await restore("kept:channels-v2", z.array(Channel));

      return saved && { version: 0, channels: saved };
    },
    save: (_, value) => {
      store("kept:channels-v2", value.channels);
    },
  },
);

const work = sharedRead(async (_id: string, after, signal) => await chex.work.list(after, signal), {
  load: async () => await restore("kept:tasks-v2", WorkList),
  save: (_, value) => {
    store("kept:tasks-v2", value);
  },
});

const channels = sharedRead(chex.channels.get);
const tasks = sharedRead(chex.work.get);

const chats = sharedRead(chex.chat.read);
const SavedChat = z.object({ key: z.string(), chat: Chat });

const general = sharedRead(chex.chat.read, {
  load: async (key) => {
    const saved = await restore("kept:general-chat-v2", SavedChat);

    return saved?.key === key ? saved.chat : undefined;
  },
  save: (key, chat) => {
    store("kept:general-chat-v2", { key, chat });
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
    missing: snapshot.state === "missing",
  };
};

export const useChannels = (open: boolean) => {
  const { value, current, offline } = useRead(directory, "channels", open);

  return { channels: value?.channels, current, offline };
};

export const useWorkList = (open: boolean) => {
  const { value, current, offline } = useRead(work, "tasks", open);

  return { tasks: value?.tasks, current, offline };
};

export const useChannelDetail = (id: ChannelId | null, open = true) => {
  const { value: detail, offline, missing } = useRead(channels, id, open);

  return { detail, offline, missing };
};

export const useWorkDetail = (id: WorkId | null, open = true) => {
  const { value: detail, offline, missing } = useRead(tasks, id, open);

  return { detail, offline, missing };
};

export const useChatSnapshot = (item: TaskItem | undefined, open: boolean) => {
  const active = item && sessionOf(item) ? item : undefined;
  const id = active?.id ?? null;
  const key = active ? conversationKey(active) : null;
  const source = active && "kind" in active && active.kind === "general" ? general : chats;
  const { value, offline } = useRead(source, id, open, key);
  const target = writeTarget(active, value);
  const chat = target ? value : undefined;

  return { chat, offline, key, target };
};

export const useConversation = (item: TaskItem | undefined, open: boolean) => {
  const { chat, offline, key, target } = useChatSnapshot(item, open);
  const sends = useSends(target, chat, key);

  return { chat, offline, ...sends };
};
