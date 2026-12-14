import { File, Paths } from "expo-file-system";

import { chex } from "@/chex";
import type { MediaId, Shown } from "@/live/media";

export const mediaSource = (media: Shown) =>
  "uri" in media ? { uri: media.uri } : chex.media.image(media.id);

export const pictureOf = (id: MediaId) => chex.media.image(id);

export const uploadOf = (id: string) => chex.channels.upload(id);

export const previewMedia = async (id: MediaId) => {
  const { uri, headers } = chex.media.original(id);
  // WHY: A directory destination lets Quick Look use the original extension from the response.
  const file = await File.downloadFileAsync(uri, Paths.cache, { headers, idempotent: true });
  await File.preview(file);
};
