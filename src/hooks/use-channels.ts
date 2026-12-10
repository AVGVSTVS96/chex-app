import { useState } from "react";
import * as z from "zod/mini";

import { hex } from "@/hex";
import { useKept } from "@/hooks/use-kept";
import { useWatch } from "@/hooks/use-watch";
import { Channel } from "@/live/channels";

export const useChannels = (open: boolean, archived = false) => {
  const [channels, keep] = useKept(archived ? "channels-archived" : "channels", z.array(Channel));
  const list = archived ? hex.channels.withArchived : hex.channels.list;
  const [version, setVersion] = useState<number>();

  const watching = useWatch(open ? "channels" : null, list, (listed) => {
    keep(listed.channels);
    setVersion(listed.version);
  });

  return { channels, version, offline: watching === "offline" };
};
