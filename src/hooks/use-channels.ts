import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import * as z from "zod/mini";

import { chex } from "@/chex";
import { restore, store } from "@/hooks/use-kept";
import { useSends } from "@/hooks/use-sends";
import { useActive } from "@/hooks/use-watch";
import { Channel } from "@/live/channels";
import type { ChannelId } from "@/live/channels";
import { needsRefresh, prepend, refreshEarlier, withLatest } from "@/live/history";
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

const channels = sharedRead(chex.channels.watch);
const tasks = sharedRead(chex.work.watch);

const progress = sharedRead(chex.chat.progress);
const chats = sharedRead(chex.chat.watch);
const SavedChat = z.object({ key: z.string(), chat: Chat });

const general = sharedRead(chex.chat.watch, {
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

export const useProgress = (item: TaskItem, open: boolean) =>
  useRead(progress, item.id, open, conversationKey(item)).value;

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
  const { value, offline, current } = useRead(source, id, open, key);
  const target = writeTarget(active, value);
  const chat = target ? value : undefined;

  return { chat, offline, current, key, target };
};

export interface HistoryControls {
  prepended: string | undefined;
  loading: boolean;
  failed: boolean;
  load: () => void;
}

interface History {
  key: string;
  prepended: string | undefined;
  latest: Chat;
  chat: Chat;
  state: "loading" | "failed" | "loaded";
}

const useHistory = (
  id: ChannelId | WorkId | undefined,
  key: string | null,
  latest: Chat | undefined,
) => {
  const [loaded, set] = useState<History>();
  let current = loaded;

  if (loaded && (loaded.key !== key || !latest)) {
    current = undefined;
    set(current);
  }

  const stale =
    current && latest && current.latest !== latest && needsRefresh(current.chat, latest)
      ? current.chat
      : undefined;

  if (current && latest && current.latest !== latest && !stale) {
    const chat = withLatest(current.chat, latest);
    current = chat === latest ? undefined : { ...current, latest, chat, prepended: undefined };
    set(current);
  }

  useEffect(() => {
    if (!stale || !latest || id === undefined || key === null) {
      return;
    }

    const request = new AbortController();

    const replace = (chat: Chat) => {
      if (!request.signal.aborted) {
        set({ key, latest, chat, prepended: undefined, state: "loaded" });
      }
    };

    void refreshEarlier(
      stale,
      latest,
      async (before) => await chex.chat.earlier(id, before, request.signal),
    ).then(replace, () => {
      replace(latest);
    });

    return () => {
      request.abort();
    };
  }, [stale, id, key, latest]);

  const chat = current?.chat ?? latest;
  const before = chat?.before;
  const loading = current?.state === "loading" && !stale;

  useEffect(() => {
    if (!loading || id === undefined || before === undefined) {
      return;
    }

    const request = new AbortController();

    const finish = (page?: Chat) => {
      if (request.signal.aborted) {
        return;
      }

      set((value) => {
        if (!value || value.key !== key || value.chat.before !== before) {
          return value;
        }

        const merged = page && prepend(value.chat, page);

        return merged
          ? { ...value, chat: merged, prepended: before, state: "loaded" }
          : { ...value, state: "failed" };
      });
    };

    void chex.chat.earlier(id, before, request.signal).then(finish, () => {
      finish();
    });

    return () => {
      request.abort();
    };
  }, [id, key, before, loading]);

  const history: HistoryControls = {
    prepended: current?.prepended,
    loading,
    failed: current?.state === "failed",
    load: () => {
      if (chat?.before !== undefined && latest && key !== null && !stale && !loading) {
        set({ key, latest, chat, prepended: undefined, state: "loading" });
      }
    },
  };

  return { chat, history };
};

export const useConversation = (item: TaskItem | undefined, open: boolean) => {
  const { chat, offline, current, key, target } = useChatSnapshot(item, open);
  const history = useHistory(item?.id, key, chat);
  const sends = useSends(target, history.chat, key, current);

  return { ...history, offline, current, ...sends };
};
