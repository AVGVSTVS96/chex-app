import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Context, ReactNode } from "react";
import { Alert, AppState } from "react-native";

import { callIdOf, callOf, isHere, withSent } from "@/call/call";
import type { Call } from "@/call/call";
import { chex } from "@/chex";
import { RefusedError } from "@/chex/client";
import { useCallActivity } from "@/hooks/use-call-activity";
import { useCallElsewhere } from "@/hooks/use-call-elsewhere";
import { useCallPreferences } from "@/hooks/use-call-preferences";
import type { CallPreferences } from "@/hooks/use-call-preferences";
import { usePastCall } from "@/hooks/use-calls";
import { usePersonaPreference } from "@/hooks/use-persona-preference";
import { activityOrb } from "@/live/activity-orb";
import type { CallId } from "@/live/calls";
import { newKey } from "@/live/chat";
import { demoAPI, demoTransport } from "@/live/demo-call";
import type { Picked } from "@/live/media";
import { LiveSession } from "@/live/session";
import { batchOf, deliver, retrying, settle } from "@/live/shares";
import type { Sent } from "@/live/shares";
import { createTransport } from "@/live/transport";
import type { Levels } from "@/live/types";
import type { LiveVoice } from "@/live/voices";

import { CallInterruptions } from "../../modules/call-interruptions";

const Session = createContext<{
  session: LiveSession;
  demo: boolean;
  preferences: CallPreferences;
  persona: ReturnType<typeof usePersonaPreference>;
} | null>(null);

const Sending = createContext<{
  sent: Sent[];
  send: (call: CallId, at: number, picked: Picked[]) => void;
  retry: (entry: string) => void;
} | null>(null);

export const CallProvider = ({ demo, children }: { demo: boolean; children: ReactNode }) => {
  const [value] = useState(() => ({
    session: demo
      ? new LiveSession(demoTransport, demoAPI)
      : new LiveSession(createTransport, chex.session),
    demo,
  }));

  const { session } = value;
  const preferences = useCallPreferences();
  const persona = usePersonaPreference();

  const current = useMemo(
    () => ({ ...value, preferences, persona }),
    [value, preferences, persona],
  );

  useCallActivity(
    session,
    activityOrb(persona.variant, preferences.personaColor, preferences.opalPalette),
  );

  useEffect(() => {
    const onAppStateChange = (state: typeof AppState.currentState) => {
      session.setAppActive(state === "active");

      if (state === "background" && process.env.EXPO_OS !== "ios") {
        void session.stop();
      }
    };

    onAppStateChange(AppState.currentState);
    const listener = AppState.addEventListener("change", onAppStateChange);

    const interruptions = CallInterruptions?.addListener("onInterruption", ({ began }) => {
      session.interrupt(began);
    });

    return () => {
      listener.remove();
      interruptions?.remove();
      void session.stop();
    };
  }, [session]);
  const [sent, setSent] = useState<Sent[]>([]);

  const go = async (call: CallId, batch: Sent[]) => {
    const outcome = await deliver(call, batch, {
      upload: chex.media.upload,
      media: chex.calls.media,
    });

    if (outcome.error instanceof RefusedError && outcome.error.status === 409) {
      endedBeforeSent();
    }

    setSent((now) => settle(now, batch, outcome));
  };

  const send = (call: CallId, at: number, picked: Picked[]) => {
    const batch = batchOf(call, at, picked, newKey());
    setSent((now) => [...now.filter((one) => one.call === call), ...batch]);
    void go(call, batch);
  };

  const retry = (entry: string) => {
    const again = retrying(sent, entry);
    const [first] = again;

    if (!first) {
      return;
    }

    setSent((now) => now.map((one) => again.find((redo) => redo.entry.id === one.entry.id) ?? one));
    void go(first.call, again);
  };

  const sending = { sent, send, retry };

  return (
    <Session value={current}>
      {/* oxlint-disable-next-line react/jsx-no-constructed-context-values -- React Compiler memoizes CallProvider, so sending keeps its identity until sent, send or retry change */}
      <Sending value={sending}>{children}</Sending>
    </Session>
  );
};

export const useCall = (held: CallId | null) => {
  const { session, demo, preferences, persona } = useProvided(Session);

  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  const here = isHere(snapshot.status);

  const elsewhere = useCallElsewhere(
    held && !here && held !== snapshot.callId ? held : undefined,
    here,
  );

  const { call: own } = usePastCall(here ? (snapshot.callId ?? undefined) : undefined);
  const { sent } = useProvided(Sending);

  const call = withSent(
    callOf(snapshot, { record: elsewhere.call, leaving: elsewhere.leaving }, own),
    sent,
  );

  useEffect(() => {
    if (demo) {
      void session.start();
    }
  }, [session, demo]);

  return {
    call,
    preferences,
    persona,
    start: async (voice: LiveVoice) => {
      await session.start(voice);
    },
    end: async () => {
      await (call.kind === "elsewhere" ? elsewhere.hangUp() : session.stop());
    },
    toggleMute: session.toggleMute,
  };
};

const useProvided = <Value,>(context: Context<Value | null>) => {
  const value = use(context);

  if (value === null) {
    throw new Error("The call hooks work only inside CallProvider.");
  }

  return value;
};

const endedBeforeSent = () => {
  Alert.alert("The call has ended", "What you picked wasn’t sent.");
};

export const useVoiceAppearance = () => {
  const { persona, preferences } = useProvided(Session);

  return {
    variant: persona.variant,
    color: preferences.personaColor,
    palette: preferences.opalPalette,
  };
};

export const useMicHeld = () => {
  const { session } = useProvided(Session);

  const { status } = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  return isHere(status);
};

export const useHangUp = () => {
  const { session } = useProvided(Session);

  return async () => {
    await session.stop();
  };
};

export const useShare = (call: Call) => {
  const { send } = useProvided(Sending);
  const now = useRef(call);
  useEffect(() => {
    now.current = call;
  });

  return (picked: Picked[]) => {
    const live = now.current;
    const id = callIdOf(live);

    if (live.kind === "none" || !id) {
      endedBeforeSent();

      return;
    }

    const at =
      live.kind === "here" ? live.seconds * 1000 : Date.now() - Date.parse(live.record.started);

    send(id, at, picked);
  };
};

export const useRetry = () => useProvided(Sending).retry;

export const useLevels = (hear: (levels: Levels) => void) => {
  const { session } = useProvided(Session);
  const take = useEffectEvent(hear);
  useLayoutEffect(() => {
    const now = () => {
      take(session.getLevels());
    };

    now();

    return session.subscribeLevels(now);
  }, [session]);
};
