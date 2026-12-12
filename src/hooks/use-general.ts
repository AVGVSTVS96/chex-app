import { useChannels, useConversation } from "@/hooks/use-channels";
import { useSidebar } from "@/hooks/use-sidebar";
import { selectionOf } from "@/live/sidebar";

export const useChat = (open: boolean) => {
  const { channels, offline } = useChannels(open);
  const { selected, thread } = useSidebar();
  const { channel } = selectionOf(channels ?? [], selected);
  const { offline: disconnected, ...conversation } = useConversation(channel, open);

  return { channels, channel, thread, offline: offline || disconnected, ...conversation };
};
