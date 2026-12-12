import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { TaskList } from "@/components/tasks/task-list";
import { TaskThread, WaitingThread } from "@/components/thread/task-thread";
import { useWorkDetail } from "@/hooks/use-channels";
import { useTaskList, useTasks } from "@/hooks/use-tasks";
import type { TaskTarget } from "@/live/task-selection";
import { taskFor, taskTarget } from "@/live/task-selection";
import { WorkId } from "@/live/work";
import { AdaptivePages } from "@/screens/tab-page";

export const SessionTasks = () => {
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
  const listed = taskFor(list.items, target, legacy.tasks);
  const work = WorkId.safeParse(target?.kind === "task" ? target.id : undefined).data;
  const { detail, offline, missing } = useWorkDetail(work ?? null, open && !listed);
  const item = listed ?? detail?.task;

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
              render: ({ active, foot }) =>
                item ? (
                  <TaskThread key={item.id} item={item} open={active} foot={foot} />
                ) : (
                  <WaitingThread
                    offline={offline || list.offline || (lookup && legacy.offline)}
                    missing={missing || (!work && list.current && (!lookup || legacy.current))}
                  />
                ),
            }
          : null
      }
    >
      {({ paired, foot }) => (
        <TaskList
          items={list.items}
          failed={list.offline && !list.items}
          selected={paired && item ? item.id : null}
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
