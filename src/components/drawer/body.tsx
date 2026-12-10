import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { TextStyle } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { Dot, LookMark } from "@/components/drawer/marks";
import { Glyph } from "@/components/glyph";
import { pictureOf, preview } from "@/hooks/use-drawer";
import { useFailures } from "@/hooks/use-failures";
import { timeOfDay } from "@/live/calls";
import type { ChannelDetail } from "@/live/channels";
import {
  activityOf,
  fileNote,
  isPicture,
  leadOf,
  plain,
  progressOf,
  spansOf,
  updatesOf,
  workersOf,
} from "@/live/drawer";
import type { Look } from "@/live/drawer";
import { clock, startOfDay } from "@/live/tasks";
import type { ReplyFile } from "@/live/tasks";
import { motion } from "@/motion";
import { hairline, theme } from "@/theme";
import { metrics, radius, space, textOf } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

const { drawer } = metrics;
const MONO = "ui-monospace";

export const DrawerBody = ({
  detail,
  now,
  onActivity,
}: {
  detail: ChannelDetail;
  now: Date;
  onActivity: () => void;
}) => {
  const lead = leadOf(detail);
  const progress = progressOf(detail);
  const workers = workersOf(detail, now);
  const updates = updatesOf(detail, now);

  return (
    <>
      {lead ? <Lead text={lead.text} at={lead.at} now={now} /> : null}
      {progress.steps.length ? (
        <Section name="Progress" count={progress.count}>
          <View style={styles.bar}>
            {progress.bar.map((look, i) => (
              <Segment key={i} look={look} nth={i} />
            ))}
          </View>
          {progress.steps.map((step, i) => (
            <Line
              key={i}
              mark={<LookMark look={step.look} />}
              join={i < progress.steps.length - 1 ? drawer.join.mark : undefined}
            >
              <Text style={[styles.line, step.look === "next" && styles.quiet]}>{step.title}</Text>
              {step.note === undefined || step.note === "" ? null : (
                <Text style={[styles.note, { color: theme[NOTES[step.look]] }]}>{step.note}</Text>
              )}
            </Line>
          ))}
        </Section>
      ) : null}
      <Section name="Workers" count={workers.count}>
        {workers.rows.length ? (
          workers.rows.map((worker) => (
            <Line key={worker.id} mark={<LookMark look={worker.look} />}>
              <View style={styles.named}>
                <Text style={[styles.line, styles.name]}>{worker.name}</Text>
                <Text style={styles.note}>{worker.meta}</Text>
              </View>
              {worker.note ? (
                <Text numberOfLines={3} style={styles.note}>
                  {plain(worker.note)}
                </Text>
              ) : null}
            </Line>
          ))
        ) : (
          <Text style={styles.none}>None. hex is doing this itself.</Text>
        )}
      </Section>
      {updates.length ? (
        <Section name="Decisions and updates" count={String(updates.length)}>
          {updates.map((update, i) => (
            <Line
              key={update.id}
              mark={<Dot yours={update.yours} />}
              join={i < updates.length - 1 ? drawer.join.dot : undefined}
            >
              <Text numberOfLines={2} style={styles.line}>
                {plain(update.text)}
              </Text>
              <Text style={styles.note}>{update.note}</Text>
            </Line>
          ))}
        </Section>
      ) : null}
      {detail.files.length ? (
        <Section name="Resources" count={String(detail.files.length)}>
          <View style={styles.resources}>
            {detail.files.map((file) => (
              <Resource key={file.id} file={file} />
            ))}
          </View>
        </Section>
      ) : null}
      <Activity detail={detail} onOpen={onActivity} />
    </>
  );
};

const updatedAt = (at: string, now: Date) => {
  const when = new Date(at);

  return when.getTime() >= startOfDay(now)
    ? timeOfDay(at)
    : `${clock(when, now)}, ${timeOfDay(at)}`;
};

const SPANS: Record<"strong" | "code", TextStyle> = {
  strong: textOf("lead", "semibold"),
  code: { fontFamily: MONO, fontSize: metrics.drawer.lead.code },
};

const Lead = ({ text, at, now }: { text: string; at: string; now: Date }) => (
  <View style={styles.lead}>
    <Text style={styles.leadText}>
      {spansOf(text).map((span, i) => (
        <Text key={i} style={span.look && SPANS[span.look]}>
          {span.text}
        </Text>
      ))}
    </Text>
    <Text style={[styles.note, styles.updated]}>{`Updated ${updatedAt(at, now)}`}</Text>
  </View>
);

const Section = ({
  name,
  count,
  children,
}: {
  name: string;
  count: string;
  children: ReactNode;
}) => (
  <View style={styles.section}>
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={styles.sectionName}>
        {name}
      </Text>
      <Text style={styles.note}>{count}</Text>
    </View>
    {children}
  </View>
);

const Line = ({
  mark,
  join,
  children,
}: {
  mark: ReactNode;
  join?: number | undefined;
  children: ReactNode;
}) => (
  <View style={styles.row}>
    <View style={styles.mark}>{mark}</View>
    <View style={styles.words}>{children}</View>
    {join === undefined ? null : <View style={[styles.join, { top: join }]} />}
  </View>
);

const NOTES: Record<Look, Tone> = {
  done: "secondary",
  running: "progress",
  asking: "needs",
  failed: "danger",
  paused: "secondary",
  next: "secondary",
};

const SEGMENTS: Record<Look, Tone> = {
  done: "secondary",
  running: "progress",
  asking: "needs",
  failed: "danger",
  paused: "tertiary",
  next: "quiet",
};

const Segment = ({ look, nth }: { look: Look; nth: number }) =>
  look === "running" ? (
    <Breathing nth={nth} />
  ) : (
    <View style={[styles.segment, { backgroundColor: theme[SEGMENTS[look]] }]} />
  );

const Breathing = ({ nth }: { nth: number }) => {
  const still = useReducedMotion();
  const breath = useSharedValue(1);
  useEffect(() => {
    if (still) {
      return;
    }

    const { duration, opacity, stagger } = motion.work.breathe;
    breath.set(
      withDelay(
        (nth * stagger) % duration,
        withRepeat(
          withTiming(opacity, { duration: duration / 2, easing: Easing.inOut(Easing.sin) }),
          -1,
          true,
        ),
      ),
    );

    return () => {
      cancelAnimation(breath);
    };
  }, [breath, nth, still]);
  const breathing = useAnimatedStyle(() => ({ opacity: breath.get() }));

  return <Animated.View style={[styles.segment, styles.running, breathing]} />;
};

const Resource = ({ file }: { file: ReplyFile }) => {
  const tries = useFailures();
  const failed = tries.failed[file.id];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${file.name}, ${fileNote(file)}. Opens it`}
      testID={`resource-${file.id}`}
      onPress={() => {
        void tries.attempt(file.id, "Not opened", async () => {
          await preview(file);
        });
      }}
      style={({ pressed }) => [styles.resource, pressed && styles.pressed]}
    >
      {isPicture(file) ? (
        <Image source={pictureOf(file)} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.tile]}>
          <Glyph name="doc.text" size={metrics.symbol.regular} color={theme.secondary} />
        </View>
      )}
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.line}>
          {file.name}
        </Text>
        <Text numberOfLines={2} style={[styles.note, failed !== undefined && styles.failed]}>
          {failed ?? fileNote(file)}
        </Text>
      </View>
    </Pressable>
  );
};

const Activity = ({ detail, onOpen }: { detail: ChannelDetail; onOpen: () => void }) => {
  const [open, setOpen] = useState(false);
  const { count, rows, earlier } = activityOf(detail, drawer.activity.shown);

  if (!rows.length) {
    return null;
  }

  return (
    <View style={styles.activity}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Activity, ${count}`}
        testID="drawer-activity"
        onPress={() => {
          setOpen(!open);
        }}
        style={styles.activityRow}
      >
        <Glyph name="apple.terminal" size={metrics.symbol.small} color={theme.secondary} />
        <Text style={[styles.sectionName, styles.name]}>Activity</Text>
        <Text style={styles.note}>{count}</Text>
        <Glyph
          name={open ? "chevron.up" : "chevron.down"}
          size={metrics.symbol.mark}
          color={theme.tertiary}
        />
      </Pressable>
      {open ? (
        <View testID="drawer-activity-steps" onLayout={onOpen} style={styles.block}>
          {rows.map((row) => (
            <View key={row.id} style={styles.step}>
              <Text style={[styles.mono, styles.tool, row.failed && styles.failed]}>
                {row.tool}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.mono, styles.command, row.failed && styles.failed]}
              >
                {row.text}
              </Text>
              {row.result ? (
                <Text style={[styles.mono, row.failed && styles.failed]}>{row.result}</Text>
              ) : null}
            </View>
          ))}
          {earlier ? (
            <Text style={styles.mono}>{`${earlier} earlier step${earlier === 1 ? "" : "s"}`}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const rule = { borderTopWidth: hairline, borderTopColor: theme.hair };

const styles = StyleSheet.create({
  lead: { paddingTop: drawer.lead.top },
  leadText: { ...textOf("lead"), color: theme.text },
  updated: { paddingTop: drawer.lead.updated },
  section: { ...rule, marginTop: drawer.section.above, paddingTop: drawer.section.below },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingBottom: space[1],
  },
  sectionName: { ...textOf("caption", "semibold"), color: theme.text },
  bar: {
    flexDirection: "row",
    gap: drawer.bar.gap,
    paddingTop: drawer.bar.above - space[1],
    paddingBottom: drawer.bar.below + space[1],
  },
  segment: { flex: 1, height: drawer.bar.height, borderRadius: radius.segment },
  running: { backgroundColor: theme.progress },
  row: { flexDirection: "row", gap: drawer.row.gap, paddingVertical: drawer.row.pad },
  mark: {
    width: drawer.row.mark,
    height: drawer.row.line,
    alignItems: "center",
    justifyContent: "center",
  },
  words: { flex: 1, gap: drawer.row.lines },
  join: {
    position: "absolute",
    left: (drawer.row.mark - hairline) / 2,
    bottom: -drawer.join.under,
    width: hairline,
    backgroundColor: theme.hair,
  },
  line: { ...textOf("body"), color: theme.text },
  quiet: { color: theme.secondary },
  note: { ...textOf("caption"), color: theme.secondary },
  failed: { color: theme.danger },
  named: { flexDirection: "row", alignItems: "baseline", gap: space[2] },
  name: { flex: 1 },
  none: { ...textOf("detail"), color: theme.secondary, paddingTop: space[2] },
  resources: { paddingTop: space[0.5] },
  resource: {
    flexDirection: "row",
    alignItems: "center",
    gap: drawer.thumb.gap,
    paddingVertical: drawer.row.pad,
  },
  pressed: { opacity: 0.6 },
  thumb: { width: drawer.thumb.width, height: drawer.thumb.height, borderRadius: radius.thumb },
  tile: { alignItems: "center", justifyContent: "center", backgroundColor: theme.quiet },
  activity: { ...rule, marginTop: drawer.section.above },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: drawer.activity.gap,
    paddingTop: drawer.activity.above,
    paddingBottom: drawer.activity.below,
  },
  block: {
    gap: drawer.activity.rows,
    paddingVertical: drawer.activity.y,
    paddingHorizontal: drawer.activity.x,
    borderRadius: radius.block,
    backgroundColor: theme.quiet,
  },
  step: { flexDirection: "row", gap: space[2] },
  mono: { ...textOf("code"), fontFamily: MONO, color: theme.secondary },
  tool: { width: drawer.activity.tool },
  command: { flex: 1, color: theme.mono },
});
