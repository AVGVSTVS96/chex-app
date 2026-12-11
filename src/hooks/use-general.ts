import { chex } from "@/chex";
import { useChannels } from "@/hooks/use-channels";
import { useKept } from "@/hooks/use-kept";
import { useSends } from "@/hooks/use-sends";
import { useWatch } from "@/hooks/use-watch";
import { generalOf } from "@/live/channels";
import { Chat } from "@/live/tasks";

export const useGeneral = (open: boolean) => {
  const { channels, offline } = useChannels(open, true);
  const general = channels && generalOf(channels);
  const id = general?.id ?? null;
  const [chat, keep] = useKept("general-chat", Chat);
  useWatch(
    open ? id : null,
    async (after, signal, channel) => await chex.channels.chat(channel, after, signal),
    keep,
  );
  const sends = useSends(id, chat);

  return { channels, general, chat, offline, ...sends };
};
