import { useState } from "react";

import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { failure } from "@/hooks/use-failures";
import type { ChannelId } from "@/live/channels";
import { arrived, newKey } from "@/live/chat";
import type { Sending } from "@/live/chat";
import type { Picked } from "@/live/media";
import type { Chat, ReplyTarget } from "@/live/tasks";

export type Sent = Sending<ChannelId>;

const post = async ({ id, key, text, media, settles, replyTo }: Sent) => {
  if (!settles) {
    await chex.channels.send(id, text, key, media, replyTo?.id);
  } else if (settles.choices) {
    await chex.channels.answer(id, key, settles.ask, settles.choices);
  } else {
    await chex.channels.dismiss(id, settles.ask);
  }
};

export const useSends = (id: ChannelId | null, chat: Chat | undefined) => {
  const [sending, setSending] = useState<Sent[]>([]);

  const deliver = (sent: Sent) => {
    const { failed: _, ...again } = sent;
    setSending((now) => [...now.filter(({ key }) => key !== sent.key), again]);
    void (async () => {
      try {
        await post(again);
      } catch (error) {
        const failed = { why: failure("Not sent", error), again: !(error instanceof RefusedError) };
        setSending((now) =>
          now.map((each) => (each.key === sent.key ? { ...each, failed } : each)),
        );
      }
    })();
  };

  const start = (what: Pick<Sent, "text" | "media" | "settles" | "replyTo">) => {
    if (id) {
      deliver({ id, key: newKey(), total: chat?.total ?? 0, ...what });
    }
  };

  return {
    pending: sending.filter((sent) => sent.id === id && !(chat && arrived(chat, sent))),
    send: (text: string, media: Picked[] = [], replyTo?: ReplyTarget) => {
      start({ text, media, ...(replyTo && { replyTo }) });
    },
    answer: (ask: string, choices: string[]) => {
      start({ text: choices.join(", "), media: [], settles: { ask, choices } });
    },
    dismiss: (ask: string) => {
      start({ text: "", media: [], settles: { ask, choices: null } });
    },
    retry: deliver,
  };
};
