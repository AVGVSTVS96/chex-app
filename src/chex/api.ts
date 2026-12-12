import * as z from "zod/mini";

import { AgentActivity } from "../live/agents";
import { AskList, Check, Sent, Words } from "../live/asks";
import type { AskId } from "../live/asks";
import { CallId, CallList, CallRecord } from "../live/calls";
import { ChannelDetail, ChannelList, Made, hasTasks, isActiveProject } from "../live/channels";
import type { ChannelId } from "../live/channels";
import type { Conversation } from "../live/chat";
import { Shared } from "../live/media";
import type { MediaId, Picked } from "../live/media";
import { Talk } from "../live/talk";
import type { TalkChange } from "../live/talk";
import { Chat, TaskCounts, TaskList, TaskOrPage } from "../live/tasks";
import type { TaskId } from "../live/tasks";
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
  const media = {
    upload: async (picked: Picked) => await upload("/media", Shared, picked),
    image: (id: MediaId) => source(`/media/${enc(id)}`),
  };

  const mediaOf = async (picked: Picked[]) => {
    const shared = await Promise.all(picked.map(media.upload));

    return shared.length ? { media: shared.map((one) => one.id) } : {};
  };

  const madeBy = async (path: string, body?: Named | { prompt: string; key: string }) => {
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

  const callSession: SessionAPI = {
    create: async (sdp, voice, about) => {
      const { session: opened, transport } = await request("/session", Opened, {
        method: "POST",
        body: { sdp, voice, from: "app", about: about === "asks" ? about : about?.task },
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
    talk: {
      get: async () => await request("/settings", Talk),
      change: async (change: TalkChange) =>
        await request("/settings", Talk, { method: "PUT", body: change }),
    },
    activity: {
      watch: async (after: number | undefined, signal: AbortSignal) => {
        try {
          return await request("/activity", AgentActivity, { after, signal });
        } catch (error) {
          // WHY: chex retired the call's agent board. Without a version the watcher stops here.
          if (error instanceof RefusedError && error.status === 404) {
            return { version: undefined, call: null, tasks: [], asks: [] };
          }

          throw error;
        }
      },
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
    tasks: {
      list: async (after?: number, signal?: AbortSignal) =>
        await request("/tasks", TaskList, { after, signal }),
      counts: async (after?: number, signal?: AbortSignal) =>
        await request("/tasks/summary", TaskCounts, { after, signal }),
      get: async (id: TaskId) => await request(`/tasks/${enc(id)}`, TaskOrPage),
      chat: async (id: TaskId, after?: number, signal?: AbortSignal) =>
        await request(`/tasks/${enc(id)}/chat`, Chat, { after, signal }),
      talk: async (id: TaskId) => {
        await send(`/tasks/${enc(id)}/talk`);
      },
      send: async (id: TaskId, text: string, key: string, picked: Picked[] = []) => {
        await send(`/tasks/${enc(id)}/chat`, { body: { text, key, ...(await mediaOf(picked)) } });
      },
      stop: async (id: TaskId) => {
        await send(`/tasks/${enc(id)}/stop`);
      },
    },
    channels: {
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
    // WHY: cached channels may predate the rollout. A legacy task write on new chex would create a Telegram topic.
    createTask: async (prompt: string, key: string, channelId?: ChannelId) => {
      const { channels } = await request("/channels", ChannelList);

      if (channelId && !channels.some((one) => one.id === channelId && isActiveProject(one))) {
        throw new Error("This project is unavailable. Choose another project or Standalone.");
      }

      if (hasTasks(channels)) {
        return await createWork(prompt, key, channelId);
      }

      if (!channels.length || channels.some((channel) => channel.status === undefined)) {
        throw new Error("Couldn’t determine how to create a task. Try again.");
      }

      return await madeBy("/channels", { prompt, key });
    },
    work: {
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
      read: async (id: ChannelId | WorkId, after?: number, signal?: AbortSignal) =>
        await request(`${threadPath(id)}/chat`, Chat, { after, signal }),
      send: async (
        { id, session }: Conversation,
        text: string,
        key: string,
        picked: Picked[] = [],
        replyTo?: string,
      ) => {
        await send(`${threadPath(id)}/chat`, {
          body: { text, key, replyTo, session, ...(await mediaOf(picked)) },
        });
      },
      stop: async ({ id, session }: Conversation) => {
        await send(`${threadPath(id)}/stop`, { body: { session } });
      },
      answer: async (
        { id, session }: Conversation,
        key: string,
        askId: string,
        choices: string[],
      ) => {
        await send(`${threadPath(id)}/answer`, { body: { key, askId, choices, session } });
      },
      dismiss: async ({ id, session }: Conversation, askId: string) => {
        await send(`${threadPath(id)}/dismiss`, { body: { askId, session } });
      },
    },
    asks: {
      list: async (after?: number, signal?: AbortSignal) =>
        await request("/asks", AskList, { after, signal }),
      check: async () => await request("/asks/check", Check),
      shot: (id: AskId, n: number) => source(`/asks/${enc(id)}/shots/${n}`),
      words: async (id: AskId) => await request(`/asks/${enc(id)}/words`, Words),
      answer: async (id: AskId, label: string | string[], picked: Picked[] = []) =>
        await request(`/asks/${enc(id)}/answer`, Sent, {
          method: "POST",
          body: {
            ...(Array.isArray(label) ? { labels: label } : { label }),
            ...(await mediaOf(picked)),
          },
        }),
      note: async (id: AskId, text: string, picked: Picked[] = []) =>
        await request(`/asks/${enc(id)}/note`, Sent, {
          method: "POST",
          body: { text, ...(await mediaOf(picked)) },
        }),
      dismiss: async (id: AskId) =>
        await request(`/asks/${enc(id)}/dismiss`, Sent, { method: "POST" }),
      undo: async (id: AskId) => {
        await send(`/asks/${enc(id)}/undo`);
      },
      act: async (id: string) => {
        await send(`/stuck/${enc(id)}/act`);
      },
      read: async (id: string) => {
        await send(`/fresh/${enc(id)}/read`);
      },
      talk: async () => {
        await send("/asks/talk");
      },
    },
  };
};
