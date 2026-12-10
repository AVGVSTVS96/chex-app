import { HexTasks } from "@/archive/hex/tasks";
import { shapeOf, usePages } from "@/components/tasks/pages";
import type { Move, Pages, Room, Stack } from "@/components/tasks/pages";
import { SessionTasks } from "@/components/tasks/sessions";
import { server } from "@/hooks/use-server";
import type { Counts } from "@/hooks/use-tasks";
import type { TaskRow } from "@/live/tasks";

export interface TasksProps {
  open: boolean;
  stack: Stack;
  onMove: (move: Move) => void;
  haptics: boolean;
  onTalk: (task: TaskRow) => void;
  onGoThrough: () => void;
  onOpenCall: (id: string) => void;
  onCounts: (counts: Counts | undefined) => void;
}

export const TasksView = ({
  width,
  foot = 0,
  ...view
}: TasksProps & { width?: number | undefined; foot?: number }) => {
  const room = { width, foot, paged: false };
  const pages = usePages({ stack: view.stack, onMove: view.onMove, shape: shapeOf(room) });

  return <Tasks {...view} pages={pages} room={room} />;
};

export const Tasks = (props: TasksProps & { pages: Pages; room: Room }) =>
  server.tasks === "hex" ? <HexTasks {...props} /> : <SessionTasks {...props} />;
