import { useEffect, useRef } from "react";

import type { Call } from "@/call/call";
import type { CallSummary } from "@/live/calls";

// WHY: chex lists a call a moment after it ends, so the app adds the one it just made itself and it joins the history at once.
export const useEndedCall = (call: Call, voice: string, add: (call: CallSummary) => void) => {
  const started = useRef<string | null>(null);
  const live = call.kind === "here" && call.phase === "live";
  const ended = call.kind === "none" ? call.last : undefined;
  useEffect(() => {
    if (live && started.current === null) {
      started.current = new Date().toISOString();
    }

    if (!ended?.id || ended.from !== "app" || started.current === null) {
      return;
    }

    add({
      id: ended.id,
      started: started.current,
      ended: new Date().toISOString(),
      end: ended.ending,
      from: "app",
      voice,
      seconds: ended.seconds,
      tasks: 0,
      preview:
        ended.words
          .find((entry) => entry.role === "user")
          ?.text.trim()
          .slice(0, 160) ?? "",
    });
    started.current = null;
  }, [call.kind, live]);
};
