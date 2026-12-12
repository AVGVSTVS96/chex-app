import type { Room } from "@/screens/window";
import { metrics } from "@/ui/tokens";

const { share, most } = metrics.sidebar;

export interface SidebarPlace {
  width: number;
  top: number;
  leading: number;
  bottom: number;
}

// WHY: the sidebar is a share of the window, never the whole of it, so a slice of the app stays in view to tap back to. A side column on the left lies over it, so it grows by that inset and its content starts past it.
export const sidebarPlace = ({ size, insets, bar }: Room): SidebarPlace => {
  const leading = bar === "left" ? insets.left : 0;

  return {
    width: Math.min(most, Math.round((size.width - leading) * share)) + leading,
    top: insets.top,
    leading,
    bottom: insets.bottom,
  };
};
