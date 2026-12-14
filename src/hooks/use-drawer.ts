import { File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";

import { chex } from "@/chex";
import { previewMedia } from "@/hooks/use-media";
import type { Preview } from "@/live/drawer";
import { MediaId } from "@/live/media";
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

export const sourceOf = (target: Preview) =>
  "upload" in target
    ? chex.channels.upload(target.upload)
    : chex.work.attachment(target.attachment);

export const preview = async (target: Preview, name: string) => {
  const { uri, headers } = sourceOf(target);
  const id = uri.slice(uri.lastIndexOf("/") + 1);

  if ("attachment" in target && id.startsWith("md_")) {
    await previewMedia(MediaId.parse(id));

    return;
  }

  const kept = new File(Paths.cache, `${id} ${name.replaceAll("/", " ")}`);

  await File.preview(await File.downloadFileAsync(uri, kept, { headers, idempotent: true }), {
    title: name,
  });
};
