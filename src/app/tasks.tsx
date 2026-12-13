import { useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";
import { useEffect, useState } from "react";

import { TaskList } from "@/components/tasks/task-list";
import { closeDrawer, openDrawer } from "@/hooks/use-drawer";
import { useTaskList, useTasks } from "@/hooks/use-tasks";
import type { TaskTarget } from "@/live/task-selection";
import { taskFor, taskTarget } from "@/live/task-selection";
import { AdaptivePages } from "@/screens/tab-page";

type Params = Partial<Record<"task" | "agent", string | undefined>>;

const Tasks = () => {
  const open = useIsFocused();

  const { task: requested, agent: caller } = useLocalSearchParams<Params>();
  const navigation = useNavigation<NavigationProp<{ tasks: Params }>>();
  const [target, setTarget] = useState<TaskTarget>(() => taskTarget(requested, caller));

  useEffect(() => {
    if (open && (requested !== undefined || caller !== undefined)) {
      closeDrawer();
      setTarget(taskTarget(requested, caller));
    }
  }, [open, requested, caller]);

  // WHY: keep the link through mounting, then clear it on this tab so the same URL opens again after Back.
  const select = (next: TaskTarget) => {
    setTarget(next);

    if (requested !== undefined || caller !== undefined) {
      navigation.setParams({ task: undefined, agent: undefined });
    }
  };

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
          channels={list.channels ?? []}
          failed={list.offline && !list.items}
          selected={paired && listed ? listed.id : null}
          alone={paired && target === null}
          foot={foot}
          onOpen={(selected) => {
            if ("sessionId" in selected && selected.sessionId === null) {
              openDrawer(selected.id);
            } else {
              select({ kind: "task", id: selected.id });
            }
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
