import { useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";
import { useEffect, useState } from "react";

import { TaskList } from "@/components/tasks/task-list";
import { closeDrawer, openDrawer } from "@/hooks/use-drawer";
import { useTaskList } from "@/hooks/use-tasks";
import { AdaptivePages } from "@/screens/tab-page";

type Params = Partial<Record<"task", string | undefined>>;

const Tasks = () => {
  const open = useIsFocused();

  const { task: requested } = useLocalSearchParams<Params>();
  const navigation = useNavigation<NavigationProp<{ tasks: Params }>>();
  const [target, setTarget] = useState(requested);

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
  const listed = list.items?.find((task) => task.id === target);

  return (
    <AdaptivePages
      tab="tasks"
      detail={
        target !== undefined && target !== ""
          ? {
              id: target,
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
          alone={paired && target === null}
          foot={foot}
          onOpen={(selected) => {
            if (selected.sessionId === null) {
              openDrawer(selected.id);
            } else {
              select(selected.id);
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
