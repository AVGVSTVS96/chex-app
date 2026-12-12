import { Spacer } from "@expo/ui/swift-ui";
import { frame } from "@expo/ui/swift-ui/modifiers";
import { DynamicColorIOS, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { buttonsOf } from "@/call/call";
import type { Call } from "@/call/call";
import { EndButton } from "@/calls/controls";
import { CallOrb } from "@/calls/orb";
import type { OrbLook } from "@/calls/orb";
import { Waveform } from "@/calls/waveform";
import { liveMeta, pastMeta, timeOf } from "@/calls/words";
import { CallTranscript } from "@/components/call-transcript";
import { Glyph } from "@/components/glyph";
import type { Back } from "@/components/tasks/bar";
import { Transcript } from "@/components/transcript";
import { answerAsk } from "@/hooks/use-asks";
import type { CallCard } from "@/live/agents";
import { callName, timeline } from "@/live/calls";
import type { CallRecord, CallSummary } from "@/live/calls";
import type { TaskId } from "@/live/tasks";
import type { TranscriptEntry } from "@/live/types";
import { motion } from "@/motion";
import type { Rect } from "@/screens/window";
import { circle, hairline, theme } from "@/theme";
import { HostedGlassButton, glass } from "@/ui/glass-button";
import { Host } from "@/ui/host";
import { calls, gaps, gutters, material, metrics, radius, textOf, touch } from "@/ui/tokens";

const GLASS = DynamicColorIOS(material.glass.fill);

export type Words =
  | {
      kind: "live";
      started: string | undefined;
      tasks: number | undefined;
      entries: TranscriptEntry[];
      cards: CallCard[];
    }
  | { kind: "past"; summary: CallSummary; record: CallRecord | undefined; failed: boolean };

interface Bar {
  foot: number;
  look: OrbLook;
  onBack: () => void;
  onMute: () => void;
  onEnd: () => void;
}

interface Props {
  area: Rect;
  hidden: boolean;
  top: number;
  foot: number;
  words: Words;
  call: Call;
  now: Date;
  back?: Back | undefined;
  bar?: Bar | undefined;
  again?: (() => void) | undefined;
  onOpenTask: (task: TaskId) => void;
  onOpenAgent: (agent: string) => void;
}

// WHY: a transcript is one call's words under its name: the live call's as they come, or a past call's. On the cover it takes the call's place, so a live call stays in reach in a bar where a composer would dock.
export const TranscriptPage = ({
  area,
  hidden,
  top,
  foot,
  words,
  call,
  now,
  back,
  bar,
  again,
  onOpenTask,
  onOpenAgent,
}: Props) => {
  const still = useReducedMotion();
  const on = call.kind !== "none";
  const quiet = words.kind === "past" && !!words.record && timeline(words.record).length === 0;
  const offer = quiet && !on ? again : undefined;

  const content = {
    paddingTop: top + calls.header.lines,
    paddingBottom: (bar ? bar.foot + touch.bar : foot) + metrics.gutter,
    paddingHorizontal: gutters.thread,
    gap: gaps.thread,
    justifyContent: "flex-start" as const,
  };

  return (
    <Animated.View
      testID="call-transcript"
      pointerEvents={hidden ? "none" : "auto"}
      accessibilityElementsHidden={hidden}
      {...(!still && { entering: FadeIn.duration(motion.pageIn.duration) })}
      style={[styles.page, { left: area.x, top: area.y, width: area.width, height: area.height }]}
    >
      {words.kind === "live" && (
        <Transcript
          entries={words.entries}
          active
          cards={words.cards}
          content={content}
          onAnswer={async (card, option) => await answerAsk(card.ask, option)}
          onOpenTask={onOpenTask}
        />
      )}
      {words.kind === "past" && !offer && (
        <CallTranscript
          summary={words.summary}
          call={words.record}
          failed={words.failed}
          live={false}
          content={content}
          onOpenAgent={onOpenAgent}
        />
      )}
      {offer && (
        <View pointerEvents="box-none" style={styles.quiet}>
          <Pressable
            accessibilityRole="button"
            testID="call-again"
            onPress={offer}
            style={({ pressed }) => [styles.again, pressed && styles.pressed]}
          >
            <Waveform size={calls.again.glyph} color={theme.text} />
            <Text style={styles.againText}>Call again</Text>
          </Pressable>
        </View>
      )}
      <View
        pointerEvents="box-none"
        style={[
          styles.head,
          { paddingTop: top + calls.header.top, height: top + calls.header.lines },
        ]}
      >
        {back && (
          <View style={{ marginTop: metrics.head.top - calls.header.top }}>
            <HostedGlassButton
              icon="back"
              label={`Back to ${back.to}`}
              testID="back"
              onPress={back.onPress}
            />
          </View>
        )}
        <Header words={words} on={on} now={now} />
      </View>
      {bar && on && <CallBar call={call} now={now} {...bar} />}
    </Animated.View>
  );
};

const Header = ({ words, on, now }: { words: Words; on: boolean; now: Date }) => {
  if (words.kind === "live") {
    return (
      <View accessible style={styles.title}>
        <Text numberOfLines={1} style={styles.name}>
          {on ? "On a call" : "Call"}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          {liveMeta(words.started, words.tasks)}
        </Text>
      </View>
    );
  }

  const { text, ending, bad } = pastMeta(words.summary, now);

  return (
    <View accessible style={styles.title}>
      <Text numberOfLines={1} style={styles.name}>
        {callName(words.summary)}
      </Text>
      <Text numberOfLines={1} style={styles.meta}>
        {words.summary.failed ?? text}
        {ending !== undefined && <Text style={bad && styles.bad}>{` · ${ending}`}</Text>}
      </Text>
    </View>
  );
};

const CallBar = ({
  call,
  now,
  foot,
  look,
  onBack,
  onMute,
  onEnd,
}: Bar & { call: Call; now: Date }) => {
  if (call.kind === "none") {
    return null;
  }

  const { time, phase, muted } = timeOf(call, now);
  const { mute } = buttonsOf(call);
  const silenced = mute !== undefined && mute.muted !== "none";

  return (
    <View testID="call-bar" style={[styles.bar, { bottom: foot }]}>
      <Host style={StyleSheet.absoluteFill}>
        <Spacer
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity }),
            glass("capsule", { disabled: true }),
          ]}
        />
      </Host>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Back to the call, ${phase ?? time}`}
        testID="call-bar-back"
        onPress={onBack}
        style={styles.barCall}
      >
        <View pointerEvents="none">
          <CallOrb call={call} look={look} size={calls.orb.bar} />
        </View>
        <View style={styles.barTime}>
          <View style={[styles.dot, (muted || phase !== undefined) && styles.dotStill]} />
          <Text style={phase === undefined ? styles.time : styles.phase}>{phase ?? time}</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={silenced ? "Unmute microphone" : "Mute microphone"}
        accessibilityState={{ disabled: mute?.enabled !== true, selected: silenced }}
        disabled={mute?.enabled !== true}
        testID="session-mute-button"
        onPress={onMute}
        style={[styles.mute, mute?.muted === "app" && styles.muted]}
      >
        <View pointerEvents="none">
          <Glyph
            name={silenced ? "mic.slash" : "mic"}
            size={metrics.symbol.row}
            color={mute?.muted === "app" ? theme.onProminent : theme.text}
          />
        </View>
      </Pressable>
      <EndButton call={call} small onPress={onEnd} />
    </View>
  );
};

const styles = StyleSheet.create({
  page: { position: "absolute", backgroundColor: theme.bg },
  head: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: calls.header.gap,
    paddingHorizontal: metrics.head.side,
    experimental_backgroundImage: [
      {
        type: "linear-gradient",
        colorStops: [
          { color: theme.bg, positions: ["55%"] },
          { color: "transparent", positions: ["100%"] },
        ],
      },
    ],
  },
  title: { flex: 1, paddingHorizontal: gutters.list - metrics.head.side },
  name: { ...textOf("headline", "semibold"), color: theme.text },
  meta: { ...textOf("caption"), color: theme.secondary },
  bad: { color: theme.danger },
  quiet: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  again: {
    height: metrics.pill.regular,
    borderRadius: radius.option,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    gap: calls.again.gap,
    paddingLeft: calls.again.leading,
    paddingRight: calls.again.trailing,
    backgroundColor: theme.card,
  },
  pressed: { opacity: 0.7 },
  againText: { ...textOf("answer"), color: theme.text },
  bar: {
    position: "absolute",
    left: gutters.dock,
    right: gutters.dock,
    height: touch.bar,
    flexDirection: "row",
    alignItems: "center",
    gap: calls.bar.gap,
    paddingLeft: calls.bar.leading,
    paddingRight: calls.bar.trailing,
  },
  barCall: { flex: 1, flexDirection: "row", alignItems: "center", gap: calls.bar.orb },
  barTime: { flexDirection: "row", alignItems: "center", gap: calls.caption.gap },
  dot: { ...circle(calls.dot), backgroundColor: theme.plus },
  dotStill: { backgroundColor: theme.tertiary },
  time: { ...textOf("detail", "semibold"), color: theme.text, fontVariant: ["tabular-nums"] },
  phase: { ...textOf("detail"), color: theme.secondary },
  mute: {
    ...circle(touch.inner),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GLASS,
    borderWidth: hairline,
    borderColor: theme.hair,
  },
  muted: { backgroundColor: theme.prominent, borderWidth: 0 },
});
