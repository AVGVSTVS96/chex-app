import { reloadAppAsync } from "expo";
import Constants from "expo-constants";
import { File, Paths, UploadType } from "expo-file-system";
import { fetch } from "expo/fetch";
import * as z from "zod/mini";

import { createChex } from "./api";
import { createClient } from "./client";
import { createPendingTracker, isStandIn, startPeekBridge } from "./peek";
import { SERVERS, chosen, offered, savedIn, switchIn } from "./server";

const picked = new File(Paths.document, "server");

export const servers = offered(SERVERS);

export const server = chosen(servers, savedIn(picked));

export const switchServer = async (id: string) => {
  await switchIn(picked, id, reloadAppAsync);
};

const pending = createPendingTracker();

export const chex = createChex(
  createClient({
    fetch,
    onPending: pending.track,
    sendFile: async (url, { uri, type }, { headers, signal }) => {
      const { status, body } = await new File(uri).upload(url, {
        uploadType: UploadType.BINARY_CONTENT,
        mimeType: type,
        headers,
        sessionType: "foreground",
        signal,
      });

      return { status, text: body };
    },
    url: server.url,
    token: server.token,
    reach: server.reach,
  }),
);

export const LinkBuild = z.object({
  version: z.number(),
  runtime: z.optional(z.string()),
  install: z.optional(z.string()),
});

export type LinkBuild = z.infer<typeof LinkBuild>;

const updates = createClient({
  fetch,
  url: Constants.expoConfig?.updates?.url?.replace(/\/manifest$/u, ""),
});

export const installLink = {
  watch: async (after: number | undefined, signal: AbortSignal) =>
    await updates.request("/install/latest.json", LinkBuild, { after, signal }),
};

export const isStandInServer = isStandIn(server.url, server.token);

export const connectPeek = (onGo: (cmd: { href: string; remount: boolean }) => Promise<void>) =>
  startPeekBridge({
    url: server.url,
    token: server.token,
    fetch,
    reload: async () => {
      await reloadAppAsync("duo peek");
    },
    waitSettled: pending.waitSettled,
    onGo,
  });

export const nextPaint = pending.frame;
