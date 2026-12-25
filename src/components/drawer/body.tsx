import { useEffect, useState } from "react";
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
import { Markdown } from "@/components/markdown";
import { useChatSnapshot } from "@/hooks/use-channels";
import { closeDrawer, preview, sourceOf } from "@/hooks/use-drawer";
import { openURL, useFailures } from "@/hooks/use-failures";
import { timeOfDay } from "@/live/calls";
import {
  operationsOf,
  asksOf,
  answerOf,
  repliesAfter,
  resourceOf,
  leadOf,
  plain,
  progressOf,
  spansOf,
  timelineOf,
  whenOf,
  workersOf,
} from "@/live/drawer";
import type {
  DrawerDetail,
  Look,
  Resource as FileResource,
  TimelineRow,
  activityRow,
} from "@/live/drawer";
import type { TaskItem } from "@/live/task-list";
import { took } from "@/live/tasks";
import { motion } from "@/motion";
import { hairline, theme } from "@/theme";
import { Host } from "@/ui/host";
import { metrics, radius, space, textOf } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

import { openConversation } from "./overview";

const { drawer } = metrics;
const MONO = "ui-monospace";

export const DrawerBody = ({
  detail,
  now,
  onWorker,
}: {
  detail: DrawerDetail;
  now: Date;
  onWorker: (id: string) => void;
}) => {
  const item = "task" in detail ? detail.task : detail.channel;
  const asks = asksOf(detail);
  const files = "task" in detail ? detail.resources : detail.files;
  const lead = leadOf(detail);
  const suggested = "task" in detail && detail.task.status === "suggested";
  const progress = progressOf(detail);
  const workers = workersOf(detail, now);

  return (
    <>
      {lead ? <Lead suggested={suggested} text={lead.text} at={lead.at} now={now} /> : null}
      <Answer item={item} detail={detail} now={now} />
      {asks.map((ask) => (
        <Pressable
          key={ask.id}
          style={styles.activityRow}
          accessibilityRole="button"
          onPress={() => {
            openConversation(item, ask.id);
          }}
        >
          <LookMark look="asking" />
          <Text style={[styles.line, styles.name]}>{ask.question}</Text>
          <Caret />
        </Pressable>
      ))}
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
      {workers.rows.length ? (
        <Section name="Workers" count={workers.count}>
          {workers.rows.map((worker) => (
            <Pressable
              key={worker.id}
              testID={`worker-${worker.id}`}
              accessibilityRole="button"
              onPress={() => {
                onWorker(worker.id);
              }}
              style={styles.row}
            >
              <View style={styles.mark}>
                <LookMark look={worker.look} />
              </View>
              <View style={styles.words}>
                <Text style={styles.line}>{worker.name}</Text>
                <Text style={styles.note}>{worker.meta}</Text>
                {worker.note ? (
                  <Text numberOfLines={2} style={styles.note}>
                    {plain(worker.note)}
                  </Text>
                ) : null}
              </View>
              <Caret />
            </Pressable>
          ))}
        </Section>
      ) : null}
      <Timeline detail={detail} now={now} />
      {files.length ? (
        <Section name="Resources" count={String(files.length)}>
          <View style={styles.resources}>
            {files.map((file) => (
              <Resource key={file.id} file={file} />
            ))}
          </View>
        </Section>
      ) : null}
    </>
  );
};

// WHY: the chat keeps the whole reply. A task's drawer opens on what came of the request.
const Answer = ({ item, detail, now }: { item: TaskItem; detail: DrawerDetail; now: Date }) => {
  const { chat } = useChatSnapshot(item, true);
  const answer = answerOf(detail, chat?.turns ?? []);

  if (!answer) {
    return null;
  }

  return (
    <Section name="Latest reply" count={answer.at === undefined ? "" : whenOf(answer.at, now)}>
      <Details
        testID="drawer-answer"
        renderSummary={(open) =>
          open ? (
            <Text style={styles.note}>Show less</Text>
          ) : (
            <Host matchContents={{ vertical: true }} pointerEvents="none">
              <Markdown inline lines={drawer.answer.lines}>
                {answer.text}
              </Markdown>
            </Host>
          )
        }
      >
        <Report text={answer.text} />
      </Details>
    </Section>
  );
};

const Timeline = ({ detail, now }: { detail: DrawerDetail; now: Date }) => {
  const [all, setAll] = useState(false);
  const { count, rows } = timelineOf(detail, now);
  const shown = all ? rows : rows.slice(0, drawer.updates.shown);

  if (!rows.length) {
    return null;
  }

  return (
    <Section name="Activity" count={count}>
      {shown.map((row, i) => (
        <Line
          key={row.id}
          mark={row.current ? <LookMark look="running" /> : <Dot yours={row.yours} />}
          join={i < shown.length - 1 ? "dot" : undefined}
        >
          <Details
            testID={`update-${row.id}`}
            renderSummary={(open) => <Said row={row} open={open} />}
          >
            {row.text ? <Report text={row.text} /> : null}
            {row.rows.length ? (
              <View testID="drawer-activity-steps" style={styles.block}>
                {row.rows.map((step) => (
                  <Step key={step.id} row={step} />
                ))}
              </View>
            ) : null}
          </Details>
        </Line>
      ))}
      {rows.length > drawer.updates.shown ? (
        <Pressable
          accessibilityRole="button"
          testID="drawer-updates"
          hitSlop={space[2]}
          onPress={() => {
            setAll(!all);
          }}
        >
          <Text style={styles.note}>{all ? "Show fewer" : `Show all ${rows.length}`}</Text>
        </Pressable>
      ) : null}
    </Section>
  );
};

const Said = ({ row, open }: { row: TimelineRow; open: boolean }) => (
  <>
    {open && row.text ? null : (
      <Text numberOfLines={2} style={styles.line}>
        {plain(row.text || (row.rows[0]?.text ?? ""))}
      </Text>
    )}
    <Text style={styles.note}>{row.note}</Text>
  </>
);

const Fold = ({
  children,
  lines,
  style,
}: {
  children: ReactNode;
  lines: number;
  style: TextStyle;
}) => {
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <Text
        selectable
        style={style}
        numberOfLines={long && !expanded ? lines : undefined}
        onTextLayout={({ nativeEvent }) => {
          if (!long && nativeEvent.lines.length > lines) {
            setLong(true);
          }
        }}
      >
        {children}
      </Text>
      {long && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          hitSlop={space[1]}
          onPress={() => {
            setExpanded(!expanded);
          }}
        >
          <Text style={[styles.note, styles.updated]}>{expanded ? "Show less" : "Show more"}</Text>
        </Pressable>
      )}
    </>
  );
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
      <Fold lines={4} style={styles.leadText} key={text}>
        {spansOf(text).map((span, i) => (
          <Text key={i} style={span.look && SPANS[span.look]}>
            {span.text}
          </Text>
        ))}
      </Fold>
    ) : null}
    <Text
      style={[styles.note, styles.updated]}
    >{`${suggested ? "Noticed" : "Updated"} ${whenOf(at, now)}`}</Text>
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

const Report = ({ text }: { text: string }) => (
  <Host matchContents={{ vertical: true }}>
    <Markdown selectable>{text}</Markdown>
  </Host>
);

const Caret = () => (
  <Glyph name="chevron.right" size={metrics.symbol.mark} color={theme.tertiary} />
);

type Worker = ReturnType<typeof workersOf>["rows"][number];

export const WorkerBody = ({
  worker,
  item,
  end,
}: {
  worker: Worker;
  item: TaskItem;
  end: string | undefined;
}) => {
  const { chat } = useChatSnapshot(item, end !== undefined);

  const replies = repliesAfter(chat?.turns ?? [], end);

  const messages = worker.steps.filter((step) => step.kind === "say" && step.text !== worker.note);

  return (
    <>
      <View style={styles.row}>
        <LookMark look={worker.look} />
        <Text style={styles.note}>
          {[
            { running: "Working", paused: "Stopped", failed: "Failed", done: "Done" }[worker.look],
            worker.meta,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
      {replies.length ? (
        <Details
          testID="worker-replies"
          renderSummary={() => (
            <Text style={styles.line}>
              {replies.length} later {replies.length === 1 ? "reply" : "replies"} in chat
            </Text>
          )}
        >
          {replies.map((reply, i) => (
            <View key={reply.id ?? i} style={styles.section}>
              <Text style={styles.note}>{reply.at !== undefined && timeOfDay(reply.at)}</Text>
              <Report text={reply.text} />
            </View>
          ))}
          <Pressable
            style={styles.row}
            accessibilityRole="button"
            onPress={() => {
              openConversation(item);
            }}
          >
            <Text style={styles.note}>Open conversation</Text>
            <Caret />
          </Pressable>
        </Details>
      ) : null}
      {worker.note ? (
        <View style={styles.lead}>
          <Report text={worker.note} />
          {worker.note.endsWith("…") ? <Text style={styles.note}>Saved excerpt</Text> : null}
        </View>
      ) : null}
      <Activity worker={worker} />
      {messages.length ? (
        <View style={styles.section}>
          <Details
            testID="worker-messages"
            renderSummary={() => (
              <Text style={styles.sectionName}>Earlier worker messages ({messages.length})</Text>
            )}
          >
            {messages.map((message, i) => (
              <View key={message.id ?? i} style={styles.lead}>
                <Report text={message.text} />
                <Text style={styles.note}>{timeOfDay(message.at)}</Text>
              </View>
            ))}
          </Details>
        </View>
      ) : null}
    </>
  );
};

const OPERATION_ICON = {
  run: "apple.terminal",
  read: "doc.text",
  search: "magnifyingglass",
  web: "globe",
  edit: "pencil",
  plan: "checklist",
  tool: "wrench",
  agent: "person",
  say: "text.bubble",
  think: "ellipsis",
} as const;

const Step = ({ row }: { row: ReturnType<typeof activityRow> }) => {
  const { detail = "", result = "" } = row;
  // WHY: Codex sends a command with no description, so the command is all there is to show.
  const bare = row.kind === "run" && !detail;

  const elapsed = row.end === undefined ? 0 : Date.parse(row.end) - Date.parse(row.at);

  const heading = (open: boolean) => (
    <View style={styles.operation}>
      <Glyph
        name={OPERATION_ICON[row.kind]}
        size={metrics.symbol.small}
        color={row.failed ? theme.danger : theme.secondary}
      />
      <View style={styles.words}>
        <Text
          numberOfLines={open ? undefined : 2}
          style={[bare ? styles.command : styles.line, row.failed && styles.failed]}
        >
          {row.text}
        </Text>
        <Text style={[styles.note, row.failed && styles.failed]}>
          {[
            row.tool,
            timeOfDay(row.at),
            elapsed > 0 ? took(elapsed) : "",
            row.failed ? "Failed" : row.preview,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
    </View>
  );

  return (
    <Details
      testID={`step-${row.id}`}
      expandable={bare || !!detail || !!result}
      renderSummary={heading}
    >
      {detail ? (
        <>
          <Text style={styles.sectionName}>{row.kind === "run" ? "Command" : "Details"}</Text>
          <Text selectable style={styles.mono}>
            {detail}
          </Text>
        </>
      ) : null}
      {result ? (
        <>
          <Text style={styles.sectionName}>Output</Text>
          <Text selectable style={[styles.mono, row.failed && styles.failed]}>
            {result}
          </Text>
        </>
      ) : null}
    </Details>
  );
};

const Activity = ({ worker }: { worker: Worker }) => {
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? Infinity : drawer.activity.shown;
  const { count, rows, earlier } = operationsOf(worker.steps, worker.look === "running", shown);
  const title = "Worker activity";

  if (!rows.length) {
    return null;
  }

  return (
    <View style={styles.activity}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${count}`}
        testID="drawer-activity"
        onPress={() => {
          setExpanded(false);
          setOpen(!open);
        }}
        style={styles.activityRow}
      >
        <Glyph name="apple.terminal" size={metrics.symbol.small} color={theme.secondary} />
        <Text style={[styles.sectionName, styles.name]}>{title}</Text>
        <Text style={styles.note}>{count}</Text>
        <Glyph
          name={open ? "chevron.up" : "chevron.down"}
          size={metrics.symbol.mark}
          color={theme.tertiary}
        />
      </Pressable>
      {open ? (
        <View testID="drawer-activity-steps" style={styles.block}>
          {rows.map((row) => (
            <Step key={row.id} row={row} />
          ))}
          {earlier || expanded ? (
            <Pressable
              accessibilityRole="button"
              testID="drawer-earlier"
              hitSlop={space[2]}
              onPress={() => {
                setExpanded(!expanded);
              }}
            >
              <Text style={styles.mono}>
                {expanded ? "Show fewer" : `Show all ${rows.length + earlier} actions`}
              </Text>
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
  name: { flex: 1 },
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
  operation: { flexDirection: "row", gap: space[2], alignItems: "center" },
  mono: { ...textOf("code"), fontFamily: MONO, color: theme.secondary },
  command: { ...textOf("code"), fontFamily: MONO, color: theme.text },
});
