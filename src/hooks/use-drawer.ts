import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

import { chex } from "@/chex";
import type { TaskItem } from "@/live/task-list";

let opened: TaskItem["id"] | null = null;
const listeners = new Set<() => void>();

const set = (channel: TaskItem["id"] | null) => {
  opened = channel;

  for (const heard of listeners) {
    heard();
  }
};

export const openDrawer = (channel: TaskItem["id"]) => {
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

export const pictureOf = (id: string) => chex.channels.upload(id);

export const preview = async (id: string, name: string) => {
  const { uri, headers } = pictureOf(id);
  const kept = new File(Paths.cache, `${encodeURIComponent(id)} ${name.replaceAll("/", " ")}`);

  await File.preview(await File.downloadFileAsync(uri, kept, { headers, idempotent: true }), {
    title: name,
  });
};
