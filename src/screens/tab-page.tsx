import { Column, Spacer } from "@expo/ui";
import { animation, frame } from "@expo/ui/swift-ui/modifiers";
import { useIsFocused } from "expo-router";
import { useState } from "react";
import type { ReactNode } from "react";
import type { ColorValue } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { PageChrome } from "@/components/tasks/bar";
import { ThreadDetail } from "@/components/thread/task-thread";
import type { ThreadSelection } from "@/components/thread/task-thread";
import { Showing } from "@/hooks/use-field";
import { motion, rowsKey } from "@/motion";
import { useColumnBack, useDockFoot } from "@/screens/shell";
import { theme } from "@/theme";
import { Host } from "@/ui/host";

import { PagesView } from "../../modules/pages";

// WHY: Calls and its sheets need their own local safe area after the side column.
export const TabPage = ({ color, children }: { color: ColorValue; children: ReactNode }) => (
  <SafeAreaView edges={["left", "right"]} style={{ flex: 1, backgroundColor: color }}>
    <SafeAreaProvider>{children}</SafeAreaProvider>
  </SafeAreaView>
);

interface Page {
  active: boolean;
  foot: number;
}

// WHY: SwiftUI sizes both panes in one pass. JS only needs visibility for focus and selection.
export const AdaptivePages = ({
  tab,
  detail,
  children,
}: {
  tab: "chat" | "tasks";
  detail: ThreadSelection | null;
  children: (page: Page & { paired: boolean }) => ReactNode;
}) => {
  const { left, right } = useSafeAreaInsets();
  const foot = useDockFoot();
  const focused = useIsFocused();
  const [paired, setPaired] = useState(false);
  const inColumn = useColumnBack(detail?.back);
  const primary = focused && (!detail || paired);
  const secondary = focused && !!detail;

  return (
    <SafeAreaView
      edges={["left", "right", "top"]}
      style={{ flex: 1, backgroundColor: theme.sheet }}
    >
      <Host seedColor={theme.tint} avoids="keyboard" testID={`${tab}-page`} style={{ flex: 1 }}>
        <PagesView
          detailPresented={!!detail}
          bleed={{ leading: left, trailing: right }}
          onCapacityChange={setPaired}
          modifiers={[fill, animation(motion.page, rowsKey([detail?.id ?? ""]))]}
        >
          <Column alignment="center" spacing={0} modifiers={[fill]}>
            <Showing value={primary}>{children({ active: primary, paired, foot })}</Showing>
          </Column>
          <Column alignment="center" spacing={0} modifiers={[fill]}>
            <PageChrome value={inColumn ? {} : { back: detail?.back }}>
              <Showing value={secondary}>
                {detail ? (
                  <ThreadDetail selection={detail} open={secondary} foot={foot} />
                ) : (
                  <Spacer />
                )}
              </Showing>
            </PageChrome>
          </Column>
        </PagesView>
      </Host>
    </SafeAreaView>
  );
};

const fill = frame({ minHeight: 0, maxHeight: Infinity, maxWidth: Infinity, alignment: "top" });
