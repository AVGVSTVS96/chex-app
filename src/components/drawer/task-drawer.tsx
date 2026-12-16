import { Button, Image, Menu, Rectangle } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  contentShape,
  foregroundStyle,
  frame,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { router, useGlobalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { DynamicColorIOS, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { DrawerBody, WorkerBody } from "@/components/drawer/body";
import { Glyph } from "@/components/glyph";
import { UNREACHED } from "@/components/tasks/parts";
import { useChannels, useChannelDetail, useWorkDetail } from "@/hooks/use-channels";
import { closeDrawer, openDrawer, useOpenDrawer } from "@/hooks/use-drawer";
import { useNow } from "@/hooks/use-now";
import { useUnstartedTask } from "@/hooks/use-tasks";
import { useExecution } from "@/hooks/use-thread";
import { ChannelId } from "@/live/channels";
import type { DrawerDetail } from "@/live/drawer";
import { standingLine, workersOf } from "@/live/drawer";
import { SIGN_TONE, taskTitle } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import { WorkId, isWorkId } from "@/live/work";
import type { Work } from "@/live/work";
import { motion } from "@/motion";
import { drawerPlace } from "@/screens/drawer-place";
import type { Room } from "@/screens/window";
import { circle, theme } from "@/theme";
import { Host } from "@/ui/host";
import { ScrollView } from "@/ui/scroll";
import { material, metrics, radius, space, textOf, touch } from "@/ui/tokens";

import { Overview, openConversation } from "./overview";

const { duration, curve, scrim, letGo, resist } = motion.sheet;
const THROW = 0.15;
const RESIST_OVER = 60;

export const TaskDrawer = ({ room }: { room: Room }) => {
  const { drawer } = useGlobalSearchParams<{ drawer?: string }>();
  useEffect(() => {
    if (drawer !== undefined && drawer !== "") {
      const id = WorkId.safeParse(drawer).data ?? ChannelId.safeParse(drawer).data;

      if (id) {
        openDrawer(id);
      }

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
      key={shown.id + String(shown.overview)}
      root={shown}
      open={open !== null}
      room={room}
      onClosed={() => {
        setShown(null);
      }}
    />
  );
};

const useDrawerDetail = ({ id, overview }: Page, open: boolean) => {
  const directory = useChannels(open && overview);
  const listed = overview ? directory.channels?.find((one) => one.id === id) : undefined;
  const channel = useChannelDetail(isWorkId(id) ? null : id, open);
  const task = isWorkId(id) ? id : null;
  const work = useWorkDetail(task, open);
  const source = task ? work : channel;
  const item = task ? work.detail?.task : (channel.detail?.channel ?? listed);
  const brief = unstarted(work.detail?.task);
  const live = task ? work.detail?.live : (channel.detail?.channel.live ?? listed?.live);

  return { ...source, item, brief, live };
};

interface Page {
  id: TaskItem["id"];
  overview: boolean;
  worker?: string;
}

const Sheet = ({
  root,
  open,
  room,
  onClosed,
}: {
  root: Page;
  open: boolean;
  room: Room;
  onClosed: () => void;
}) => {
  const [path, setPath] = useState<Page[]>([]);
  const page = path.at(-1) ?? root;
  const { overview } = page;

  const back = path.length
    ? () => {
        setPath(path.slice(0, -1));
      }
    : undefined;

  const visit = (next: Page) => {
    setPath([...path, next]);
  };

  const { top, x, width, leading, trailing } = drawerPlace(room);
  const height = room.size.height - top;
  const still = useReducedMotion();
  const down = useSharedValue(height);
  const dim = useSharedValue(0);
  const closed = useEffectEvent(onClosed);

  const { detail, offline, missing, item, brief, live } = useDrawerDetail(page, open);
  const now = useNow(open && live?.state === "working");

  const worker =
    page.worker !== undefined && detail
      ? workersOf(detail, now).rows.find((row) => row.id === page.worker)
      : undefined;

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
        onAccessibilityEscape={back ?? closeDrawer}
        testID="task-drawer"
        style={[styles.sheet, { left: x, width, height }, risen]}
      >
        <Host pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Rectangle modifiers={[foregroundStyle({ type: "material", material: "regular" })]} />
        </Host>
        <View pointerEvents="none" style={styles.fill} />
        <GestureDetector gesture={drag}>
          <View
            testID="drawer-head"
            style={[styles.head, { paddingLeft: leading, paddingRight: trailing }]}
          >
            <View style={styles.grabber} />
            {item ? (
              <Head item={item} now={now} back={back} worker={worker?.name} />
            ) : (
              <Bare back={back} />
            )}
          </View>
        </GestureDetector>
        <ScrollView
          key={path.length}
          testID="drawer-body"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingLeft: leading,
            paddingRight: trailing,
            paddingBottom: brief ? space[4] : metrics.drawer.foot + room.insets.bottom,
          }}
        >
          {item && (
            <Content
              item={item}
              detail={detail}
              now={now}
              overview={overview}
              worker={worker}
              visit={visit}
              fromOverview={root.overview}
            />
          )}
          {!item && missing && <Text style={styles.status}>This thread is unavailable.</Text>}
          {!item && offline ? <Text style={styles.status}>{UNREACHED}</Text> : null}
        </ScrollView>
        {brief ? (
          <Actions task={brief} leading={leading} trailing={trailing} bottom={room.insets.bottom} />
        ) : null}
      </Animated.View>
    </View>
  );
};

const Content = ({
  item,
  detail,
  now,
  overview,
  worker,
  visit,
  fromOverview,
}: {
  item: TaskItem;
  detail: DrawerDetail | undefined;
  now: Date;
  overview: boolean;
  worker: ReturnType<typeof workersOf>["rows"][number] | undefined;
  visit: (page: Page) => void;
  fromOverview: boolean;
}) => {
  if (worker && detail) {
    return (
      <WorkerBody
        item={item}
        worker={worker}
        end={detail.workers.find((one) => one.id === worker.id)?.end}
      />
    );
  }

  const body = detail ? (
    <DrawerBody
      detail={detail}
      now={now}
      onWorker={(key) => {
        visit({ id: item.id, overview: false, worker: key });
      }}
    />
  ) : null;

  if (overview && "kind" in item) {
    return (
      <Overview
        channel={item}
        detail={detail && "channel" in detail ? detail : undefined}
        visit={(id, summary) => {
          visit({ id, overview: summary });
        }}
      >
        {body}
      </Overview>
    );
  }

  return (
    <>
      {body}
      {fromOverview && (
        <Pressable
          accessibilityRole="button"
          testID="drawer-conversation"
          style={{ paddingVertical: space[4] }}
          onPress={() => {
            openConversation(item);
          }}
        >
          <Text style={styles.status}>Open conversation</Text>
        </Pressable>
      )}
    </>
  );
};

const unstarted = (task?: Work) => (task?.sessionId === null ? task : undefined);

const Actions = ({
  task,
  leading,
  trailing,
  bottom,
}: {
  task: Work;
  leading: number;
  trailing: number;
  bottom: number;
}) => {
  const { busy, closed, error, act } = useUnstartedTask(task);

  return (
    <View
      style={{ paddingLeft: leading, paddingRight: trailing, paddingBottom: bottom + space[4] }}
    >
      {error === undefined ? null : <Text style={styles.failed}>{error}</Text>}
      <View style={styles.actions}>
        {closed ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            disabled={busy}
            testID="task-dismiss"
            onPress={() => {
              void act("dismiss");
            }}
            style={styles.dismiss}
          >
            <Glyph name="trash" size={metrics.symbol.regular} color={theme.text} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          testID="task-start"
          onPress={() => {
            void act(closed ? "reopen" : "start");
          }}
          style={({ pressed }) => [styles.start, (pressed || busy) && styles.dim]}
        >
          <Text style={styles.action}>{closed ? "Reopen" : "Start task"}</Text>
        </Pressable>
      </View>
    </View>
  );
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

interface Back {
  back: (() => void) | undefined;
}

const BackButton = ({ back }: Back) =>
  back ? (
    <Pressable
      accessibilityLabel="Back"
      accessibilityRole="button"
      testID="drawer-back"
      onPress={back}
      style={styles.quiet}
    >
      <Glyph name="chevron.left" size={metrics.symbol.small} color={theme.text} />
    </Pressable>
  ) : null;

const Bare = ({ back }: Back) => (
  <View style={styles.titled}>
    <BackButton back={back} />
    <View style={styles.title} />
    <Close />
  </View>
);

const Head = ({
  item,
  now,
  back,
  worker,
}: Back & { item: TaskItem; now: Date; worker: string | undefined }) => {
  const { name, word, sign } = taskTitle(item);
  const execution = useExecution(item);
  const standing = "kind" in item ? standingLine(item, now) : [];

  return (
    <>
      <View style={styles.titled}>
        <BackButton back={back} />
        <Text accessibilityRole="header" style={[styles.title, styles.name]}>
          {worker ?? name}
        </Text>
        {worker === undefined && execution.running ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop"
            testID="drawer-stop"
            disabled={execution.busy}
            onPress={execution.stop}
            style={styles.quiet}
          >
            <Glyph name="stop.fill" size={metrics.symbol.small} color={theme.text} />
          </Pressable>
        ) : null}
        {worker === undefined && execution.active && !execution.busy ? (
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
              <Button label="Start fresh" systemImage="arrow.clockwise" onPress={execution.fresh} />
              {"subject" in item ? (
                <Button
                  label="Dismiss task"
                  role="destructive"
                  systemImage="archivebox"
                  onPress={execution.dismiss}
                />
              ) : null}
            </Menu>
          </Host>
        ) : null}
        <Close />
      </View>
      {execution.failed !== undefined && (
        <Text style={[styles.status, styles.failed]}>{execution.failed}</Text>
      )}
      {worker !== undefined || ("subject" in item && item.status === "suggested") ? null : (
        <Text testID="drawer-status" style={styles.status}>
          <Text style={{ color: theme[SIGN_TONE[sign]] }}>{execution.status ?? word}</Text>
          {standing.map((part) => ` · ${part}`).join("")}
        </Text>
      )}
    </>
  );
};

const { rim, grabber } = material.drawer;

const styles = StyleSheet.create({
  actions: { flexDirection: "row", gap: space[3], paddingTop: space[3] },
  dismiss: {
    ...circle(metrics.tool),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.quiet,
  },
  start: {
    flex: 1,
    minHeight: metrics.tool,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.capsule,
    backgroundColor: theme.prominent,
  },
  action: { ...textOf("body", "semibold"), color: theme.onProminent },
  dim: { opacity: 0.65 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: theme.scrim },
  sheet: {
    position: "absolute",
    overflow: "hidden",
    borderTopLeftRadius: radius.drawer,
    borderTopRightRadius: radius.drawer,
    borderWidth: rim.width,
    borderBottomWidth: 0,
    borderColor: rim.color,
  },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: DynamicColorIOS(material.drawer.fill) },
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
