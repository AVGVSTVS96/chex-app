import type { TaskItem } from "./task-list";
import type { TaskRow } from "./tasks";

// WHY: Calls can still link by session or agent. A task ID survives a fresh session.
export const taskFor = (
  items: TaskItem[] | undefined,
  { task, agent }: { task: string | undefined; agent: string | undefined },
  legacy: TaskRow[] | undefined,
) => {
  const id =
    task ??
    (agent === undefined
      ? undefined
      : legacy?.find((row) => row.agents.some((one) => one.id === agent))?.id);

  return id === undefined
    ? undefined
    : items?.find(
        (item) => item.id === id || ("sessionId" in item ? item.sessionId : item.session) === id,
      );
};
