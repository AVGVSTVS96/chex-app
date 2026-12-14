import { router } from "expo-router";
import { useState } from "react";

import { chex } from "@/chex";
import { useChannels, useWorkList } from "@/hooks/use-channels";
import { closeDrawer } from "@/hooks/use-drawer";
import { useFailures } from "@/hooks/use-failures";
import { threadRoute } from "@/live/sidebar";
import { running, workSign } from "@/live/task-list";
import type { Work } from "@/live/work";

export const useTaskList = (open: boolean) => {
  const { channels } = useChannels(open);
  const { tasks, offline, current } = useWorkList(open);

  return { channels, items: tasks, offline, current, start: chex.work.create };
};

export const useTaskCounts = () => {
  const { tasks, current } = useWorkList(true);

  return {
    needs: tasks?.filter((task) => task.status === "needs_input").length ?? 0,
    working: current && (tasks?.some(running) ?? false),
  };
};

export const useUnstartedTask = (task: Work) => {
  const [busy, setBusy] = useState(false);
  const { failed, attempt } = useFailures();
  const closed = workSign(task) === "done";

  const act = async (action: "dismiss" | "reopen" | "start") => {
    if (busy) {
      return;
    }

    setBusy(true);
    await attempt(task.id, "Task not updated", async () => {
      if (action === "dismiss") {
        await chex.work.dismissTask(task.id);
        closeDrawer();
      } else if (action === "reopen") {
        await chex.work.setDone(task.id, false);
      } else {
        const started = await chex.work.start(task.id);

        closeDrawer();
        router.navigate(threadRoute(started.id));
      }
    });
    setBusy(false);
  };

  return { busy, closed, error: failed[task.id], act };
};
