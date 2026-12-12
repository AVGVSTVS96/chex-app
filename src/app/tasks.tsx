import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { TaskList } from "@/components/tasks/task-list";
import { useTaskList, useTasks } from "@/hooks/use-tasks";
import type { TaskTarget } from "@/live/task-selection";
import { taskFor, taskTarget } from "@/live/task-selection";
import { AdaptivePages } from "@/screens/tab-page";

const Tasks = () => {
  const open = useIsFocused();

  const { task: requested, agent: caller } = useLocalSearchParams<{
    task?: string;
    agent?: string;
  }>();

  const router = useRouter();
  const [target, select] = useState<TaskTarget>(null);

  useEffect(() => {
    if (open && (requested !== undefined || caller !== undefined)) {
      select(taskTarget(requested, caller));
      router.setParams({ task: undefined, agent: undefined });
    }
  }, [open, requested, caller, router]);

  const list = useTaskList(open);
  const lookup = target?.kind === "agent";
  const legacy = useTasks(open && lookup);
  const listed = taskFor(list.items, target, legacy.tasks, list.channels);

  return (
    <AdaptivePages
      tab="tasks"
      detail={
        target
          ? {
              id: target.id,
              back: {
                to: "Tasks",
                onPress: () => {
                  select(null);
                },
              },
              listed,
              offline: list.offline || (lookup && legacy.offline),
              loaded: list.current && (!lookup || legacy.current),
            }
          : null
      }
    >
      {({ paired, foot }) => (
        <TaskList
          items={list.items}
          failed={list.offline && !list.items}
          selected={paired && listed ? listed.id : null}
          alone={paired && target === null}
          foot={foot}
          onOpen={(selected) => {
            select({ kind: "task", id: selected.id });
          }}
          onStart={async (prompt, key) => {
            const made = await list.start(prompt, key);
            select({ kind: "task", id: made.id });
          }}
        />
      )}
    </AdaptivePages>
  );
};

export default Tasks;
