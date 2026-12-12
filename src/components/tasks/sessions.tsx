import { useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import type { NavigationProp } from "expo-router/react-navigation";

import { TaskList } from "@/components/tasks/task-list";
import { TaskThread, WaitingThread } from "@/components/thread/task-thread";
import { useWorkDetail } from "@/hooks/use-channels";
import { useTaskList, useTasks } from "@/hooks/use-tasks";
import { taskFor } from "@/live/task-selection";
import { WorkId } from "@/live/work";
import { AdaptivePages } from "@/screens/tab-page";

export const SessionTasks = () => {
  const open = useIsFocused();
  const { task, agent } = useLocalSearchParams<{ task?: string; agent?: string }>();

  const navigation =
    useNavigation<
      NavigationProp<{ tasks: { task?: string | undefined; agent?: string | undefined } }>
    >();

  const list = useTaskList(open);
  const lookup = task === undefined && agent !== undefined;
  const legacy = useTasks(open && lookup);
  const target = task ?? agent;
  const listed = taskFor(list.items, { task, agent }, legacy.tasks);
  const work = WorkId.safeParse(task).data;
  const { detail, offline } = useWorkDetail(work ?? null, open && !listed);
  const item = listed ?? detail?.task;

  const select = (id?: string) => {
    navigation.setParams({ task: id, agent: undefined });
  };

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
              render: ({ active, foot }) =>
                item ? (
                  <TaskThread key={item.id} item={item} open={active} foot={foot} />
                ) : (
                  <WaitingThread
                    offline={offline || list.offline || (lookup && legacy.offline)}
                    missing={!work && list.current && (!lookup || legacy.current)}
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
          alone={paired && target === undefined}
          foot={foot}
          onOpen={(selected) => {
            select(selected.id);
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
