import { useState } from "react";
import * as z from "zod/mini";

import { hex } from "@/hex";
import { useKept } from "@/hooks/use-kept";
import { useWatch } from "@/hooks/use-watch";
import { Channel } from "@/live/channels";

const READS = {
  active: { kept: "channels", ask: hex.channels.list },
  archived: { kept: "channels-archived", ask: hex.channels.withArchived },
};

export const useChannels = (open: boolean, archived = false) => {
  const { kept, ask } = READS[archived ? "archived" : "active"];
  const [channels, keep] = useKept(kept, z.array(Channel));
  const [version, setVersion] = useState<number>();

  const watching = useWatch(open ? kept : null, ask, (list) => {
    keep(list.channels);
    setVersion(list.version);
  });

  return { channels, version, offline: watching === "offline" };
};

export const startTask = async (prompt: string, key: string) =>
  await hex.channels.create({ prompt, key });
