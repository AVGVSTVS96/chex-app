import { useState } from "react";

import { chex } from "@/chex";
import { useFailures } from "@/hooks/use-failures";
import { useSends } from "@/hooks/use-sends";
import { useWatch } from "@/hooks/use-watch";
import type { ChannelDetail, ChannelId } from "@/live/channels";
import type { Chat } from "@/live/tasks";

export type { Sent } from "@/hooks/use-sends";

export const useThread = (id: ChannelId | null, open: boolean) => {
  const [seen, setSeen] = useState<{ id: ChannelId; chat: Chat }>();
  const [shown, setShown] = useState<{ id: ChannelId; detail: ChannelDetail }>();
  const tries = useFailures();
  const watched = open ? id : null;

  const reading = useWatch(
    watched,
    async (after, signal, channel) => await chex.channels.chat(channel, after, signal),
    (chat, channel) => {
      setSeen({ id: channel, chat });
    },
  );

  useWatch(
    watched,
    async (after, signal, channel) => await chex.channels.get(channel, after, signal),
    (detail, channel) => {
      setShown({ id: channel, detail });
    },
  );

  const chat = seen?.id === id ? seen.chat : undefined;
  const detail = shown?.id === id ? shown.detail : undefined;
  const sends = useSends(id, chat);

  const attempt = (what: string, work: (channel: ChannelId) => Promise<void>) => {
    if (id) {
      void tries.attempt(id, what, async () => {
        await work(id);
      });
    }
  };

  return {
    chat,
    detail,
    ...sends,
    offline: reading === "offline" && !chat,
    failed: id ? tries.failed[id] : undefined,
    stop: () => {
      attempt("Not stopped", chex.channels.stop);
    },
    setDone: (done: boolean) => {
      attempt(done ? "Not marked done" : "Not reopened", async (channel) => {
        await (done ? chex.channels.close(channel) : chex.channels.reopen(channel));
      });
    },
  };
};

export type Thread = ReturnType<typeof useThread>;
