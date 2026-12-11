import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useReducedMotion, withTiming } from "react-native-reanimated";

import { errorOf, footerOf } from "@/call/call";
import type { Call } from "@/call/call";
import { stageOf } from "@/calls/arrange";
import type { Arrangement } from "@/calls/arrange";
import { CallButton, CallControls, CallTime } from "@/calls/controls";
import { StageOrb } from "@/calls/orb";
import type { OrbLook } from "@/calls/orb";
import { captionOf, timeOf } from "@/calls/words";
import type { Caption } from "@/calls/words";
import { AgentLine } from "@/components/agent-line";
import type { AgentLine as Line } from "@/live/agents";
import type { TranscriptEntry } from "@/live/types";
import { motion } from "@/motion";
import { theme } from "@/theme";
import { HostedGlassButton } from "@/ui/glass-button";
import { calls, metrics, textOf } from "@/ui/tokens";

const { word } = motion.call;

const arrive = () => {
  "worklet";

  return {
    initialValues: { opacity: 0, transform: [{ translateY: word.rise }] },
    animations: {
      opacity: withTiming(1, { duration: word.duration }),
      transform: [{ translateY: withTiming(0, { duration: word.duration }) }],
    },
  };
};

interface Props {
  arrangement: Arrangement;
  call: Call;
  now: Date;
  words: TranscriptEntry[];
  look: OrbLook;
  ready: boolean;
  agent: Line | null;
  trouble: string | undefined;
  historyOpen: boolean;
  covered: boolean;
  onHistory: () => void;
  onSettings: () => void;
  onTranscript: () => void;
  onStart: () => void;
  onMute: () => void;
  onEnd: () => void;
  onAgent: () => void;
  onEnded: (call: string) => void;
}

// WHY: Calls is chex and the one thing to do with it: History and Settings in the top corners, the orb in what's left, and at the foot Call chex, or on a call its controls.
export const CallStage = ({
  arrangement,
  call,
  now,
  words,
  look,
  ready,
  agent,
  trouble,
  historyOpen,
  covered,
  onHistory,
  onSettings,
  onTranscript,
  onStart,
  onMute,
  onEnd,
  onAgent,
  onEnded,
}: Props) => {
  const on = call.kind !== "none";
  const { call: area, top, shape } = arrangement;
  const { orb, controls, caption } = stageOf(arrangement, on);
  const footing = footerOf(call, false);
  const error = trouble ?? errorOf(call) ?? "";
  const ended = footing?.kind === "ended" ? footing : undefined;
  const width = Math.min(calls.caption.width, area.width - 2 * metrics.gutter);

  return (
    <View
      pointerEvents={covered ? "none" : "box-none"}
      accessibilityElementsHidden={covered}
      importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
      style={[styles.stage, { left: area.x, top: area.y, width: area.width, height: area.height }]}
    >
      <StageOrb call={call} look={look} at={orb} />
      {caption && (
        <Words
          caption={captionOf(words)}
          under={caption.under}
          style={{
            left: caption.x,
            top: caption.top,
            width: caption.width,
            height: caption.bottom - caption.top - calls.notes.above,
          }}
        />
      )}
      <View
        pointerEvents="box-none"
        style={[
          styles.notes,
          {
            left: (area.width - width) / 2,
            width,
            bottom: area.height - controls + calls.notes.above,
          },
        ]}
      >
        {agent && (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens what chex is working on"
            hitSlop={calls.notes.gap}
            onPress={onAgent}
            style={styles.agent}
          >
            <AgentLine line={agent} />
          </Pressable>
        )}
        {footing && (
          <Text
            accessibilityRole={footing.kind === "elsewhere" ? undefined : "alert"}
            numberOfLines={2}
            suppressHighlighting
            onPress={
              ended?.id === undefined
                ? undefined
                : () => {
                    onEnded(ended.id ?? "");
                  }
            }
            style={[styles.note, ended?.bad === true && styles.bad]}
          >
            {footing.text}
          </Text>
        )}
        {error !== "" && (
          <Text accessibilityRole="alert" numberOfLines={3} style={[styles.note, styles.bad]}>
            {error}
          </Text>
        )}
      </View>
      <View pointerEvents="box-none" style={[styles.row, { top }]}>
        <HostedGlassButton
          icon="calls"
          label="Call history"
          testID="calls-button"
          selected={historyOpen}
          onPress={onHistory}
        />
        <View pointerEvents="none" style={styles.middle}>
          {on && <CallTime {...timeOf(call, now)} />}
        </View>
        <HostedGlassButton
          icon="settings"
          label="Settings"
          testID="voice-settings-button"
          onPress={onSettings}
        />
      </View>
      <View pointerEvents="box-none" style={[styles.foot, { top: controls }]}>
        {on ? (
          <CallControls
            call={call}
            transcript={shape === "one" || shape === "side" ? onTranscript : undefined}
            onMute={onMute}
            onEnd={onEnd}
          />
        ) : (
          <CallButton call={call} ready={ready} onPress={onStart} />
        )}
      </View>
    </View>
  );
};

const Words = ({
  caption: { turn, you, chex },
  under,
  style,
}: {
  caption: Caption;
  under: boolean;
  style: { left: number; top: number; width: number; height: number };
}) => {
  const still = useReducedMotion();

  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={[
        you === undefined ? "" : `You: ${you}`,
        chex === undefined ? "" : `chex: ${chex}`,
      ]
        .filter(Boolean)
        .join(". ")}
      style={[styles.caption, under ? styles.under : styles.beside, style]}
    >
      {you !== undefined && (
        <Text numberOfLines={2} style={[styles.you, under && styles.centered]}>
          {you}
        </Text>
      )}
      {chex !== undefined && (
        <View style={styles.clip}>
          <View key={turn} style={[styles.chex, under && styles.chexCentered]}>
            {chex.split(/\s+/u).map((said, at) => (
              <Animated.Text key={at} {...(!still && { entering: arrive })} style={styles.said}>
                {`${said} `}
              </Animated.Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  stage: { position: "absolute", overflow: "hidden" },
  row: {
    position: "absolute",
    left: metrics.head.side,
    right: metrics.head.side,
    height: metrics.tool,
    flexDirection: "row",
    alignItems: "center",
  },
  middle: { flex: 1, alignItems: "center" },
  foot: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  notes: { position: "absolute", alignItems: "center", gap: calls.notes.gap },
  agent: { alignSelf: "stretch" },
  note: { ...textOf("detail"), color: theme.secondary, textAlign: "center" },
  bad: { color: theme.danger },
  caption: { position: "absolute", gap: calls.caption.gap },
  under: { alignItems: "center" },
  beside: { alignItems: "flex-start", justifyContent: "center" },
  centered: { textAlign: "center" },
  you: { ...textOf("detail"), color: theme.tertiary },
  clip: { flexShrink: 1, overflow: "hidden", justifyContent: "flex-end" },
  chex: { flexDirection: "row", flexWrap: "wrap" },
  chexCentered: { justifyContent: "center" },
  said: { ...textOf("saying"), color: theme.text },
});
