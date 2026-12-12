import type { CallId, CallSummary } from "@/live/calls";

export type Opening = "settings" | "calls" | undefined;

export type Panel = Opening | "voice";

export type Viewing = CallId | "live" | null;

// WHY: a call can disappear from history. A fallback beside the stage must never take its place when the phone folds.
export const sceneOf = (
  panel: Panel,
  viewing: Viewing,
  {
    both,
    on,
    live,
    past,
  }: { both: boolean; on: boolean; live: CallId | undefined; past: CallSummary[] | undefined },
) => {
  const current = on ? "live" : undefined;

  const selected =
    viewing === "live" || viewing === live ? current : past?.find((call) => call.id === viewing);

  const fallback = current ?? past?.[0];
  const shown = selected ?? (both ? fallback : undefined);
  const covered = !both && shown !== undefined;
  const back = panel ?? (covered ? "transcript" : undefined);

  return {
    shown,
    covered,
    back,
    viewing: selected === "live" ? selected : (selected?.id ?? null),
    highlighted: shown === "live" ? shown : (shown?.id ?? current),
  } as const;
};
