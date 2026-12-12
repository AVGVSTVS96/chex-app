import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { CallsScreen } from "@/calls/calls-screen";
import type { Opening } from "@/calls/scene";
import { SplitView } from "@/screens/split-view";
import { TabPage } from "@/screens/tab-page";
import { WindowRoom } from "@/screens/window-room";
import { theme } from "@/theme";

type Params = Partial<Record<string, string | string[]>>;

const Home = () => {
  const params = useLocalSearchParams<Params>();
  const link = useLink();

  return (
    <TabPage color={theme.bg}>
      <Split params={params}>
        <Calls opening={openingOf(params)} link={link} />
      </Split>
    </TabPage>
  );
};

const Calls = ({ opening, link }: { opening: Opening; link: { open: Opening } | undefined }) => {
  const router = useRouter();

  return (
    <WindowRoom>
      {(room) =>
        room && (
          <CallsScreen
            room={room}
            opening={opening}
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
  const [link, setLink] = useState<{ open: Opening }>();

  useEffect(() => {
    const heard = Linking.addEventListener("url", ({ url }) => {
      const { scheme, hostname, path, queryParams } = Linking.parse(url);

      if (scheme === "chexapp" && hostname === null && (path ?? "") === "") {
        setLink({ open: openingOf(queryParams ?? {}) });
      }
    });

    return () => {
      heard.remove();
    };
  }, []);

  return link;
};

const one = (value: string | string[] | undefined) => [value].flat()[0];

const openingOf = (params: Params): Opening => {
  const open = one(params.open);

  return open === "settings" || open === "calls" ? open : undefined;
};

const shareOf = (share?: string) => {
  const part = Number(share);

  return part > 0 && part < 1 ? part : 0.5;
};

export default Home;
