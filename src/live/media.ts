import * as z from "zod/mini";

export const MediaKind = z.enum(["photo", "video"]);

export type MediaKind = z.infer<typeof MediaKind>;

export const MediaId = z.string().brand<"MediaId">();

export type MediaId = z.infer<typeof MediaId>;

export const Shared = z.object({ id: MediaId, kind: MediaKind, shape: z.optional(z.number()) });

export type Shared = z.infer<typeof Shared>;

export const Picked = z.object({ uri: z.string(), kind: MediaKind, type: z.string() });

export type Picked = z.infer<typeof Picked>;

export type Shown = Picked | Shared;

export const MOST = 4;
export const CLIP_SECONDS = 60;
