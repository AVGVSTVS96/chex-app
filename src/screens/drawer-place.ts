import type { Room } from "@/screens/window";
import { gutters, metrics } from "@/ui/tokens";

const { top, under, width: page, narrow, clear } = metrics.drawer;

// WHY: the drawer is a page wide and never over status. A window with room to spare centers it, short of the side column so the tab bar stays in reach; beside a column it takes the page; and where that page is too narrow, the upright cover, it rises under the column, lower, its content clear of the status that shows through.
export const drawerPlace = ({ size, insets }: Room) => {
  const free = size.width - insets.left - insets.right;
  const column = Math.max(insets.left, insets.right);
  const span = spanOf(size.width, free, insets.left);
  const lowered = column > 0 && free < narrow;

  return {
    ...span,
    top: insets.top + (lowered ? under : top),
    leading: Math.max(gutters.drawer, insets.left - span.x + clear),
    trailing: Math.max(gutters.drawer, insets.right - (size.width - span.x - span.width) + clear),
  };
};

const spanOf = (window: number, free: number, left: number) => {
  if (free >= page + 2 * metrics.tool) {
    return { x: (window - page) / 2, width: page };
  }

  return free < narrow ? { x: 0, width: window } : { x: left, width: free };
};

export type DrawerPlace = ReturnType<typeof drawerPlace>;
