import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { Easing, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { callIdOf, voiceLocked, wordsOf } from "@/call/call";
import type { Call } from "@/call/call";
import { useCall } from "@/call/use-call";
import { arrange } from "@/calls/arrange";
import { CallHistory } from "@/calls/history";
import { start as startScene, step } from "@/calls/scene";
import type { Action, Opening, Scene } from "@/calls/scene";
import { CallStage } from "@/calls/stage";
import { TranscriptPage } from "@/calls/transcript-page";
import type { Words } from "@/calls/transcript-page";
import { shownOf, timeOf } from "@/calls/words";
import type { Shown } from "@/calls/words";
import type { PersonaVariant } from "@/components/persona/variants";
import type { Back } from "@/components/tasks/bar";
import type { TasksAt } from "@/components/tasks/pages";
import { ToolbarBackProvider, useToolbarBacks } from "@/components/toolbar-back";
import { VoiceSettings } from "@/components/voice-settings";
import { useAgentLine } from "@/hooks/use-agent-line";
import { useCallActivity } from "@/hooks/use-call-activity";
import { useCallFeedback } from "@/hooks/use-call-feedback";
import { REACTIONS, useCallPreferences } from "@/hooks/use-call-preferences";
import { useCalls, usePastCall } from "@/hooks/use-calls";
import { useEndedCall } from "@/hooks/use-ended-call";
import { useEscape } from "@/hooks/use-escape";
import { useNow } from "@/hooks/use-now";
import { usePersonaPreference } from "@/hooks/use-persona-preference";
import { useTalk } from "@/hooks/use-talk";
import { useTrouble } from "@/hooks/use-trouble";
import { useVoicePreference } from "@/hooks/use-voice-preference";
import { activityOrb } from "@/live/activity-orb";
import type { CallCard } from "@/live/agents";
import type { CallId, CallRecord, CallSummary } from "@/live/calls";
import type { LiveVoice } from "@/live/voices";
import { motion } from "@/motion";
import { useColumnBack, useDockFoot } from "@/screens/shell";
import type { Room } from "@/screens/window";
import { theme } from "@/theme";
import { AnimatedView } from "@/ui/animated-view";
import { HostedGlassButton } from "@/ui/glass-button";
import { calls as look, metrics, space } from "@/ui/tokens";

const [x1, y1, x2, y2] = motion.pageIn.curve;
const pageIn = { duration: motion.pageIn.duration, easing: Easing.bezier(x1, y1, x2, y2) };

// WHY: Calls is the app's home in its own tab: the call, its words where there's a page for them, and the only way into history and settings.
export const CallsScreen = ({
  room,
  opening,
  link,
  onTasks,
}: {
  room: Room;
  opening: Opening;
  link: { open?: Opening } | undefined;
  onTasks: (at: TasksAt) => void;
}) => {
  const voices = useVoicePreference();
  const persona = usePersonaPreference();
  const preferences = useCallPreferences();
  const history = useCalls();

  const { call, agent, cards, start, end, toggleMute, trouble, tried } = useLiveCall({
    preferences,
    voice: voices.voice,
    persona: persona.variant,
    onEnded: history.add,
  });

  const on = call.kind !== "none";
  const { scene, send } = useScene(opening, link, on);
  const now = useNow(call.kind === "elsewhere");
  const dock = useDockFoot();

  const { backs, publish } = useToolbarBacks();
  const leaves = { to: on ? "your call" : "Calls" };

  const column = useColumnBack(
    backOf(scene, !!room.fold, backs.settings, {
      ...leaves,
      onPress: () => {
        send({ to: "view", call: null });
      },
    }),
  );

  const arrangement = arrange(room, column);
  const both = arrangement.words !== undefined;
  const { live, past, shown, words } = useWords(scene.viewing, { both, call, history, cards });
  const covered = !both && !!words;

  const { tick, startCall, endCall, mute } = useActs(call, preferences, {
    start: () => {
      if (voices.loaded) {
        send({ to: "view", call: null });
        void start(voices.voice);
      }
    },
    end: () => {
      void (call.kind === "here" ? end() : tried("Not ended", end()));
    },
    toggleMute,
  });

  const leave = () => {
    tick();
    send({ to: "view", call: null });
  };

  const setHistory = (open: boolean) => {
    tick();
    send({ to: "history", open });
  };

  const closeHistory = () => {
    setHistory(false);
  };

  const remove = (id: CallId) => {
    if (id === scene.viewing) {
      send({ to: "view", call: null });
    }

    history.remove(id);
  };

  useEscape(escapeOf(scene, backs.settings, { closeHistory, leave: covered ? leave : undefined }));

  const edge = usePanGesture({
    activeOffsetX: 12,
    failOffsetY: [-20, 20],
    onActivate: () => {
      "worklet";
      scheduleOnRN(setHistory, true);
    },
  });

  const { insets } = room;

  const orb = {
    variant: persona.variant,
    color: preferences.personaColor,
    palette: preferences.opalPalette,
    reaction: REACTIONS.find(({ id }) => id === preferences.reaction)?.amount ?? 0,
  };

  return (
    <ToolbarBackProvider value={publish}>
      <View style={styles.screen}>
        <CallStage
          arrangement={arrangement}
          call={call}
          now={now}
          words={wordsOf(call)}
          look={orb}
          ready={voices.loaded}
          agent={agent}
          trouble={trouble}
          historyOpen={scene.history}
          covered={covered || scene.settings}
          onHistory={() => {
            setHistory(!scene.history);
          }}
          onSettings={() => {
            send({ to: "settings", open: true });
          }}
          onTranscript={() => {
            tick();
            send({ to: "view", call: "live" });
          }}
          onStart={startCall}
          onMute={mute}
          onEnd={endCall}
          onAgent={() => {
            onTasks(agent?.agent === undefined ? {} : { agent: agent.agent });
          }}
          onEnded={(id) => {
            const ended = past?.find((one) => one.id === id);

            if (ended) {
              send({ to: "view", call: ended.id });
            }
          }}
        />
        {words && (
          <TranscriptPage
            key={shown?.id ?? words.kind}
            area={arrangement.words ?? arrangement.call}
            top={arrangement.shape === "halves" ? 0 : insets.top}
            foot={insets.bottom}
            words={words}
            call={call}
            now={now}
            {...(covered && {
              back: column ? undefined : { ...leaves, onPress: leave },
              bar: { foot: dock, look: orb, onBack: leave, onMute: mute, onEnd: endCall },
              again: startCall,
            })}
            onOpenTask={(task) => {
              onTasks({ task });
            }}
            onOpenAgent={(taskAgent) => {
              onTasks({ agent: taskAgent });
            }}
          />
        )}
        {!covered && !scene.settings && (
          <GestureDetector gesture={edge}>
            <View testID="calls-edge" style={styles.edge} />
          </GestureDetector>
        )}
        <Settings
          room={room}
          column={column}
          top={arrangement.top}
          open={scene.settings}
          back={backs.settings}
          call={call}
          voices={voices}
          persona={persona}
          preferences={preferences}
          onClose={() => {
            send({ to: "settings", open: false });
          }}
        />
      </View>
      <CallHistory
        open={scene.history}
        wide={both}
        top={column ? 0 : insets.top}
        calls={history.calls}
        live={on ? { id: live?.id, time: timeOf(call, now).time, tasks: live?.tasks } : undefined}
        shown={pickedOf(shown, on)}
        offline={history.offline}
        onPick={(picked) => {
          send({ to: "pick", call: picked === "live" ? null : picked });
        }}
        onDelete={remove}
        onClose={closeHistory}
      />
    </ToolbarBackProvider>
  );
};

const useScene = (opening: Opening, link: { open?: Opening } | undefined, on: boolean) => {
  const [scene, setScene] = useState(() => startScene(opening));
  const [wasOn, setWasOn] = useState(on);

  const send = (action: Action) => {
    setScene((was) => step(was, action));
  };

  useEffect(() => {
    if (link) {
      setScene((was) => step(was, { to: "open", open: link.open }));
    }
  }, [link]);

  if (wasOn !== on) {
    setWasOn(on);
    send({ to: "view", call: null });
  }

  return { scene, send };
};

const useLiveCall = ({
  preferences,
  voice,
  persona,
  onEnded,
}: {
  preferences: ReturnType<typeof useCallPreferences>;
  voice: LiveVoice;
  persona: PersonaVariant;
  onEnded: (call: CallSummary) => void;
}) => {
  const { call: held, line: agent, cards } = useAgentLine(preferences.haptics);
  const { call, start, end, toggleMute } = useCall(held);
  const { tried, troubleNow: trouble } = useTrouble(callIdOf(call));
  useCallFeedback(call.kind === "here" && call.phase === "live", preferences);
  useEndedCall(call, voice, onEnded);
  useCallActivity(call, activityOrb(persona, preferences.personaColor, preferences.opalPalette), {
    toggleMute,
    end,
  });

  return { call, agent, cards, start, end, toggleMute, trouble, tried };
};

// WHY: what the words' page shows: the live call's words, a call picked from history, or beside the stage before a call, the newest one.
const useWords = (
  viewing: Scene["viewing"],
  {
    both,
    call,
    history,
    cards,
  }: { both: boolean; call: Call; history: ReturnType<typeof useCalls>; cards: CallCard[] },
) => {
  const on = call.kind !== "none";
  const id = callIdOf(call) ?? (on ? history.live : undefined);
  const summary = history.calls?.find((one) => one.id === id);
  const past = history.calls?.filter((one) => one.id !== id);
  const shown = shownOf(viewing, { both, on, live: id, newest: past?.[0]?.id });
  const picked = shown?.kind === "past" ? past?.find((one) => one.id === shown.id) : undefined;
  const record = usePastCall(picked?.id);

  return {
    live: on ? { id, tasks: summary?.tasks } : undefined,
    past,
    shown,
    words: wordsFor(shown, { call, liveSummary: summary, cards, pastSummary: picked, record }),
  };
};

const useActs = (
  call: Call,
  { haptics }: { haptics: boolean },
  { start, end, toggleMute }: { start: () => void; end: () => void; toggleMute: () => void },
) => {
  const haptic = (feedback: () => Promise<void>) => {
    if (process.env.EXPO_OS === "ios" && haptics) {
      void feedback();
    }
  };

  const tick = () => {
    haptic(Haptics.selectionAsync);
  };

  const thud = () => {
    haptic(async () => {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    });
  };

  return {
    tick,
    startCall: () => {
      thud();
      start();
    },
    endCall: () => {
      if (call.kind !== "none" && call.phase !== "ending") {
        thud();
        end();
      }
    },
    mute: () => {
      tick();
      toggleMute();
    },
  };
};

// WHY: Back leaves what covers the call: settings, or a transcript on a page it shares with nothing.
const backOf = (scene: Scene, both: boolean, settings: Back | undefined, leave: Back) => {
  if (scene.settings) {
    return settings;
  }

  return scene.viewing === null || both ? undefined : leave;
};

const escapeOf = (
  scene: Scene,
  settings: Back | undefined,
  { closeHistory, leave }: { closeHistory: () => void; leave: (() => void) | undefined },
) => {
  if (scene.settings) {
    return settings?.onPress;
  }

  return scene.history ? closeHistory : leave;
};

const pickedOf = (shown: Shown | undefined, on: boolean) => {
  if (shown?.kind === "past") {
    return shown.id;
  }

  return on ? "live" : undefined;
};

const wordsFor = (
  shown: Shown | undefined,
  {
    call,
    liveSummary,
    cards,
    pastSummary,
    record,
  }: {
    call: Call;
    liveSummary: CallSummary | undefined;
    cards: CallCard[];
    pastSummary: CallSummary | undefined;
    record: { call: CallRecord | undefined; failed: boolean };
  },
): Words | undefined => {
  if (shown?.kind === "live") {
    return {
      kind: "live",
      started: call.kind === "elsewhere" ? call.record.started : liveSummary?.started,
      tasks: liveSummary?.tasks,
      entries: wordsOf(call),
      cards,
    };
  }

  return (
    pastSummary && {
      kind: "past",
      summary: pastSummary,
      record: record.call,
      failed: record.failed,
    }
  );
};

// WHY: settings is a page over Calls, not a sheet: it fades in beside the column, so the tab bar stays in reach.
const Settings = ({
  room: { size, insets, fold },
  column,
  top,
  open,
  back,
  call,
  voices,
  persona,
  preferences,
  onClose,
}: {
  room: Room;
  column: boolean;
  top: number;
  open: boolean;
  back: Back | undefined;
  call: Call;
  voices: ReturnType<typeof useVoicePreference>;
  persona: ReturnType<typeof usePersonaPreference>;
  preferences: ReturnType<typeof useCallPreferences>;
  onClose: () => void;
}) => {
  const still = useReducedMotion();

  const talk = useTalk({
    open,
    voice: voices.voice,
    setVoice: voices.setVoice,
    voiceLoaded: voices.loaded,
  });

  const settled = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    settled.set(withTiming(open ? 1 : 0, still ? motion.reduced : pageIn));
  }, [open, still, settled]);

  const fade = () => {
    "worklet";

    return { opacity: settled.get() };
  };

  const starts = column ? insets.top + look.settings.top : top + metrics.tool + space[2];

  return (
    <>
      <AnimatedView pointerEvents="none" style={styles.settings} animate={fade} />
      <VoiceSettings
        sheet="phone"
        height={size.height}
        place={{
          page: {
            area: {
              x: 0,
              y: starts,
              width: size.width,
              height: size.height - starts - insets.bottom,
            },
            margin: { top: starts, right: 0, bottom: insets.bottom, left: 0 },
            foot: insets.bottom,
          },
          fold,
          shown: true,
          pane: settled,
        }}
        isPresented={open}
        onDismiss={onClose}
        voice={voices.voice}
        onVoiceChange={talk.setVoice}
        talk={talk}
        voiceEnabled={voices.loaded && !voiceLocked(call)}
        voiceLocked={voiceLocked(call)}
        persona={persona.variant}
        onPersonaChange={persona.setVariant}
        personaEnabled={persona.loaded}
        preferences={preferences}
      />
      {open && !column && back && (
        <View style={[styles.back, { top }]}>
          <HostedGlassButton
            icon="back"
            label={`Back to ${back.to}`}
            testID="back"
            onPress={back.onPress}
          />
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg, overflow: "hidden" },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: look.history.edge },
  settings: { ...StyleSheet.absoluteFill, backgroundColor: theme.sheet },
  back: { position: "absolute", left: metrics.head.side },
});
