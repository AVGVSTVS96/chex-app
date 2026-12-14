import { useEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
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
import { closeDrawer, preview, sourceOf } from "@/hooks/use-drawer";
import { openURL, useFailures } from "@/hooks/use-failures";
import { timeOfDay } from "@/live/calls";
import {
  activityOf,
  activityRow,
  resourceOf,
  leadOf,
  plain,
  progressOf,
  spansOf,
  updatesOf,
  workersOf,
} from "@/live/drawer";
import type { DrawerDetail, Look, Resource as FileResource } from "@/live/drawer";
import { clock, startOfDay } from "@/live/tasks";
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
  detail: DrawerDetail;
  now: Date;
  onActivity: () => void;
}) => {
  const files = "task" in detail ? detail.resources : detail.files;
  const lead = leadOf(detail);
  const suggested = "task" in detail && detail.task.status === "suggested";
  const progress = progressOf(detail);
  const workers = workersOf(detail, now);
  const updates = updatesOf(detail, now);

  return (
    <>
      {lead ? <Lead suggested={suggested} text={lead.text} at={lead.at} now={now} /> : null}
      {progress.steps.length ? (
        <Section
          name={suggested ? "Suggested steps" : "Progress"}
          count={suggested ? "" : progress.count}
        >
          {suggested ? null : (
            <View style={styles.bar}>
              {progress.bar.map((look, i) => (
                <Segment key={i} look={look} nth={i} />
              ))}
            </View>
          )}
          {progress.steps.map((step, i) => (
            <Line
              key={i}
              mark={<LookMark look={step.look} />}
              join={i < progress.steps.length - 1 ? "mark" : undefined}
            >
              <Text style={[styles.line, step.look === "next" && styles.quiet]}>{step.title}</Text>
              {step.note === undefined || step.note === "" ? null : (
                <Text style={[styles.note, { color: theme[NOTES[step.look]] }]}>{step.note}</Text>
              )}
            </Line>
          ))}
        </Section>
      ) : null}
      {("channel" in detail || workers.rows.length > 0) && (
        <Section name="Workers" count={workers.count}>
          {workers.rows.length ? (
            workers.rows.map((worker) => (
              <Line key={worker.id} mark={<LookMark look={worker.look} />}>
                <Details
                  testID={`worker-${worker.id}`}
                  expandable={!!worker.note || worker.steps.length > 0}
                  renderSummary={(open) => (
                    <>
                      <View style={styles.named}>
                        <Text style={[styles.line, styles.name]}>{worker.name}</Text>
                        <Text style={styles.note}>{worker.meta}</Text>
                      </View>
                      {worker.note && !open ? (
                        <Text numberOfLines={3} style={styles.note}>
                          {plain(worker.note)}
                        </Text>
                      ) : null}
                    </>
                  )}
                >
                  {worker.note ? (
                    <Text selectable style={styles.line}>
                      {worker.note}
                    </Text>
                  ) : null}
                  {worker.steps.length ? <WorkerSteps worker={worker} /> : null}
                </Details>
              </Line>
            ))
          ) : (
            <Text style={styles.none}>None. chex is doing this itself.</Text>
          )}
        </Section>
      )}
      {updates.length ? (
        <Section name="Decisions and updates" count={String(updates.length)}>
          {updates.map((update, i) => (
            <Line
              key={update.id}
              mark={<Dot yours={update.yours} />}
              join={i < updates.length - 1 ? "dot" : undefined}
            >
              <Details
                testID={`update-${update.id}`}
                renderSummary={(open) => (
                  <>
                    {open ? null : (
                      <Text numberOfLines={2} style={styles.line}>
                        {plain(update.text)}
                      </Text>
                    )}
                    <Text style={styles.note}>{update.note}</Text>
                  </>
                )}
              >
                <Text selectable style={styles.line}>
                  {update.text}
                </Text>
              </Details>
            </Line>
          ))}
        </Section>
      ) : null}
      {files.length ? (
        <Section name="Resources" count={String(files.length)}>
          <View style={styles.resources}>
            {files.map((file) => (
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

const Lead = ({
  text,
  at,
  now,
  suggested,
}: {
  text: string;
  at: string;
  now: Date;
  suggested: boolean;
}) => (
  <View style={styles.lead}>
    {text ? (
      <Text style={styles.leadText}>
        {spansOf(text).map((span, i) => (
          <Text key={i} style={span.look && SPANS[span.look]}>
            {span.text}
          </Text>
        ))}
      </Text>
    ) : null}
    <Text
      style={[styles.note, styles.updated]}
    >{`${suggested ? "Noticed" : "Updated"} ${updatedAt(at, now)}`}</Text>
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
  join?: keyof typeof drawer.join | undefined;
  children: ReactNode;
}) => (
  <View style={styles.row}>
    <View style={styles.mark}>{mark}</View>
    <View style={styles.words}>{children}</View>
    {join === undefined ? null : <View style={[styles.join, drawer.join[join]]} />}
  </View>
);

const Details = ({
  testID,
  expandable = true,
  renderSummary,
  children,
}: {
  testID: string;
  expandable?: boolean;
  renderSummary: (open: boolean) => ReactElement;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);

  if (!expandable) {
    return renderSummary(true);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={testID}
        onPress={() => {
          setOpen(!open);
        }}
        style={styles.disclosure}
      >
        <View style={styles.words}>{renderSummary(open)}</View>
        <Glyph
          name={open ? "chevron.up" : "chevron.down"}
          size={metrics.symbol.mark}
          color={theme.tertiary}
        />
      </Pressable>
      {open ? children : null}
    </>
  );
};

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

const Resource = ({ file }: { file: FileResource }) => {
  const { name, note, target } = resourceOf(file);
  const tries = useFailures();
  const failed = tries.failed[file.id];

  return (
    <Pressable
      accessibilityRole={target ? "button" : "text"}
      disabled={!target}
      accessibilityLabel={`${name}, ${note}${target ? ". Opens it" : ""}`}
      testID={`resource-${file.id}`}
      onPress={() => {
        void tries.attempt(file.id, "Not opened", async () => {
          if (!target) {
            return;
          }

          if ("url" in target) {
            if (target.url.startsWith("chex:")) {
              closeDrawer();
            }

            await openURL(target.url);
          } else {
            await preview(target, name);
          }
        });
      }}
      style={({ pressed }) => [styles.resource, pressed && styles.pressed]}
    >
      {target && "picture" in target && target.picture ? (
        <Image source={sourceOf(target)} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.tile]}>
          <Glyph name="doc.text" size={metrics.symbol.regular} color={theme.secondary} />
        </View>
      )}
      <View style={styles.words}>
        <Text numberOfLines={1} style={styles.line}>
          {name}
        </Text>
        <Text numberOfLines={2} style={[styles.note, failed !== undefined && styles.failed]}>
          {failed ?? note}
        </Text>
      </View>
    </Pressable>
  );
};

const WorkerSteps = ({ worker }: { worker: ReturnType<typeof workersOf>["rows"][number] }) => (
  <View style={styles.block}>
    {worker.steps.map((step, index) => {
      const row = activityRow(step, index, worker.look === "running");

      return <Step key={row.id} row={row} />;
    })}
  </View>
);

const Step = ({ row }: { row: ReturnType<typeof activityRow> }) => {
  const { detail = "", result = "" } = row;

  const heading = (open: boolean) => (
    <View style={styles.step}>
      <Text style={[styles.mono, styles.tool, row.failed && styles.failed]}>{row.tool}</Text>
      <Text
        numberOfLines={open ? undefined : 1}
        style={[styles.mono, styles.command, row.failed && styles.failed]}
      >
        {row.text}
      </Text>
      {row.preview && (!open || !result) ? (
        <Text style={[styles.mono, row.failed && styles.failed]}>{row.preview}</Text>
      ) : null}
    </View>
  );

  return (
    <Details testID={`step-${row.id}`} expandable={!!detail || !!result} renderSummary={heading}>
      {detail ? (
        <Text selectable style={styles.mono}>
          {detail}
        </Text>
      ) : null}
      {result ? (
        <Text selectable style={[styles.mono, row.failed && styles.failed]}>
          {result}
        </Text>
      ) : null}
    </Details>
  );
};

const Activity = ({ detail, onOpen }: { detail: DrawerDetail; onOpen: () => void }) => {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const opening = useRef(false);
  const { count, rows, earlier } = activityOf(detail, expanded ? Infinity : drawer.activity.shown);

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
          opening.current = !open;
          setExpanded(false);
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
        <View
          testID="drawer-activity-steps"
          onLayout={() => {
            if (opening.current) {
              opening.current = false;
              onOpen();
            }
          }}
          style={styles.block}
        >
          {rows.map((row) => (
            <Step key={row.id} row={row} />
          ))}
          {earlier ? (
            <Pressable
              accessibilityRole="button"
              testID="drawer-earlier"
              hitSlop={space[2]}
              onPress={() => {
                setExpanded(true);
              }}
            >
              <Text
                style={styles.mono}
              >{`Show ${earlier} earlier step${earlier === 1 ? "" : "s"}`}</Text>
            </Pressable>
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
  disclosure: { flexDirection: "row", alignItems: "center", gap: space[2] },
  join: {
    position: "absolute",
    left: (drawer.row.mark - hairline) / 2,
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
