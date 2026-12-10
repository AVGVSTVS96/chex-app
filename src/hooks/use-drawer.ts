import { File, Paths } from "expo-file-system";
import { useState, useSyncExternalStore } from "react";

import { hex } from "@/hex";
import { useWatch } from "@/hooks/use-watch";
import type { Channel, ChannelDetail, ChannelId } from "@/live/channels";
import type { ReplyFile } from "@/live/tasks";

let opened: ChannelId | null = null;
const listeners = new Set<() => void>();

const set = (channel: ChannelId | null) => {
  opened = channel;

  for (const heard of listeners) {
    heard();
  }
};

export const openDrawer = (channel: ChannelId) => {
  set(channel);
};

export const closeDrawer = () => {
  set(null);
};

const listen = (heard: () => void) => {
  listeners.add(heard);

  return () => {
    listeners.delete(heard);
  };
};

export const useOpenDrawer = () => useSyncExternalStore(listen, () => opened);

export const useChannelDetail = (id: ChannelId) => {
  const [detail, setDetail] = useState<ChannelDetail>();

  const watching = useWatch(
    id,
    async (after, signal, channel) => await hex.channels.get(channel, after, signal),
    (answer) => {
      setDetail(answer);
    },
  );

  return {
    detail: detail?.channel.id === id ? detail : undefined,
    offline: watching === "offline",
  };
};

export const settle = async ({ id, archived }: Channel) => {
  await (archived ? hex.channels.reopen(id) : hex.channels.close(id));
};

export const pictureOf = (file: ReplyFile) => hex.channels.upload(file.id);

export const preview = async (file: ReplyFile) => {
  const { uri, headers } = pictureOf(file);
  const kept = new File(Paths.cache, `${file.id} ${file.name.replaceAll("/", " ")}`);

  await File.preview(await File.downloadFileAsync(uri, kept, { headers, idempotent: true }), {
    title: file.name,
  });
};
