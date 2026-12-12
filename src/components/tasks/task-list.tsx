import { Column, Icon, Row, ScrollView, TextInput } from "@expo/ui";
import { HStack, Mask, ProgressView, Rectangle } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  disabled,
  fixedSize,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  monospacedDigit,
  padding,
  scrollClipDisabled,
  scrollDismissesKeyboard,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { Markdown } from "@/components/markdown";
import { useField } from "@/components/tasks/pages";
import { Empty, Failure, Loading, UNREACHED } from "@/components/tasks/parts";
import { Meta } from "@/components/tasks/rows";
import { failure } from "@/hooks/use-failures";
import type { Sign as SignState } from "@/live/channels";
import { newKey } from "@/live/chat";
import { tasksOf } from "@/live/task-list";
import type { TaskItem, TaskLine } from "@/live/task-list";
import { clock } from "@/live/tasks";
import { motion } from "@/motion";
import { useOnCover } from "@/screens/shell";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { gaps, gutters, labelOf, mask, metrics, radius, space, touch } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

import { Press, Sign, Workers } from "../../../modules/rows";

const { tasks: look } = metrics;

export const TaskList = ({
  items,
  failed,
  selected,
  alone,
  foot: rest,
  onOpen,
  onStart,
}: {
  items: TaskItem[] | undefined;
  failed: boolean;
  selected: TaskItem["id"] | null;
  alone: boolean;
  foot: number;
  onOpen: (item: TaskItem) => void;
  onStart: (prompt: string, key: string) => Promise<void>;
}) => {
  const [typing, setTyping] = useState(false);
  const foot = typing ? metrics.dock.lift : rest;
  const side = alone ? gutters.alone : 0;

  return (
    <Column
      alignment="center"
      spacing={0}
      modifiers={[
        padding({ leading: side, trailing: side }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
      ]}
    >
      {items ? (
        <Rows items={items} selected={selected} onOpen={onOpen} />
      ) : (
        <Column
          alignment="center"
          spacing={0}
          modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
        >
          {failed ? <Empty text={UNREACHED} /> : <Loading />}
        </Column>
      )}
      <NewTask foot={foot} onTyping={setTyping} onStart={onStart} />
    </Column>
  );
};

const Rows = ({
  items,
  selected,
  onOpen,
}: {
  items: TaskItem[];
  selected: TaskItem["id"] | null;
  onOpen: (item: TaskItem) => void;
}) => {
  const cover = useOnCover();
  const { now, earlier } = tasksOf(items);

  const rows = (lines: TaskLine[]) =>
    lines.map((line) => (
      <TaskRow
        key={line.item.id}
        line={line}
        selected={line.item.id === selected}
        onOpen={() => {
          onOpen(line.item);
        }}
      />
    ));

  return (
    <Faded>
      <ScrollView
        showsIndicators={false}
        modifiers={[
          scrollClipDisabled(),
          scrollDismissesKeyboard("immediately"),
          frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
        ]}
      >
        <Column
          alignment="start"
          spacing={gaps.rows}
          modifiers={[
            padding({
              top: look.top[cover ? "cover" : "open"],
              leading: space[2],
              trailing: space[2],
              bottom: look.end,
            }),
            frame({ maxWidth: Infinity, alignment: "top" }),
          ]}
        >
          {rows(now)}
          {now.length && earlier.length ? (
            <Text
              variant="caption"
              tone="secondary"
              modifiers={[
                padding({
                  top: look.earlier.top,
                  bottom: look.earlier.bottom,
                  leading: look.row.side,
                  trailing: look.row.side,
                }),
              ]}
            >
              Earlier
            </Text>
          ) : null}
          {rows(earlier)}
          {now.length || earlier.length ? null : <Empty text="No tasks yet" />}
        </Column>
      </ScrollView>
    </Faded>
  );
};

const band = (colors: string[], height: number) => (
  <Rectangle
    modifiers={[
      frame({ height }),
      frame({ maxWidth: Infinity }),
      foregroundStyle({
        type: "linearGradient",
        colors,
        startPoint: { x: 0.5, y: 0 },
        endPoint: { x: 0.5, y: 1 },
      }),
    ]}
  />
);

// WHY: rows fade out under the top edge and are gone before they reach the field, which stays clear of them down to the foot.
const Faded = ({ children }: { children: ReactNode }) => (
  <Mask
    alignment="top"
    modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
  >
    {children}
    <Mask.Content>
      <Column
        alignment="center"
        spacing={0}
        modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}
      >
        {band([mask.hidden, mask.shown], look.fade.top)}
        <Rectangle
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity }),
            foregroundStyle(mask.shown),
          ]}
        />
        {band([mask.shown, mask.faint], look.fade.clear)}
        {band([mask.faint, mask.hidden], look.fade.faint)}
        {band([mask.hidden, mask.hidden], look.fade.solid)}
      </Column>
    </Mask.Content>
  </Mask>
);

const TaskRow = ({
  line,
  selected,
  onOpen,
}: {
  line: TaskLine;
  selected: boolean;
  onOpen: () => void;
}) => {
  const { name, sign, word, preview, workers } = line;

  return (
    <Press
      scale={motion.press.row.scale}
      duration={motion.press.row.duration}
      onPress={onOpen}
      modifiers={[accessibilityLabel(`${name}, ${word}. Opens it`)]}
    >
      <Row
        alignment="start"
        spacing={look.row.gap}
        modifiers={[
          padding({
            top: look.row.top,
            leading: look.row.side,
            trailing: look.row.side,
            bottom: look.row.bottom,
          }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          ...(selected ? [background(theme.surfaceSelected)] : []),
          clipShape("roundedRectangle", radius.row),
          contentShape(shapes.rectangle()),
        ]}
      >
        <TaskSign sign={sign} share={line.share} />
        <Column
          alignment="start"
          spacing={0}
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          <HStack alignment={workers ? "center" : "firstTextBaseline"} spacing={look.row.trailing}>
            <Text
              numberOfLines={1}
              variant="headline"
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              {name}
            </Text>
            <Trailing line={line} />
          </HStack>
          {preview ? (
            <Markdown
              inline
              lines={2}
              variant="detail"
              tone="secondary"
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              {preview}
            </Markdown>
          ) : null}
        </Column>
      </Row>
    </Press>
  );
};

const DISCS: Record<
  Exclude<SignState, "working" | "idle">,
  { glyph: "question" | "bang" | "check"; color: Tone; ink: Tone }
> = {
  needs: { glyph: "question", color: "needs", ink: "onNeeds" },
  failed: { glyph: "bang", color: "danger", ink: "bg" },
  done: { glyph: "check", color: "tertiary", ink: "bg" },
};

const TaskSign = ({ sign, share }: { sign: SignState; share: number }) => {
  const lower = [padding({ top: look.row.sign })];

  if (sign === "working" || sign === "idle") {
    return (
      <Sign
        size={look.sign}
        color={theme[sign === "working" ? "progress" : "secondary"]}
        track={theme.hair}
        share={share}
        core={sign === "working"}
        breath={motion.work.breathe}
        modifiers={lower}
      />
    );
  }

  const { glyph, color, ink } = DISCS[sign];

  return (
    <Sign
      size={look.sign}
      glyph={glyph}
      color={theme[color]}
      ink={theme[ink]}
      breath={motion.work.breathe}
      modifiers={lower}
    />
  );
};

const Trailing = ({ line }: { line: TaskLine }) => {
  const { sign, word, workers } = line;

  if (sign === "needs" || sign === "failed") {
    return (
      <Text
        numberOfLines={1}
        variant="caption"
        tone={sign === "needs" ? "needs" : "danger"}
        modifiers={[fixedSize({ horizontal: true, vertical: false })]}
      >
        {word}
      </Text>
    );
  }

  if (workers) {
    return (
      <HStack alignment="center" spacing={look.workers.gap}>
        <Workers
          count={Math.min(workers, look.workers.most)}
          size={look.workers.dot}
          spacing={look.workers.gap}
          color={theme.progress}
          breath={motion.work.breathe}
        />
        <Text
          numberOfLines={1}
          variant="caption"
          tone="secondary"
          modifiers={[
            monospacedDigit(),
            padding({ leading: look.workers.count }),
            fixedSize({ horizontal: true, vertical: false }),
          ]}
        >
          {String(workers)}
        </Text>
      </HStack>
    );
  }

  if ("subject" in line.item && (sign === "idle" || line.item.status === "dismissed")) {
    return <Meta text={word} />;
  }

  return <Meta text={sign === "working" ? "now" : clock(new Date(line.at))} />;
};

const NewTask = ({
  foot,
  onTyping,
  onStart,
}: {
  foot: number;
  onTyping: (on: boolean) => void;
  onStart: (prompt: string, key: string) => Promise<void>;
}) => {
  const input = useField();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState<string>();
  const [busy, setBusy] = useState(false);
  const sending = useRef<{ prompt: string; key: string }>(undefined);
  const prompt = text.trim();

  const start = async () => {
    if (!prompt || busy) {
      return;
    }

    // WHY: a retry of the same words carries the same key, so chex starts one task, not two.
    const sent = sending.current?.prompt === prompt ? sending.current : { prompt, key: newKey() };
    sending.current = sent;
    setBusy(true);
    setFailed(undefined);

    try {
      await onStart(sent.prompt, sent.key);
      sending.current = undefined;
      setText("");
      input.current?.clear();
      input.current?.blur();
    } catch (error) {
      setFailed(failure("Not started", error));
    }

    setBusy(false);
  };

  return (
    <Column
      alignment="start"
      spacing={space[1]}
      modifiers={[
        padding({ leading: gutters.dock, trailing: gutters.dock, bottom: foot }),
        frame({ maxWidth: Infinity }),
      ]}
    >
      <Failure text={failed} modifiers={[padding({ leading: space[4], trailing: space[4] })]} />
      <Row
        alignment="end"
        spacing={look.field.gap}
        modifiers={[
          padding({
            leading: space[5],
            trailing: look.field.trailing,
            top: look.field.trailing,
            bottom: look.field.trailing,
          }),
          disabled(busy),
          frame({ minHeight: look.field.height }),
          frame({ maxWidth: Infinity }),
          glassEffect({
            glass: { variant: "regular", interactive: false },
            shape: "roundedRectangle",
            cornerRadius: radius.field,
          }),
        ]}
      >
        <TextInput
          ref={input}
          multiline
          placeholder="New task"
          placeholderTextColor={theme.secondary}
          cursorColor={theme.accent}
          onChangeText={setText}
          onFocus={() => {
            onTyping(true);
          }}
          onBlur={() => {
            onTyping(false);
          }}
          textStyle={labelOf("body")}
          testID="new-task-input"
          modifiers={[
            foregroundStyle(theme.text),
            lineLimit(metrics.thread.field.lines),
            frame({ maxWidth: Infinity, minHeight: touch.inner, alignment: "leading" }),
          ]}
        />
        {prompt ? (
          <Row
            alignment="center"
            spacing={0}
            onPress={() => {
              void start();
            }}
            testID="new-task-send"
            modifiers={[
              frame({ width: touch.inner, height: touch.inner }),
              background(theme.prominent),
              clipShape("circle"),
              contentShape(shapes.circle()),
              accessibilityLabel("Start task"),
            ]}
          >
            {busy ? (
              <ProgressView />
            ) : (
              <Icon name="arrow.up" size={metrics.symbol.bar} color={theme.onProminent} />
            )}
          </Row>
        ) : null}
      </Row>
    </Column>
  );
};
