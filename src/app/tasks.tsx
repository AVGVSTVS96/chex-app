import { useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";
import { useEffect, useState } from "react";

import { TaskList } from "@/components/tasks/task-list";
import { closeDrawer, openDrawer } from "@/hooks/use-drawer";
import { useRemember } from "@/hooks/use-resume";
import { useTaskList } from "@/hooks/use-tasks";
import { tasksPath } from "@/live/resume";
import { AdaptivePages } from "@/screens/tab-page";

type Params = Partial<Record<"task", string | undefined>>;

const Tasks = () => {
  const open = useIsFocused();

  const { task: requested } = useLocalSearchParams<Params>();
  const navigation = useNavigation<NavigationProp<{ tasks: Params }>>();
  const [target, setTarget] = useState(requested);
  const [visit, setVisit] = useState(0);
  useRemember(tasksPath(requested ?? target));

  useEffect(() => {
    if (open && requested !== undefined) {
      closeDrawer();
      setTarget(requested);
    }
  }, [open, requested]);

  // WHY: keep the link through mounting, then clear it on this tab so the same URL opens again after Back.
  const select = (next?: string) => {
    setTarget(next);

    if (requested !== undefined) {
      navigation.setParams({ task: undefined });
    }
  };

  const list = useTaskList(open);
  const selected = target !== undefined && target !== "";
  const listed = list.items?.find((task) => task.id === target);

  return (
    <AdaptivePages
      tab="tasks"
      detail={
        selected
          ? {
              id: target,
              reveal: { visit },
              back: {
                to: "Tasks",
                onPress: () => {
                  select();
                },
              },
              listed,
              offline: list.offline,
              loaded: list.current,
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
          alone={paired && !selected}
          foot={foot}
          onOpen={(task) => {
            if (task.sessionId === null) {
              openDrawer(task.id);
            } else {
              setVisit((previous) => previous + 1);
              select(task.id);
            }
          }}
          onStart={async (prompt, key) => {
            const made = await list.start(prompt, key);
            select(made.id);
          }}
        />
      )}
    </AdaptivePages>
  );
};

export default Tasks;
