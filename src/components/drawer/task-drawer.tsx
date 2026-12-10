import { Button, Image, Menu } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  contentShape,
  frame,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { router, useGlobalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { DynamicColorIOS, Pressable, StyleSheet, Text, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { DrawerBody } from "@/components/drawer/body";
import { Glyph } from "@/components/glyph";
import { UNREACHED } from "@/components/tasks/parts";
import {
  closeDrawer,
  openDrawer,
  settle,
  useChannelDetail,
  useOpenDrawer,
} from "@/hooks/use-drawer";
import { openURL, useFailures } from "@/hooks/use-failures";
import { useNow } from "@/hooks/use-now";
import { ChannelId } from "@/live/channels";
import type { Channel } from "@/live/channels";
import { standingLine, standingOf } from "@/live/drawer";
import type { Standing } from "@/live/drawer";
import { PLACES, placeOf } from "@/live/inbox";
import { motion } from "@/motion";
import { drawerPlace } from "@/screens/drawer-place";
import type { Room } from "@/screens/window";
import { circle, theme } from "@/theme";
import { Host } from "@/ui/host";
import { ScrollView } from "@/ui/scroll";
import { material, metrics, radius, space, textOf, touch } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

const { duration, curve, scrim, letGo, resist } = motion.sheet;
const THROW = 0.15;
const RESIST_OVER = 60;

// WHY: the one way in. openDrawer(channel) raises it from anywhere, and a link that names ?drawer=<channel> opens the app with it up.
export const TaskDrawer = ({ room }: { room: Room }) => {
  const { drawer } = useGlobalSearchParams<{ drawer?: string }>();
  useEffect(() => {
    if (drawer !== undefined && drawer !== "") {
      openDrawer(ChannelId.parse(drawer));
      router.setParams({ drawer: undefined });
    }
  }, [drawer]);

  const open = useOpenDrawer();
  const [shown, setShown] = useState(open);

  if (open !== null && open !== shown) {
    setShown(open);
  }

  return shown === null ? null : (
    <Sheet
      channel={shown}
      open={open !== null}
      room={room}
      onClosed={() => {
        setShown(null);
      }}
    />
  );
};

const Sheet = ({
  channel,
  open,
  room,
  onClosed,
}: {
  channel: ChannelId;
  open: boolean;
  room: Room;
  onClosed: () => void;
}) => {
  const { top, x, width, leading, trailing } = drawerPlace(room);
  const height = room.size.height - top;
  const still = useReducedMotion();
  const down = useSharedValue(height);
  const dim = useSharedValue(0);
  const closed = useEffectEvent(onClosed);
  const scroll = useRef<ScrollViewInstance>(null);
  const { detail, offline } = useChannelDetail(channel);
  const now = useNow(open && detail?.channel.live?.state === "working");

  useEffect(() => {
    const glide = still
      ? motion.reduced
      : { duration, easing: Easing.bezier(curve[0], curve[1], curve[2], curve[3]) };

    dim.set(withTiming(open ? 1 : 0, { duration: still ? motion.reduced.duration : scrim }));
    down.set(
      withTiming(open ? 0 : height, glide, (landed) => {
        if (landed === true && !open) {
          scheduleOnRN(closed);
        }
      }),
    );
  }, [dim, down, height, open, still]);

  // oxlint-disable-next-line typescript/no-deprecated -- Gesture Handler 3 deprecates its Gesture builder for hook gestures, whose timing needs a check on a device before this moves
  const drag = Gesture.Pan()
    .onUpdate(({ translationY }) => {
      down.set(
        translationY < 0 ? resist * (Math.exp(translationY / RESIST_OVER) - 1) : translationY,
      );
    })
    .onEnd(({ translationY, velocityY }) => {
      if (translationY + velocityY * THROW > height * letGo.drawer) {
        scheduleOnRN(closeDrawer);
      } else {
        down.set(withTiming(0, { duration: motion.reaction.duration }));
      }
    });

  const risen = useAnimatedStyle(() => ({ top: top + down.get() }));
  const dimmed = useAnimatedStyle(() => ({ opacity: dim.get() }));

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.scrim, dimmed]}>
        <Pressable
          accessibilityLabel="Close"
          testID="drawer-scrim"
          onPress={closeDrawer}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        onAccessibilityEscape={closeDrawer}
        testID="task-drawer"
        style={[styles.sheet, { left: x, width, height }, risen]}
      >
        <GestureDetector gesture={drag}>
          <View
            testID="drawer-head"
            style={[styles.head, { paddingLeft: leading, paddingRight: trailing }]}
          >
            <View style={styles.grabber} />
            {detail ? <Head channel={detail.channel} now={now} /> : <Bare />}
          </View>
        </GestureDetector>
        <ScrollView
          ref={scroll}
          testID="drawer-body"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingLeft: leading,
            paddingRight: trailing,
            paddingBottom: metrics.drawer.foot + room.insets.bottom,
          }}
        >
          {detail ? (
            <DrawerBody
              detail={detail}
              now={now}
              onActivity={() => {
                scroll.current?.scrollToEnd();
              }}
            />
          ) : null}
          {!detail && offline ? <Text style={styles.status}>{UNREACHED}</Text> : null}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const SAYS: Record<Standing, { word: string; tone: Tone }> = {
  needs: { word: "Needs input", tone: "needs" },
  working: { word: "Working", tone: "progress" },
  failed: { word: "Stopped", tone: "danger" },
  idle: { word: "Idle", tone: "secondary" },
  done: { word: "Done", tone: "secondary" },
};

const Close = () => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Close"
    testID="drawer-close"
    hitSlop={space[1]}
    onPress={closeDrawer}
    style={styles.quiet}
  >
    <Glyph name="xmark" size={metrics.symbol.small} color={theme.secondary} />
  </Pressable>
);

const Bare = () => (
  <View style={styles.titled}>
    <View style={styles.title} />
    <Close />
  </View>
);

const Head = ({ channel, now }: { channel: Channel; now: Date }) => {
  const tries = useFailures();
  const [failed] = Object.values(tries.failed);
  const { word, tone } = SAYS[standingOf(channel)];

  const links = channel.bindings.flatMap(({ platform, link }) =>
    link === null || link === "" ? [] : [{ platform, link }],
  );

  const closes = channel.kind === "channel";

  return (
    <>
      <View style={styles.titled}>
        <Text accessibilityRole="header" style={[styles.title, styles.name]}>
          {channel.name}
        </Text>
        {links.length || closes ? (
          <Host matchContents style={styles.more}>
            <Menu
              testID="drawer-more"
              label={
                <Image
                  systemName="ellipsis"
                  size={metrics.symbol.bar}
                  color={theme.secondary}
                  modifiers={[
                    frame({ width: touch.drawer, height: touch.drawer }),
                    background(theme.quiet, shapes.circle()),
                    contentShape(shapes.circle()),
                  ]}
                />
              }
              modifiers={[accessibilityLabel("More")]}
            >
              {links.map(({ platform, link }) => (
                <Button
                  key={link}
                  label={`Open in ${PLACES[placeOf(platform)]}`}
                  systemImage="arrow.up.right"
                  onPress={() => {
                    void tries.attempt(link, "Not opened", async () => {
                      await openURL(link);
                    });
                  }}
                />
              ))}
              {closes ? (
                <Button
                  label={channel.archived ? "Reopen" : "Mark done"}
                  systemImage={channel.archived ? "arrow.uturn.backward" : "checkmark"}
                  onPress={() => {
                    void tries.attempt("done", "Not saved", async () => {
                      await settle(channel);
                    });
                  }}
                />
              ) : null}
            </Menu>
          </Host>
        ) : null}
        <Close />
      </View>
      {failed === undefined ? (
        <Text testID="drawer-status" style={styles.status}>
          <Text style={{ color: theme[tone] }}>{word}</Text>
          {standingLine(channel, now)
            .map((part) => ` · ${part}`)
            .join("")}
        </Text>
      ) : (
        <Text style={[styles.status, styles.failed]}>{failed}</Text>
      )}
    </>
  );
};

const { rim, grabber } = material.drawer;

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.scrim },
  sheet: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: DynamicColorIOS(material.drawer.fill),
    borderTopLeftRadius: radius.drawer,
    borderTopRightRadius: radius.drawer,
    borderWidth: rim.width,
    borderBottomWidth: 0,
    borderColor: rim.color,
  },
  head: {
    gap: space[0.5],
    paddingTop: metrics.drawer.head.top,
    paddingBottom: metrics.drawer.head.bottom,
  },
  grabber: {
    position: "absolute",
    top: grabber.top,
    alignSelf: "center",
    width: grabber.width,
    height: grabber.height,
    borderRadius: grabber.height,
    opacity: grabber.opacity,
    backgroundColor: theme.tertiary,
  },
  titled: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  title: { flex: 1, paddingTop: metrics.drawer.head.title },
  name: { ...textOf("heading"), color: theme.text },
  more: circle(touch.drawer),
  quiet: {
    ...circle(touch.drawer),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.quiet,
  },
  status: { ...textOf("detail"), color: theme.secondary },
  failed: { color: theme.danger },
});
