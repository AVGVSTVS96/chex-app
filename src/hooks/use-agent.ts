import { useContext, useEffect, useState } from "react";

import { chex } from "@/chex";
import { useChatSnapshot } from "@/hooks/use-channels";
import { useFailures } from "@/hooks/use-failures";
import { Showing } from "@/hooks/use-field";
import { useKept } from "@/hooks/use-kept";
import { useActive } from "@/hooks/use-watch";
import { Models, sameAgent } from "@/live/agent";
import type { Agent } from "@/live/agent";
import type { TaskItem } from "@/live/task-list";

const useModels = (open: boolean) => {
  const [models, keep] = useKept("models", Models);

  useEffect(() => {
    if (open) {
      void chex.models().then(keep, () => null);
    }
  }, [open, keep]);

  return models;
};

export const useAgent = (item: TaskItem) => {
  const showing = useContext(Showing);
  const active = useActive();
  const { chat, target } = useChatSnapshot(item, showing);
  const models = useModels(showing && active);
  const { failed, attempt } = useFailures();
  const [picked, pick] = useState<{ agent: Agent; over: Agent }>();
  const saved = chat?.agent;

  if (!saved || !models || !target) {
    return { choice: undefined, failed: failed[item.id] };
  }

  const choose = async (agent: Agent) => {
    pick({ agent, over: saved });

    const ok = await attempt(item.id, "Model not changed", async () => {
      await chex.chat.choose(target, agent);
    });

    if (!ok) {
      pick(undefined);
    }
  };

  return {
    choice: {
      ...models,
      agent: picked && sameAgent(picked.over, saved) ? picked.agent : saved,
      choose: (agent: Agent) => {
        void choose(agent);
      },
    },
    failed: failed[item.id],
  };
};

export type ModelChoice = NonNullable<ReturnType<typeof useAgent>["choice"]>;
