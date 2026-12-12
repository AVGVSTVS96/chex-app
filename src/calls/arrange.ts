import type { Rect, Room } from "@/screens/window";
import { calls, metrics, touch } from "@/ui/tokens";

export type Shape = "one" | "side" | "pages" | "halves";

export interface Arrangement {
  shape: Shape;
  call: Rect;
  words: Rect | undefined;
  top: number;
  foot: number;
}

// WHY: a fold parts the window into the call and its words, side by side upright and one over the other on its side; with no fold there's one page, and a wide one too short to stack the words under the orb lays them beside it.
export const arrange = ({ size, insets, fold }: Room, column: boolean): Arrangement => {
  const { width, height } = size;
  const top = insets.top + metrics.head.top;

  if (fold && "x" in fold) {
    return {
      shape: "pages",
      call: { x: 0, y: 0, width: fold.x, height },
      words: { x: fold.x, y: 0, width: width - fold.x, height },
      top,
      foot: column ? calls.foot.open : insets.bottom + calls.foot.bar,
    };
  }

  if (fold) {
    return {
      shape: "halves",
      call: { x: 0, y: 0, width, height: fold.y },
      words: { x: 0, y: fold.y, width, height: height - fold.y },
      top,
      foot: calls.foot.fold,
    };
  }

  return {
    shape: width > height && height < calls.short ? "side" : "one",
    call: { x: 0, y: 0, width, height },
    words: undefined,
    top,
    foot: column ? calls.foot.cover : insets.bottom + calls.foot.bar,
  };
};

// WHY: reserve the 40/60 split for an uninterrupted surface. On the Duo, the fold separates the persona and controls.
export const settingsSplit = ({ size, fold, insets }: Room, top: number) => {
  if (fold) {
    return "x" in fold ? fold.x : undefined;
  }

  return size.width > size.height - top - insets.bottom ? size.width * 0.4 : undefined;
};

export interface Stage {
  orb: { x: number; y: number };
  controls: number;
  caption: { x: number; top: number; width: number; bottom: number; under: boolean } | undefined;
}

// WHY: the orb sits in the middle of what the top row and the controls leave, a little high, as the eye centers it; on a call the cover has no page for the words, so they go under the orb, or beside it where the page is too short.
export const stageOf = ({ shape, call, top, foot }: Arrangement, on: boolean): Stage => {
  const row = top + metrics.tool;
  const controls = call.height - foot - (on ? metrics.tool : touch.call);
  const reach = calls.orb.size / 2;
  const middle = Math.max(row + reach, (row + controls) / 2 - calls.orb.lift);
  const width = Math.min(calls.caption.width, call.width - 2 * metrics.gutter);

  if (on && shape === "one") {
    const y = Math.max(row + reach, middle - calls.orb.captioned);

    return {
      orb: { x: call.width / 2, y },
      controls,
      caption: {
        x: (call.width - width) / 2,
        top: y + reach + calls.caption.under,
        width,
        bottom: controls,
        under: true,
      },
    };
  }

  if (on && shape === "side") {
    return {
      orb: { x: call.width / 4, y: middle },
      controls,
      caption: {
        x: call.width / 2,
        top: row,
        width: Math.min(calls.caption.width, call.width / 2 - metrics.gutter),
        bottom: controls,
        under: false,
      },
    };
  }

  return { orb: { x: call.width / 2, y: middle }, controls, caption: undefined };
};
