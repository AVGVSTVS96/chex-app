import { clock, ENDINGS } from "@/live/calls";
import type { LiveSession } from "@/live/session";
import type { LiveSnapshot } from "@/live/types";

export const controlCall = (
  session: Pick<LiveSession, "toggleMute" | "stop">,
  activityId: string | undefined,
  { source, target }: { source: string; target: string },
) => {
  if (source !== activityId) {
    return;
  }

  if (target === "mute") {
    session.toggleMute();
  }

  if (target === "end") {
    void session.stop();
  }
};

export const activityState = ({
  status,
  muted,
  interrupted,
}: Pick<LiveSnapshot, "status" | "muted" | "interrupted">) => {
  switch (status) {
    case "connecting":
    case "reconnecting": {
      return status;
    }

    case "connected": {
      if (interrupted) {
        return "paused";
      }

      return muted ? "muted" : "live";
    }

    case "disconnecting": {
      return "ending";
    }

    case "idle":
    case "error": {
      return "ended";
    }
  }
};

export const activityOutcome = (
  { ending, elapsedSeconds }: Pick<LiveSnapshot, "ending" | "elapsedSeconds">,
  since: number,
) => {
  if (!ending) {
    return { outcome: "Call ended" };
  }

  const { line, bad } = ENDINGS[ending];
  const timed = since !== 0 && ending !== "no-connect";

  return { outcome: timed ? `${line} · ${clock(elapsedSeconds * 1000)}` : line, bad };
};
