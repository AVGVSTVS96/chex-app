import * as z from "zod/mini";

import { Models } from "../live/agent";
import type { Agent } from "../live/agent";
import { CallId, CallList, CallRecord } from "../live/calls";
import { ChannelDetail, ChannelList, Made } from "../live/channels";
import type { ChannelId } from "../live/channels";
import type { Answer, Conversation } from "../live/chat";
import { Shared } from "../live/media";
import type { MediaId, Picked } from "../live/media";
import { Talk } from "../live/talk";
import type { TalkChange } from "../live/talk";
import { Chat } from "../live/tasks";
import type { SessionAPI } from "../live/types";
import { Work, WorkDetail, WorkList, isWorkId } from "../live/work";
import type { AttachmentPath, WorkId } from "../live/work";
import { RefusedError } from "./client";
import type { Client } from "./client";

const Opened = z.object({
  session: z.object({ id: CallId }),
  transport: z.object({ sdp: z.string() }),
});

const enc = encodeURIComponent;
const Changed = z.object({ task: Work });

const threadPath = (id: ChannelId | WorkId) =>
  isWorkId(id) ? `/v2/tasks/${enc(id)}` : `/channels/${enc(id)}`;

interface Named {
  name: string;
}

export const createChex = ({ request, send, source, upload }: Client) => {
  const watch =
    <S extends z.ZodMiniType>(schema: S, suffix = "") =>
    async (
      id: ChannelId | WorkId,
      after: number | undefined,
      signal: AbortSignal,
      previous?: { stamp?: string | undefined },
    ): Promise<z.output<S> | undefined> => {
      const stamp = after === undefined ? undefined : previous?.stamp;
      const path = threadPath(id) + suffix;

      return stamp === undefined
        ? await request(path, schema, { after, signal })
        : await request(`${path}?watch=${enc(stamp)}`, z.optional(schema), { after, signal });
    };

  const media = {
    upload: async (picked: Picked, signal?: AbortSignal) =>
      await upload("/media", Shared, picked, signal),
    image: (id: MediaId) => source(`/media/${enc(id)}`),
    original: (id: MediaId) => source(`/media/${enc(id)}/original`),
  };

  const mediaOf = async (picked: Picked[], signal?: AbortSignal) => {
    const shared = await Promise.all(picked.map(async (file) => await media.upload(file, signal)));

    return shared.length ? { media: shared.map((one) => one.id) } : {};
  };

  const madeBy = async (path: string, body?: Named) => {
    const { channel } = await request(path, Made, { method: "POST", body });

    return channel;
  };

  const changeTask = async (id: WorkId, status: "open" | "completed" | "dismissed") => {
    const { task } = await request(threadPath(id), Changed, { method: "PATCH", body: { status } });

    return task;
  };

  const createWork = async (prompt: string, key: string, channelId?: ChannelId) => {
    const { task } = await request("/v2/tasks", Changed, {
      method: "POST",
      body: { subject: prompt, key, channelId },
    });

    return task;
  };

  // WHY: a message sent straight after choosing a model must reach chex second.
  const choosing = new Map<string, Promise<void>>();

  const chosen = async (session: string) => {
    await choosing.get(session)?.catch(() => null);
  };

  const callSession: SessionAPI = {
    create: async (sdp, voice) => {
      const { session: opened, transport } = await request("/session", Opened, {
        method: "POST",
        body: { sdp, voice, from: "app" },
      });

      return { sdp: transport.sdp, sessionId: opened.id };
    },
    carryOn: async (sdp, call) => {
      try {
        const { session: opened, transport } = await request("/session", Opened, {
          method: "POST",
          body: { sdp, from: "app", continues: call },
        });

        return { sdp: transport.sdp, sessionId: opened.id };
      } catch (error) {
        if (error instanceof RefusedError && error.status === 410) {
          return null;
        }

        throw error;
      }
    },
    close: async (sessionId) => {
      await send("/session", { method: "DELETE", body: { sessionId } });
    },
    mark: async (sessionId, kind) => {
      await send(`/calls/${enc(sessionId)}/moments`, { body: { kind } });
    },
  };

  return {
    session: callSession,
    media,
    models: async () => await request("/models", Models),
    notifications: async (installation: string, token: string | null) => {
      await send("/notifications", {
        method: "PUT",
        body: { installation, token },
        timeout: 10_000,
      });
    },
    talk: {
      get: async () => await request("/settings", Talk),
      change: async (change: TalkChange) =>
        await request("/settings", Talk, { method: "PUT", body: change }),
    },
    calls: {
      list: async (after?: number, signal?: AbortSignal) =>
        await request("/calls", CallList, { after, signal }),
      get: async (id: CallId, after?: number, signal?: AbortSignal) =>
        await request(`/calls/${enc(id)}`, CallRecord, { after, signal }),
      remove: async (id: CallId) => {
        await send(`/calls/${enc(id)}`, { method: "DELETE" });
      },
      media: async (id: CallId, shared: MediaId[]) => {
        await send(`/calls/${enc(id)}/media`, { body: { media: shared } });
      },
    },
    channels: {
      watch: watch(ChannelDetail),
      list: async (after?: number, signal?: AbortSignal) =>
        await request("/channels", ChannelList, { after, signal }),
      withArchived: async (after?: number, signal?: AbortSignal) =>
        await request("/channels?include=archived", ChannelList, { after, signal }),
      create: async ({ name }: Named) => await madeBy("/channels", { name }),
      rename: async (id: ChannelId, name: string) =>
        await madeBy(`/channels/${enc(id)}/rename`, { name }),
      close: async (id: ChannelId) => {
        await send(`/channels/${enc(id)}/close`);
      },
      reopen: async (id: ChannelId) => await madeBy(`/channels/${enc(id)}/reopen`),
      upload: (id: string) => source(`/uploads/${enc(id)}`),
      get: async (id: ChannelId, after?: number, signal?: AbortSignal) =>
        await request(`/channels/${enc(id)}`, ChannelDetail, { after, signal }),
    },
    work: {
      watch: watch(WorkDetail),
      attachment: (path: AttachmentPath) => source(path),
      list: async (after?: number, signal?: AbortSignal) =>
        await request("/v2/tasks", WorkList, { after, signal }),
      get: async (id: WorkId, after?: number, signal?: AbortSignal) =>
        await request(threadPath(id), WorkDetail, { after, signal }),
      create: createWork,
      start: async (id: WorkId) => {
        const { task } = await request(`${threadPath(id)}/start`, Changed, { method: "POST" });

        return task;
      },
      setDone: async (id: WorkId, done: boolean) =>
        await changeTask(id, done ? "completed" : "open"),
      dismissTask: async (id: WorkId) => await changeTask(id, "dismissed"),
    },
    chat: {
      progress: async (id: ChannelId | WorkId, after?: number, signal?: AbortSignal) =>
        await request(
          `${threadPath(id)}/progress`,
          z.object({ version: z.number(), workers: z.array(z.string()) }),
          { after, signal },
        ),
      earlier: async (id: ChannelId | WorkId, before: string, signal?: AbortSignal) =>
        await request(`${threadPath(id)}/chat?before=${enc(before)}`, Chat, { signal }),
      read: async (id: ChannelId | WorkId, after?: number, signal?: AbortSignal) =>
        await request(`${threadPath(id)}/chat`, Chat, { after, signal }),
      watch: watch(Chat, "/chat"),
      receipts: async ({ id, session }: Conversation, keys: string[], signal?: AbortSignal) => {
        const found = new Set<string>();

        for (let i = 0; i < keys.length; i += 100) {
          // oxlint-disable-next-line no-await-in-loop -- keep recovery bounded even after a long offline period
          const accepted = await request(`${threadPath(id)}/receipts`, z.array(z.string()), {
            method: "POST",
            body: { session, keys: keys.slice(i, i + 100) },
            signal,
          });

          for (const key of accepted) {
            found.add(key);
          }
        }

        return found;
      },
      send: async (
        { id, session, run }: Conversation,
        text: string,
        key: string,
        picked: Picked[] = [],
        replyTo?: string,
        signal?: AbortSignal,
      ) => {
        const shared = await mediaOf(picked, signal);
        await chosen(session);
        await send(`${threadPath(id)}/chat`, {
          body: { text, key, replyTo, session, run, ...shared },
          signal,
        });
      },
      fresh: async (
        { id, session, run, work }: Conversation,
        key: string,
        text?: string,
        signal?: AbortSignal,
      ) => {
        await chosen(session);
        await send(`${threadPath(id)}/new`, { body: { session, run, work, key, text }, signal });
      },
      choose: async ({ id, session }: Conversation, agent: Agent) => {
        const saving = send(`${threadPath(id)}/agent`, { body: { session, ...agent } });
        choosing.set(session, saving);
        await saving;
      },
      stop: async ({ id, session, run }: Conversation) => {
        await send(`${threadPath(id)}/stop`, { body: { session, run } });
      },
      answer: async (
        { id, session }: Conversation,
        key: string,
        askId: string,
        answer: Answer,
        signal?: AbortSignal,
      ) => {
        await send(`${threadPath(id)}/answer`, {
          body: { key, askId, ...answer, session },
          signal,
        });
      },
      dismiss: async ({ id, session }: Conversation, askId: string, signal?: AbortSignal) => {
        await send(`${threadPath(id)}/dismiss`, { body: { askId, session }, signal });
      },
    },
  };
};
