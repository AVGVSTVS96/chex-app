import { Directory, File } from "expo-file-system";
import { Alert, Settings } from "react-native";
import * as z from "zod/mini";

import { newKey } from "@/live/chat";
import { createComposerStorage } from "@/live/composer-storage";
import type { Picked } from "@/live/media";

import { ComposerStore } from "../../modules/composer-store";

const media = new Directory(ComposerStore.directory, "Media");
let legacy = z.record(z.string(), z.string()).safeParse(Settings.get("ChexDrafts")).data;
let warning = false;

const removeLegacy = () => {
  if (legacy) {
    Settings.set({ ChexDrafts: null });
    legacy = undefined;
  }
};

export const { drafts, savedOutbox, saveOutbox } = createComposerStorage(
  {
    read: () => ComposerStore.read(),
    edit: async (json) => {
      await ComposerStore.edit(json);
      removeLegacy();
    },
    save: (json) => {
      ComposerStore.save(json);
      removeLegacy();
    },
    mediaDirectory: media.uri,
    prune: (used) => {
      if (media.exists) {
        for (const file of media.list()) {
          if (file instanceof File && !used.has(file.uri)) {
            file.delete();
          }
        }
      }
    },
    warn: () => {
      if (!warning) {
        warning = true;
        Alert.alert("Couldn’t save messages", "Check your device storage and try again.", [
          {
            text: "OK",
            onPress: () => {
              warning = false;
            },
          },
        ]);
      }
    },
  },
  legacy ?? {},
);

export const keepMedia = (items: Picked[]) => {
  try {
    media.create({ idempotent: true });

    return items.map((item) => {
      if (item.uri.startsWith(media.uri)) {
        return item;
      }

      const source = new File(item.uri);
      const file = new File(media, newKey() + source.extension);
      source.moveSync(file);

      return { ...item, uri: file.uri };
    });
  } catch {
    Alert.alert("Couldn’t attach media", "Check your device storage and try again.");

    return null;
  }
};
