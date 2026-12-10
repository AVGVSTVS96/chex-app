import { Spacer } from "@expo/ui";
import { ZStack } from "@expo/ui/swift-ui";
import { animation, clipped, frame } from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";
import { Linking } from "react-native";

import { PageChrome } from "@/components/tasks/bar";
import { PAGED, PageAt, upTo } from "@/components/tasks/page-at";
import { Showing, spotOf } from "@/components/tasks/pages";
import type { Level, Pages, Room } from "@/components/tasks/pages";
import { Waiting } from "@/components/tasks/parts";
import { SessionThread } from "@/components/tasks/session-thread";
import { TaskList } from "@/components/tasks/task-list";
import { ThreadHeader } from "@/components/tasks/thread-header";
import { startTask, useChannels } from "@/hooks/use-channels";
import { useChat } from "@/hooks/use-chat";
import { useTask, useTasks } from "@/hooks/use-tasks";
import { taskIn } from "@/live/inbox";
import { motion, rowsKey } from "@/motion";
import { useColumnBack } from "@/screens/shell";
import { theme } from "@/theme";
import { metrics } from "@/ui/tokens";

import { PagesView } from "../../../modules/pages";

export const SessionTasks = ({
  open,
  pages,
  room,
}: {
  open: boolean;
  pages: Pages;
  room: Room;
}) => {
  const { channels, version, offline } = useChannels(open, "archived");
  const chosen = useChosen(open, pages);
  const { task, ...answered } = useTask(chosen, version);
  const said = useChat(chosen, open);

  // WHY: nothing opens by itself: with no task open the list is the only page, and takes the screen.
  const levels: Level[] = ["list", ...pages.path];
  const spot = (level: Level) => spotOf(level, { ...pages, levels }, room);

  const back = pages.path.length
    ? {
        to: "Tasks",
        onPress: () => {
          pages.go({ to: "topic", id: null });
        },
      }
    : undefined;

  const inColumn = useColumnBack(back);

  const page = (level: Level, children: ReactNode) => (
    <PageAt key={level} paged>
      <PageChrome.Provider value={level === "list" || inColumn ? {} : { back }}>
        <Showing.Provider value={open && spot(level).shown}>{children}</Showing.Provider>
      </PageChrome.Provider>
    </PageAt>
  );

  return (
    <PagesView
      pages={["list", "topic"]}
      one={levels}
      two={levels}
      columns={levels}
      {...PAGED}
      meet={room.meet ?? 0}
      edge={theme.edge}
      onShape={pages.placed}
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "top" }),
        upTo(),
        clipped(),
        animation(motion.page, rowsKey([...pages.path, chosen ?? ""])),
      ]}
    >
      {[
        page(
          "list",
          <TaskList
            channels={channels}
            failed={offline && !channels}
            selected={pages.shape === "one" ? null : chosen}
            alone={pages.shape !== "one" && !pages.path.length}
            foot={spot("list").foot}
            onOpen={(id) => {
              pages.go({ to: "topic", id });
            }}
            onStart={async (prompt, key) => {
              const made = await startTask(prompt, key);
              pages.go({ to: "topic", id: made.session });
            }}
          />,
        ),
        page(
          "topic",
          <ZStack
            alignment="top"
            modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
          >
            {task ? (
              <>
                <SessionThread
                  thread={task}
                  task={task}
                  answered={answered}
                  chat={said.chat}
                  pending={said.pending}
                  failed={said.failed}
                  agent={pages.agent}
                  foot={spot("topic").foot}
                  head={metrics.head.under}
                  onSend={said.send}
                  onRetry={said.retry}
                  onStop={() => {
                    void said.stop();
                  }}
                />
                <ThreadHeader thread={task} onOpen={openLink} />
              </>
            ) : null}
            {!task && chosen ? <Waiting {...answered} gone="This task is gone" /> : null}
            {!task && !chosen ? <Spacer /> : null}
          </ZStack>,
        ),
      ]}
    </PagesView>
  );
};

const openLink = (link: string) => {
  void Linking.openURL(link).catch(() => null);
};

// WHY: a call's agent line names only its agent, and /channels lists no agents, so the session that ran it is still read from /tasks, and only then.
const useChosen = (open: boolean, pages: Pages) => {
  const named = pages.path.length ? taskIn(pages.task) : null;
  const sought = pages.path.length && !named ? pages.agent : null;
  const { tasks } = useTasks(open && sought !== null);

  return named ?? tasks?.find((row) => row.agents.some((agent) => agent.id === sought))?.id ?? null;
};
