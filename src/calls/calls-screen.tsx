import * as Haptics from "expo-haptics";
import { useIsFocused } from "expo-router";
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
import { sceneOf } from "@/calls/scene";
import type { Opening, Panel, Viewing } from "@/calls/scene";
import { CallStage } from "@/calls/stage";
import { TranscriptPage } from "@/calls/transcript-page";
import type { Words } from "@/calls/transcript-page";
import { timeOf } from "@/calls/words";
import type { PersonaVariant } from "@/components/persona/variants";
import type { Back } from "@/components/tasks/bar";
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
import type { CallId, CallSummary } from "@/live/calls";
import type { TaskId } from "@/live/tasks";
import type { LiveVoice } from "@/live/voices";
import { motion } from "@/motion";
import { useColumn, useColumnBack, useDockFoot } from "@/screens/shell";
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
  onTasks: (at: { task?: TaskId; agent?: string }) => void;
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
    held: history.live ?? null,
  });

  const on = call.kind !== "none";
  const focused = useIsFocused();
  const now = useNow(call.kind === "elsewhere");
  const dock = useDockFoot();
  const column = useColumn();
  const arrangement = arrange(room, column);
  const both = arrangement.words !== undefined;

  const scene = useScene({ opening, link, call, cards, history, both, now });
  const { panel, setPanel, setViewing, words, covered } = scene;
  const settings = scene.page !== undefined;

  const { tick, startCall, endCall, mute } = useActs(call, preferences, {
    start: () => {
      if (voices.loaded) {
        setViewing(null);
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
    setViewing(null);
  };

  const openHistory = () => {
    tick();
    setPanel("calls");
  };

  const closeHistory = () => {
    tick();
    setPanel((current) => (current === "calls" ? undefined : current));
  };

  const back = backOf(scene.back, on, leave, setPanel, tick);
  useColumnBack(back);
  const escape = panel === "calls" ? closeHistory : back?.onPress;
  useEscape(focused ? escape : undefined);

  const edge = usePanGesture({
    activeOffsetX: 12,
    failOffsetY: [-20, 20],
    onActivate: () => {
      "worklet";
      scheduleOnRN(openHistory);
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
    <>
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
          historyOpen={panel === "calls"}
          covered={covered || settings}
          onHistory={openHistory}
          onSettings={() => {
            setPanel("settings");
          }}
          onTranscript={() => {
            tick();
            setViewing("live");
          }}
          onStart={startCall}
          onMute={mute}
          onEnd={endCall}
          onAgent={() => {
            onTasks(agent?.agent === undefined ? {} : { agent: agent.agent });
          }}
          onEnded={(id) => {
            const ended = scene.past?.find((one) => one.id === id);

            if (ended) {
              setViewing(ended.id);
            }
          }}
        />
        {words && (
          <TranscriptPage
            key={scene.transcriptId ?? "live"}
            hidden={settings}
            area={arrangement.words ?? arrangement.call}
            top={arrangement.shape === "halves" ? 0 : insets.top}
            foot={insets.bottom}
            words={words}
            call={call}
            now={now}
            {...(covered && {
              back: column || settings ? undefined : back,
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
        {!covered && !settings && (
          <GestureDetector gesture={edge}>
            <View testID="calls-edge" style={styles.edge} />
          </GestureDetector>
        )}
        <Settings
          room={room}
          column={column}
          top={arrangement.top}
          page={scene.page}
          back={back}
          call={call}
          voices={voices}
          persona={persona}
          preferences={preferences}
          onVoice={() => {
            tick();
            setPanel("voice");
          }}
        />
      </View>
      <CallHistory
        open={panel === "calls"}
        wide={both}
        top={column ? 0 : insets.top}
        calls={history.calls}
        live={scene.live}
        shown={scene.highlighted}
        offline={history.offline}
        onPick={(picked) => {
          setViewing(picked === "live" ? null : picked);
          setPanel(undefined);
        }}
        onDelete={history.remove}
        onClose={closeHistory}
      />
    </>
  );
};

const useScene = ({
  opening,
  link,
  call,
  cards,
  history,
  both,
  now,
}: {
  opening: Opening;
  link: { open?: Opening } | undefined;
  call: Call;
  cards: CallCard[];
  history: ReturnType<typeof useCalls>;
  both: boolean;
  now: Date;
}) => {
  const on = call.kind !== "none";
  const [panel, setPanel] = useState<Panel>(opening);
  const [viewing, setViewing] = useState<Viewing>(null);
  const [wasOn, setWasOn] = useState(on);

  useEffect(() => {
    if (link) {
      setPanel(link.open);
    }
  }, [link]);

  const id = callIdOf(call) ?? (on ? history.live : undefined);
  const live = history.calls?.find((one) => one.id === id);
  const past = history.calls?.filter((one) => one.id !== id);
  const scene = sceneOf(panel, viewing, { both, on, live: id, past });

  if (on !== wasOn) {
    setWasOn(on);
    setViewing(null);
  } else if (scene.viewing !== viewing) {
    setViewing(scene.viewing);
  }

  const { shown } = scene;
  const words = useWords(shown, call, live, cards);
  const page = panel === "calls" ? undefined : panel;

  return {
    panel,
    setPanel,
    setViewing,
    page,
    words,
    past,
    covered: scene.covered,
    live: on ? { id, time: timeOf(call, now).time, tasks: live?.tasks } : undefined,
    transcriptId: shown === "live" ? id : shown?.id,
    highlighted: scene.highlighted,
    back: scene.back,
  };
};

const useLiveCall = ({
  held,
  preferences,
  voice,
  persona,
  onEnded,
}: {
  preferences: ReturnType<typeof useCallPreferences>;
  voice: LiveVoice;
  persona: PersonaVariant;
  held: CallId | null;
  onEnded: (call: CallSummary) => void;
}) => {
  const activity = useAgentLine(preferences.haptics);
  const { call, start, end, toggleMute } = useCall(held);
  const { tried, troubleNow: trouble } = useTrouble(callIdOf(call));
  useCallFeedback(call.kind === "here" && call.phase === "live", preferences);
  useEndedCall(call, voice, onEnded);
  useCallActivity(call, activityOrb(persona, preferences.personaColor, preferences.opalPalette), {
    toggleMute,
    end,
  });

  const active = activity.call !== null && activity.call === callIdOf(call);

  return {
    call,
    agent: active ? activity.line : null,
    cards: active ? activity.cards : [],
    start,
    end,
    toggleMute,
    trouble,
    tried,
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

const backOf = (
  from: ReturnType<typeof sceneOf>["back"],
  on: boolean,
  leave: () => void,
  setPanel: (panel: Panel) => void,
  tick: () => void,
): Back | undefined => {
  switch (from) {
    case "voice": {
      return {
        to: "Settings",
        onPress: () => {
          tick();
          setPanel("settings");
        },
      };
    }

    case "settings": {
      return {
        to: "Call",
        onPress: () => {
          setPanel(undefined);
        },
      };
    }

    case "transcript": {
      return { to: on ? "your call" : "Calls", onPress: leave };
    }

    case "calls":
    case undefined: {
      return undefined;
    }
  }
};

const useWords = (
  shown: CallSummary | "live" | undefined,
  call: Call,
  live: CallSummary | undefined,
  cards: CallCard[],
): Words | undefined => {
  const { call: record, failed } = usePastCall(shown === "live" ? undefined : shown?.id);

  if (shown === "live") {
    return {
      kind: "live",
      started: call.kind === "elsewhere" ? call.record.started : live?.started,
      tasks: live?.tasks,
      entries: wordsOf(call),
      cards,
    };
  }

  return shown && { kind: "past", summary: shown, record, failed };
};

// WHY: settings is a page over Calls, not a sheet: it fades in beside the column, so the tab bar stays in reach.
const Settings = ({
  room,
  column,
  top,
  page,
  back,
  call,
  voices,
  persona,
  preferences,
  onVoice,
}: {
  room: Room;
  column: boolean;
  top: number;
  page: "settings" | "voice" | undefined;
  back: Back | undefined;
  call: Call;
  voices: ReturnType<typeof useVoicePreference>;
  persona: ReturnType<typeof usePersonaPreference>;
  preferences: ReturnType<typeof useCallPreferences>;
  onVoice: () => void;
}) => {
  const open = page !== undefined;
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

  const starts = column ? room.insets.top + look.settings.top : top + metrics.tool + space[2];

  return (
    <>
      <AnimatedView pointerEvents="none" style={styles.settings} animate={fade} />
      <VoiceSettings
        page={page}
        room={room}
        top={starts}
        pane={settled}
        onVoice={onVoice}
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
