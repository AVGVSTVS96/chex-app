import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { ChannelSidebar } from "@/components/chat/sidebar";
import { setSidebarOpen, useSidebar } from "@/hooks/use-sidebar";
import { motion } from "@/motion";
import { sidebarPlace } from "@/screens/sidebar-place";
import type { Room } from "@/screens/window";
import { theme } from "@/theme";
import { radius } from "@/ui/tokens";

import { SidebarView } from "../../modules/sidebar";

// WHY: the container is there before the room is, shut and with no width, so the tabs inside it never remount when the room arrives. Its ground is the sidebar's colour, so a drag past fully open shows no gap between the two.
export const Sidebar = ({ room, children }: { room: Room | undefined; children: ReactNode }) => {
  const { open, enabled } = useSidebar();
  const place = room && sidebarPlace(room);

  return (
    <View style={styles.ground}>
      <SidebarView
        open={open && enabled && place !== undefined}
        enabled={enabled && place !== undefined}
        reach={place?.width ?? 0}
        corner={radius.screen}
        scrim={theme.scrim}
        closeLabel="Close channels"
        feel={motion.sidebar}
        onOpenChange={setSidebarOpen}
        sidebar={place ? <ChannelSidebar place={place} open={open} /> : null}
      >
        {children}
      </SidebarView>
    </View>
  );
};

const styles = StyleSheet.create({ ground: { flex: 1, backgroundColor: theme.bg } });
