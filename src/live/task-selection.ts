import type { Channel } from "./channels";
import { sessionOf } from "./read";
import type { TaskItem } from "./task-list";
import type { TaskRow } from "./tasks";

export type TaskTarget = { kind: "task"; id: string } | { kind: "agent"; id: string } | null;

export const taskTarget = (task?: string, agent?: string): TaskTarget => {
  if (task !== undefined && task !== "") {
    return { kind: "task", id: task };
  }

  return agent === undefined || agent === "" ? null : { kind: "agent", id: agent };
};

// WHY: Calls can still link by session or agent. A task ID survives a fresh session.
export const taskFor = (
  items: TaskItem[] | undefined,
  target: TaskTarget,
  legacy: TaskRow[] | undefined,
  channels?: Channel[],
) => {
  const id =
    target?.kind === "agent"
      ? legacy?.find((row) => row.agents.some((one) => one.id === target.id))?.id
      : target?.id;

  if (id === undefined) {
    return;
  }

  const matches = (item: TaskItem) =>
    item.id === id ||
    sessionOf(item) === id ||
    item.previousSessions?.some((one) => one === id) === true;

  const channel = channels?.find(matches);

  return items?.find((item) => matches(item) || item.id === channel?.migratedTaskId) ?? channel;
};
