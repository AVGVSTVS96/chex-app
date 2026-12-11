import type { Insets, Rect } from "@/screens/window";

export interface Page {
  area: Rect;
  margin: Insets;
  foot: number | "fold";
}
