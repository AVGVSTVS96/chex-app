import { useChannels, useConversation } from "@/hooks/use-channels";
import { useSidebar } from "@/hooks/use-sidebar";
import { selectionOf } from "@/live/sidebar";

export const useChat = (open: boolean) => {
  const { channels, offline, current: channelsCurrent } = useChannels(open);
  const { selected, thread, reveal } = useSidebar();
  const { channel } = selectionOf(channels ?? [], selected);
  const { offline: disconnected, ...conversation } = useConversation(channel, open);

  return {
    channels,
    channelsCurrent,
    channel,
    thread,
    reveal,
    offline: offline || disconnected,
    ...conversation,
  };
};
