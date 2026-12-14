import { addUserInteractionListener, after } from "expo-widgets";
import type { LiveActivity } from "expo-widgets";
import { useEffect, useRef, useSyncExternalStore } from "react";

import { activityOutcome, activityState, controlCall } from "@/call/activity";
import CallActivity from "@/live/call-activity";
import type { CallActivityProps } from "@/live/call-activity";
import type { LiveSession } from "@/live/session";

const LINGER = 2 * 60_000;

export const useCallActivity = (session: LiveSession, orb: string) => {
  const activity = useRef<LiveActivity<CallActivityProps>>(null);
  const since = useRef(0);
  const read = () => activityState(session.getSnapshot());
  const state = useSyncExternalStore(session.subscribe, read, read);

  useEffect(() => {
    for (const fromEarlierLaunch of CallActivity.getInstances()) {
      void fromEarlierLaunch.end("immediate").catch(() => null);
    }

    const controls = addUserInteractionListener((event) => {
      controlCall(session, activity.current?.getId(), event);
    });

    return () => {
      controls.remove();
      void activity.current?.end("immediate").catch(() => null);
      activity.current = null;
      since.current = 0;
    };
  }, [session]);

  useEffect(() => {
    if (state === "ended") {
      const { current } = activity;
      activity.current = null;

      if (current) {
        void current
          .end(after(new Date(Date.now() + LINGER)), {
            orb,
            since: since.current,
            state,
            ...activityOutcome(session.getSnapshot(), since.current),
          })
          .catch(() => null);
      }

      since.current = 0;

      return;
    }

    if (state !== "connecting" && state !== "ending" && !since.current) {
      since.current = Date.now();
    }

    const props: CallActivityProps = { orb, since: since.current, state };

    if (activity.current) {
      void activity.current.update(props).catch(() => null);

      return;
    }

    if (state === "ending") {
      return;
    }

    try {
      activity.current = CallActivity.start(props, "chexapp:///?open=call");
    } catch (error) {
      console.warn("[chex] The call could not show a Live Activity.", error);
    }
  }, [session, state, orb]);
};
