import { useState } from "react";

import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { useFailures, failure } from "@/hooks/use-failures";
import { useWatch } from "@/hooks/use-watch";
import type { ChannelDetail, ChannelId } from "@/live/channels";
import { arrived, newKey } from "@/live/chat";
import type { Sending } from "@/live/chat";
import type { Picked } from "@/live/media";
import type { Chat } from "@/live/tasks";

export type Sent = Sending<ChannelId>;

export const useThread = (id: ChannelId | null, open: boolean) => {
  const [seen, setSeen] = useState<{ id: ChannelId; chat: Chat }>();
  const [shown, setShown] = useState<{ id: ChannelId; detail: ChannelDetail }>();
  const [sending, setSending] = useState<Sent[]>([]);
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
  const pending = sending.filter((sent) => sent.id === id && !(chat && arrived(chat, sent)));

  const deliver = (sent: Sent) => {
    const { failed: _, ...again } = sent;
    setSending((now) => [...now.filter(({ key }) => key !== sent.key), again]);
    void (async () => {
      try {
        await (sent.answers
          ? chex.channels.answer(sent.id, sent.key, sent.answers.ask, sent.answers.choices)
          : chex.channels.send(sent.id, sent.text, sent.key, sent.media));
      } catch (error) {
        const failed = { why: failure("Not sent", error), again: !(error instanceof RefusedError) };
        setSending((now) =>
          now.map((each) => (each.key === sent.key ? { ...each, failed } : each)),
        );
      }
    })();
  };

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
    pending,
    offline: reading === "offline" && !chat,
    failed: id ? tries.failed[id] : undefined,
    send: (text: string, media: Picked[] = []) => {
      if (id) {
        deliver({ id, key: newKey(), text, media, total: chat?.total ?? 0 });
      }
    },
    answer: (ask: string, choices: string[]) => {
      if (id) {
        deliver({
          id,
          key: newKey(),
          text: choices.join(", "),
          media: [],
          total: chat?.total ?? 0,
          answers: { ask, choices },
        });
      }
    },
    retry: deliver,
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
