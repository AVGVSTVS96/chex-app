import { useState } from "react";

import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { useChannels } from "@/hooks/use-channels";
import { failure } from "@/hooks/use-failures";
import { useKept } from "@/hooks/use-kept";
import { useWatch } from "@/hooks/use-watch";
import { generalOf } from "@/live/channels";
import { arrived, newKey } from "@/live/chat";
import type { Posted } from "@/live/general";
import type { Picked } from "@/live/media";
import { Chat } from "@/live/tasks";

export const useGeneral = (open: boolean) => {
  const { channels, offline } = useChannels(open, true);
  const general = channels && generalOf(channels);
  const id = general?.id ?? null;
  const [chat, keep] = useKept("general-chat", Chat);
  const [sending, setSending] = useState<Posted[]>([]);
  useWatch(
    open ? id : null,
    async (after, signal, channel) => await chex.channels.chat(channel, after, signal),
    keep,
  );

  const deliver = (sent: Posted) => {
    if (!id) {
      return;
    }

    const { failed: _, ...again } = sent;
    setSending((now) => [...now.filter(({ key }) => key !== sent.key), again]);
    void (async () => {
      try {
        await chex.channels.send(id, sent.text, sent.key, sent.media);
      } catch (error) {
        const failed = { why: failure("Not sent", error), again: !(error instanceof RefusedError) };
        setSending((now) =>
          now.map((each) => (each.key === sent.key ? { ...each, failed } : each)),
        );
      }
    })();
  };

  return {
    channels,
    general,
    chat,
    offline,
    pending: sending.filter((sent) => !(chat && arrived(chat, sent))),
    send: (text: string, media: Picked[]) => {
      deliver({ key: newKey(), text, media, total: chat?.total ?? 0 });
    },
    retry: deliver,
  };
};
