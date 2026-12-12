import { reloadAppAsync } from "expo";
import Constants from "expo-constants";
import { File, UploadType } from "expo-file-system";
import * as Updates from "expo-updates";
import { fetch } from "expo/fetch";
import { Platform } from "react-native";
import * as z from "zod/mini";

import { createChex } from "./api";
import { createClient } from "./client";
import { createPendingTracker, isStandIn, startPeekBridge } from "./peek";

const Address = z.optional(z.string());

const address = Address.parse(process.env.EXPO_PUBLIC_CHEX_URL);

const token = Address.parse(process.env.EXPO_PUBLIC_CHEX_TOKEN);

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
    url: address,
    token,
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

const device = Platform.OS === "ios" && Platform.isPad ? "ipad" : "iphone";
const build = Constants.platform?.ios?.buildNumber ?? "";
const update = Updates.updateId ?? "embedded";
const installPath = `/install/latest.json?device=${device}&build=${build}&update=${update}`;

export const installLink = {
  watch: async (after: number | undefined, signal: AbortSignal) =>
    await updates.request(installPath, LinkBuild, { after, signal }),
};

export const isStandInServer = isStandIn(address, token);

export const connectPeek = (onGo: (cmd: { href: string; remount: boolean }) => Promise<void>) =>
  startPeekBridge({
    url: address,
    token,
    fetch,
    reload: async () => {
      await reloadAppAsync("duo peek");
    },
    waitSettled: pending.waitSettled,
    onGo,
  });

export const nextPaint = pending.frame;
