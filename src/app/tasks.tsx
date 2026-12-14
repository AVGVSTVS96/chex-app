import { useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";
import { useEffect, useState } from "react";

import { TaskList } from "@/components/tasks/task-list";
import { closeDrawer, openDrawer } from "@/hooks/use-drawer";
import { useRemember } from "@/hooks/use-resume";
import { useTaskList } from "@/hooks/use-tasks";
import { tasksPath } from "@/live/resume";
import { selectedTask } from "@/live/task-list";
import type { TaskSelection } from "@/live/task-list";
import type { RevealQuestion } from "@/live/thread";
import { AdaptivePages } from "@/screens/tab-page";

type Params = Partial<Record<"task" | "ask", string | undefined>>;

const Tasks = () => {
  const open = useIsFocused();

  const { task: requested, ask } = useLocalSearchParams<Params>();
  const navigation = useNavigation<NavigationProp<{ tasks: Params }>>();

  const [selection, setSelection] = useState<TaskSelection | undefined>(
    requested === undefined ? undefined : { id: requested },
  );

  const target = selection?.id;
  const [reveal, setReveal] = useState<RevealQuestion>({ visit: 0, ask });
  useRemember(requested === undefined ? tasksPath(target, reveal.ask) : tasksPath(requested, ask));

  useEffect(() => {
    if (open && requested !== undefined) {
      closeDrawer();
      setSelection({ id: requested });
      setReveal((last) => ({ visit: last.visit + 1, ask }));
      navigation.setParams({ task: undefined, ask: undefined });
    }
  }, [open, requested, ask, navigation]);

  const select = (next?: TaskSelection) => {
    setSelection(next);
    setReveal((last) => ({ visit: last.visit + 1 }));
  };

  const list = useTaskList(open);
  const selected = target !== undefined && target !== "";
  const listed = selectedTask(list.items, selection);

  return (
    <AdaptivePages
      tab="tasks"
      detail={
        selected
          ? {
              id: target,
              reveal,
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
              select(task);
            }
          }}
          onStart={async (prompt, key) => {
            const made = await list.start(prompt, key);
            select(made);
          }}
        />
      )}
    </AdaptivePages>
  );
};

export default Tasks;
