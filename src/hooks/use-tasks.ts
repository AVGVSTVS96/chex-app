import { router } from "expo-router";
import { useState } from "react";
import * as z from "zod/mini";

import { chex } from "@/chex";
import { useChannels, useWorkList } from "@/hooks/use-channels";
import { closeDrawer } from "@/hooks/use-drawer";
import { useFailures } from "@/hooks/use-failures";
import { useKept } from "@/hooks/use-kept";
import { useWatch } from "@/hooks/use-watch";
import { hasTasks, isTaskTopic } from "@/live/channels";
import { threadRoute } from "@/live/sidebar";
import { taskTitle, workSign } from "@/live/task-list";
import { TaskRow } from "@/live/tasks";
import type { Work } from "@/live/work";

export const useTaskList = (open: boolean) => {
  const list = useChannels(open);
  const separate = !!list.channels && hasTasks(list.channels);
  const work = useWorkList(open && separate);

  return {
    channels: list.channels,
    items: separate ? work.tasks : list.channels?.filter(isTaskTopic),
    offline: separate ? work.offline : list.offline,
    current: separate ? work.current : list.current,
    start: chex.createTask,
  };
};

export const useTaskCounts = () => {
  const { items } = useTaskList(true);

  return { needs: items?.filter((item) => taskTitle(item).sign === "needs").length ?? 0 };
};

// WHY: Calls from the original API link by agent, so a legacy session lookup can still be needed.
export const useTasks = (open: boolean) => {
  const [tasks, keep] = useKept("tasks", z.array(TaskRow));

  const watching = useWatch(open ? "tasks" : null, chex.tasks.list, (list) => {
    keep(list.tasks);
  });

  return { tasks, offline: watching === "offline", current: watching === "current" };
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
