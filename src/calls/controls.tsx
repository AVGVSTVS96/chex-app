import { GlassEffectContainer, HStack, VStack } from "@expo/ui/swift-ui";
import { Animation, animation, offset, opacity } from "@expo/ui/swift-ui/modifiers";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { buttonsOf } from "@/call/call";
import type { Call, CallButton as Primary, Muted } from "@/call/call";
import { useShare } from "@/call/use-call";
import { Waveform } from "@/calls/waveform";
import type { Time } from "@/calls/words";
import { AddMedia } from "@/components/media/add-media";
import { MOST } from "@/live/media";
import { motion } from "@/motion";
import { circle, theme } from "@/theme";
import { GlassButton, GlassFace } from "@/ui/glass-button";
import { Host } from "@/ui/host";
import { calls, film, metrics, radius, textOf, touch } from "@/ui/tokens";

const MUTE: Record<Muted, { icon: "mic" | "mic-off" | "chex-off"; label: string }> = {
  none: { icon: "mic", label: "Mute microphone" },
  app: { icon: "mic-off", label: "Unmute microphone" },
  chex: { icon: "chex-off", label: "chex muted, mute microphone" },
};

const START: Partial<Record<Primary, string>> = {
  start: "Start conversation",
  retry: "Retry conversation",
};

const END: Partial<Record<Primary, string>> = {
  cancel: "Cancel connection",
  end: "End conversation",
  ending: "Ending conversation",
};

const RISE = { from: calls.controls.lift, seconds: motion.message.duration / 1000 };

const { press } = motion;

const usePress = (to: number, duration: number) => {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const go = (pressed: boolean) => {
    scale.set(withTiming(pressed ? to : 1, { duration, easing: Easing.out(Easing.back(2)) }));
  };

  return {
    style,
    onPressIn: () => {
      go(true);
    },
    onPressOut: () => {
      go(false);
    },
  };
};

export const CallButton = ({
  call,
  ready,
  onPress,
}: {
  call: Call;
  ready: boolean;
  onPress: () => void;
}) => {
  const { style, ...pressing } = usePress(press.prominent.call, press.prominent.duration);
  const label = START[buttonsOf(call).call];

  return (
    <Pressable
      {...pressing}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !ready }}
      disabled={!ready}
      testID="session-primary-button"
      onPress={onPress}
    >
      <Animated.View style={[styles.call, !ready && styles.off, style]}>
        <Waveform size={calls.symbol.call} color={theme.onProminent} />
      </Animated.View>
    </Pressable>
  );
};

export const EndButton = ({
  call,
  small = false,
  onPress,
}: {
  call: Call;
  small?: boolean;
  onPress: () => void;
}) => {
  const { style, ...pressing } = usePress(press.row.answer, press.row.duration);
  const state = buttonsOf(call).call;
  const off = state === "ending";

  return (
    <Pressable
      {...pressing}
      accessibilityRole="button"
      accessibilityLabel={END[state]}
      accessibilityState={{ disabled: off }}
      disabled={off}
      testID="session-primary-button"
      onPress={onPress}
    >
      <Animated.View style={[small ? styles.endSmall : styles.end, off && styles.off, style]}>
        <Text style={small ? styles.endSmallText : styles.endText}>End</Text>
      </Animated.View>
    </Pressable>
  );
};

const Rising = ({ at, risen, children }: { at: number; risen: boolean; children: ReactNode }) => (
  <VStack
    modifiers={[
      offset({ y: risen ? 0 : RISE.from }),
      opacity(risen ? 1 : 0),
      animation(
        Animation.easeOut({ duration: RISE.seconds }).delay((at * calls.controls.rise) / 1000),
        risen,
      ),
    ]}
  >
    {children}
  </VStack>
);

// WHY: Transcript, Show a photo or video, Mute, End, rising in 40 ms apart; where the words have a page of their own there's no Transcript button.
export const CallControls = ({
  call,
  transcript,
  onMute,
  onEnd,
}: {
  call: Call;
  transcript: (() => void) | undefined;
  onMute: () => void;
  onEnd: () => void;
}) => {
  const still = useReducedMotion();
  const [risen, setRisen] = useState(still);
  useEffect(() => {
    setRisen(true);
  }, []);
  const share = useShare(call);
  const buttons = buttonsOf(call);
  const mute = buttons.mute ?? { muted: "none" as const, enabled: false };
  const glasses = transcript ? 3 : 2;
  const first = transcript ? 1 : 0;

  return (
    <View style={styles.controls}>
      <Host
        matchContents
        style={{
          width: glasses * metrics.tool + (glasses - 1) * calls.controls.gap,
          height: metrics.tool,
        }}
      >
        <GlassEffectContainer>
          <HStack spacing={calls.controls.gap}>
            {transcript && (
              <Rising at={0} risen={risen}>
                <GlassButton
                  icon="transcript"
                  label="Show transcript"
                  testID="transcript-button"
                  onPress={transcript}
                />
              </Rising>
            )}
            <Rising at={first} risen={risen}>
              <AddMedia
                testID="call-add"
                label="Send a photo or video"
                glass
                most={buttons.add ? MOST : 0}
                sends
                onAdd={share}
              >
                <GlassFace icon="add" />
              </AddMedia>
            </Rising>
            <Rising at={first + 1} risen={risen}>
              <GlassButton
                icon={MUTE[mute.muted].icon}
                label={MUTE[mute.muted].label}
                testID="session-mute-button"
                disabled={!mute.enabled}
                prominent={mute.muted === "app"}
                selected={mute.muted !== "none"}
                onPress={onMute}
              />
            </Rising>
          </HStack>
        </GlassEffectContainer>
      </Host>
      <Animated.View
        {...(!still && {
          entering: FadeIn.duration(motion.message.duration).delay(
            (first + 2) * calls.controls.rise,
          ),
        })}
        style={styles.endAfter}
      >
        <EndButton call={call} onPress={onEnd} />
      </Animated.View>
    </View>
  );
};

// WHY: the dot breathes in plus while the call is live; muted it goes still in ter and "Muted" follows the time.
export const CallTime = ({ time, phase, muted }: Time) => {
  const still = useReducedMotion();
  const breath = useSharedValue(1);
  const live = phase === undefined && !muted;
  useEffect(() => {
    if (!live || still) {
      breath.set(1);

      return;
    }

    const { duration, opacity: low } = motion.work.breathe;

    breath.set(
      withRepeat(
        withTiming(low, { duration: duration / 2, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );

    return () => {
      cancelAnimation(breath);
    };
  }, [live, still, breath]);
  const dot = useAnimatedStyle(() => ({ opacity: breath.get() }));

  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={[phase ?? `On a call, ${time}`, muted ? "muted" : ""]
        .filter(Boolean)
        .join(", ")}
      style={styles.time}
    >
      <Animated.View style={[styles.dot, !live && styles.dotStill, dot]} />
      {phase === undefined ? (
        <Text testID="call-time" style={styles.timeText}>
          {time}
        </Text>
      ) : (
        <Text style={styles.phase}>{phase}</Text>
      )}
      {muted && <Text style={styles.phase}>Muted</Text>}
    </View>
  );
};

const shadowOf = ({ color, y, blur, spread }: (typeof calls.shadow)["call" | "end"]) => [
  { offsetX: 0, offsetY: y, blurRadius: blur, spreadDistance: spread, color },
];

const styles = StyleSheet.create({
  call: {
    ...circle(touch.call),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.prominent,
    boxShadow: shadowOf(calls.shadow.call),
  },
  off: { opacity: 0.5 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: calls.controls.gap,
  },
  endAfter: { marginLeft: calls.controls.end },
  end: {
    height: metrics.tool,
    borderRadius: radius.capsule,
    borderCurve: "continuous",
    paddingHorizontal: calls.controls.endSide,
    justifyContent: "center",
    backgroundColor: theme.end,
    boxShadow: shadowOf(calls.shadow.end),
  },
  endSmall: {
    height: touch.inner,
    borderRadius: radius.bubble,
    borderCurve: "continuous",
    paddingHorizontal: calls.bar.endSide,
    justifyContent: "center",
    backgroundColor: theme.end,
  },
  endText: { ...textOf("body", "semibold"), color: film.ink },
  endSmallText: { ...textOf("detail", "semibold"), color: film.ink },
  time: { flexDirection: "row", alignItems: "center", gap: calls.caption.gap },
  dot: { ...circle(calls.dot), backgroundColor: theme.plus },
  dotStill: { backgroundColor: theme.tertiary },
  timeText: { ...textOf("detail", "semibold"), color: theme.text, fontVariant: ["tabular-nums"] },
  phase: { ...textOf("detail"), color: theme.secondary },
});
