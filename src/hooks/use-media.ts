import { chex } from "@/chex";
import type { MediaId, Shown } from "@/live/media";

export const mediaSource = (media: Shown) =>
  "uri" in media ? { uri: media.uri } : chex.media.image(media.id);

export const pictureOf = (id: MediaId) => chex.media.image(id);

export const uploadOf = (id: string) => chex.channels.upload(id);
