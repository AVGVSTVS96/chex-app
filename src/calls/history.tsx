import { useEffect, useState } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { liveRow, pastMeta } from "@/calls/words";
import { server } from "@/hooks/use-server";
import { byDay, callName } from "@/live/calls";
import type { CallId, CallSummary } from "@/live/calls";
import { motion } from "@/motion";
import { circle, hairline, theme } from "@/theme";
import { ScrollView } from "@/ui/scroll";
import { calls, material, radius, textOf } from "@/ui/tokens";

const { history } = calls;
const { sheet } = motion;
const [x1, y1, x2, y2] = sheet.curve;
const glide = { duration: sheet.history, easing: Easing.bezier(x1, y1, x2, y2) };

export interface Live {
  id: CallId | undefined;
  time: string;
  tasks: number | undefined;
}

interface Props {
  open: boolean;
  wide: boolean;
  top: number;
  calls: CallSummary[] | undefined;
  live: Live | undefined;
  shown: CallId | "live" | undefined;
  offline: boolean;
  onPick: (call: CallId | "live") => void;
  onDelete: (call: CallId) => void;
  onClose: () => void;
}

// WHY: call history is a floating sheet from the leading edge, over a scrim on the call. It covers the tab bar, so it presents over the whole window; a drag back or a tap on the scrim closes it.
export const CallHistory = ({ open, onClose, wide, ...list }: Props) => {
  const still = useReducedMotion();
  const [mounted, setMounted] = useState(open);
  const out = useSharedValue(open ? 1 : 0);
  const width = wide ? history.open : history.width;

  if (open && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    const settle = still ? motion.reduced : glide;

    out.set(
      withTiming(open ? 1 : 0, settle, (finished) => {
        if (finished === true && !open) {
          scheduleOnRN(setMounted, false);
        }
      }),
    );
  }, [open, still, out]);

  const drag = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-12, 12],
    onUpdate: ({ translationX }) => {
      "worklet";
      out.set(
        translationX < 0
          ? Math.max(0, 1 + translationX / width)
          : 1 + translationX / width / sheet.resist,
      );
    },
    onDeactivate: ({ translationX, velocityX }) => {
      "worklet";

      if (-translationX > width * sheet.letGo.history || velocityX < -600) {
        scheduleOnRN(onClose);
      } else {
        out.set(withTiming(1, glide));
      }
    },
  });

  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(1, out.get()) }));

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: (out.get() - 1) * (width + history.side) }],
  }));

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      presentationStyle="overFullScreen"
      supportedOrientations={["portrait", "portrait-upside-down", "landscape"]}
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.window}>
        <Animated.View pointerEvents="none" style={[styles.scrim, scrim]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close call history"
          testID="calls-scrim"
          onPress={onClose}
          style={[styles.beside, { left: width + history.side }]}
        />
        <GestureDetector gesture={drag}>
          <Animated.View testID="calls-sheet" style={[styles.sheet, { width }, slide]}>
            <Rows {...list} />
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
};

const Rows = ({
  top,
  calls: listed,
  live,
  shown,
  offline,
  onPick,
  onDelete,
}: Omit<Props, "open" | "wide" | "onClose">) => {
  const past = (listed ?? []).filter(({ id }) => id !== live?.id);

  if (!live && listed && !past.length) {
    return (
      <View style={[styles.empty, { paddingTop: top }]}>
        <Text style={styles.name}>{offline ? "Can’t reach chex" : "No calls yet"}</Text>
        {offline && <Text style={styles.meta}>{server.reach}</Text>}
      </View>
    );
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.list, { paddingTop: top + history.top }]}
    >
      {live && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`On a call, ${live.time}`}
          accessibilityState={{ selected: shown === "live" }}
          testID="call-row-live"
          onPress={() => {
            onPick("live");
          }}
          style={[styles.row, styles.liveRow, shown === "live" && styles.selected]}
        >
          <View style={styles.names}>
            <Text numberOfLines={1} style={styles.name}>
              On a call
            </Text>
            <Text style={styles.liveTime}>{live.time}</Text>
          </View>
          <View style={styles.liveMeta}>
            <View style={styles.dot} />
            <Text numberOfLines={1} style={styles.live}>
              {liveRow(live.tasks)}
            </Text>
          </View>
        </Pressable>
      )}
      {offline && (
        <Text style={styles.group}>Can’t reach chex. These are kept on this device.</Text>
      )}
      {byDay(past).map((day) => (
        <View key={day.label}>
          <Text accessibilityRole="header" style={styles.group}>
            {day.label}
          </Text>
          {day.calls.map((call) => (
            <Row
              key={call.id}
              call={call}
              selected={call.id === shown}
              onPick={onPick}
              onDelete={onDelete}
            />
          ))}
        </View>
      ))}
    </ScrollView>
  );
};

const Row = ({
  call,
  selected,
  onPick,
  onDelete,
}: {
  call: CallSummary;
  selected: boolean;
  onPick: (call: CallId) => void;
  onDelete: (call: CallId) => void;
}) => {
  const { text, ending, bad } = pastMeta(call);
  const [time, ...details] = text.split(" · ");

  const remove = () => {
    Alert.alert("Delete this call?", callName(call), [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          onDelete(call.id);
        },
      },
    ]);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[callName(call), call.failed ?? details.join(", "), ending, time]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ selected }}
      accessibilityActions={[{ name: "delete", label: "Delete call" }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === "delete") {
          remove();
        }
      }}
      onPress={() => {
        onPick(call.id);
      }}
      onLongPress={remove}
      style={({ pressed }) => [styles.row, (selected || pressed) && styles.selected]}
    >
      <View style={styles.names}>
        <Text numberOfLines={1} style={styles.name}>
          {callName(call)}
        </Text>
        <Text style={styles.time}>{time}</Text>
      </View>
      <Text numberOfLines={1} style={styles.meta}>
        {call.failed === undefined || call.failed === "" ? (
          details.join(" · ")
        ) : (
          <Text style={styles.bad}>{call.failed}</Text>
        )}
        {ending !== undefined && (
          <Text style={bad && styles.bad}>{`${details.length ? " · " : ""}${ending}`}</Text>
        )}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  window: { flex: 1 },
  beside: { position: "absolute", top: 0, right: 0, bottom: 0 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.scrim },
  sheet: {
    position: "absolute",
    left: material.floating.clear,
    top: material.floating.clear,
    bottom: material.floating.clear,
    borderRadius: radius.sheet,
    borderCurve: "continuous",
    borderWidth: hairline,
    borderColor: theme.hair,
    backgroundColor: theme.card,
    overflow: "hidden",
  },
  list: { paddingHorizontal: history.side, paddingBottom: history.foot },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: history.group.bottom },
  row: {
    gap: history.row.gap,
    paddingTop: history.row.top,
    paddingBottom: history.row.bottom,
    paddingHorizontal: history.row.side,
    borderRadius: radius.bubble,
    borderCurve: "continuous",
  },
  liveRow: { marginTop: history.top },
  selected: { backgroundColor: theme.selected },
  names: { flexDirection: "row", alignItems: "baseline", gap: history.row.time },
  name: { ...textOf("headline"), flex: 1, color: theme.text },
  time: { ...textOf("caption"), color: theme.tertiary, fontVariant: ["tabular-nums"] },
  liveTime: {
    ...textOf("caption", "semibold"),
    color: theme.text,
    fontVariant: ["tabular-nums"],
  },
  liveMeta: { flexDirection: "row", alignItems: "center", gap: history.row.live },
  dot: { ...circle(calls.dot), backgroundColor: theme.plus },
  live: { ...textOf("caption"), color: theme.plus },
  meta: { ...textOf("caption"), color: theme.secondary },
  bad: { color: theme.danger },
  group: {
    ...textOf("caption"),
    color: theme.secondary,
    paddingTop: history.group.top,
    paddingBottom: history.group.bottom,
    paddingHorizontal: history.row.side,
  },
});
