import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import LiveScreen from "@/call/call-screen";
import type { Opening } from "@/call/call-screen";
import { CallsScreen } from "@/calls/calls-screen";
import type { Asking } from "@/components/tasks/pages";
import { server } from "@/hooks/use-server";
import { AskId } from "@/live/asks";
import { TABS } from "@/live/inbox";
import { TaskId } from "@/live/tasks";
import { SplitView } from "@/screens/split-view";
import { TabPage } from "@/screens/tab-page";
import { WindowRoom } from "@/screens/window-room";
import { theme } from "@/theme";

type Params = Partial<Record<string, string | string[]>>;

const Home = () => {
  const params = useLocalSearchParams<Params>();
  const link = useLink();

  return server.tasks === "hex" ? (
    <Split params={params}>
      <LiveScreen opening={openingOf(params)} link={link} />
    </Split>
  ) : (
    <TabPage color={theme.bg}>
      <Split params={params}>
        <Calls opening={openingOf(params)} link={link} />
      </Split>
    </TabPage>
  );
};

const Calls = ({ opening, link }: { opening: Opening; link: Opening | undefined }) => {
  const router = useRouter();

  return (
    <WindowRoom>
      {(room) =>
        room && (
          <CallsScreen
            room={room}
            opening={opening.open}
            link={link}
            onTasks={({ task, agent }) => {
              router.navigate({
                pathname: "/tasks",
                params: { ...(task && { task }), ...(agent !== undefined && { agent }) },
              });
            }}
          />
        )
      }
    </WindowRoom>
  );
};

const Split = ({ params, children }: { params: Params; children: ReactElement }) => {
  const split = one(params.split);

  return split === "first" || split === "second" ? (
    <SplitView side={split} share={shareOf(one(params.share))}>
      {children}
    </SplitView>
  ) : (
    children
  );
};

const useLink = () => {
  const [link, setLink] = useState<Opening>();

  useEffect(() => {
    const heard = Linking.addEventListener("url", ({ url }) => {
      setLink(openingOf(Linking.parse(url).queryParams ?? {}));
    });

    return () => {
      heard.remove();
    };
  }, []);

  return link;
};

const one = (value: string | string[] | undefined) => [value].flat()[0];

const openingOf = (params: Params): Opening => {
  const tasks = one(params.tasks);
  const ask = one(params.ask);
  const open = one(params.open);
  const split = one(params.split);

  const asking: Asking | undefined =
    ask === undefined || ask === ""
      ? undefined
      : { id: AskId.parse(ask), open: open === "reply" || open === "camera" ? open : undefined };

  return {
    tasks:
      tasks === undefined && !asking
        ? undefined
        : {
            task: tasks === undefined || tasks === "" ? undefined : TaskId.parse(tasks),
            stage: TABS.find(({ key }) => key === one(params.stage))?.key,
            ask: asking,
          },
    open: open === "settings" || open === "calls" ? open : undefined,
    reportPose: one(params.report) === "pose",
    compact: (split === "first" || split === "second") && one(params.size) !== "regular",
  };
};

const shareOf = (share?: string) => {
  const part = Number(share);

  return part > 0 && part < 1 ? part : 0.5;
};

export default Home;
