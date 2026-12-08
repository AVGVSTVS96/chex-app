import { Column, Icon, RNHostView, Row, Spacer, TextInput } from "@expo/ui";
import type { TextInputRef } from "@expo/ui";
import { ScrollView } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  defaultScrollAnchor,
  foregroundStyle,
  frame,
  layoutPriority,
  onTapGesture,
  padding,
  scrollClipDisabled,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useContext, useEffect, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { AddMedia } from "@/components/media/add-media";
import { Waiting } from "@/components/media/waiting";
import { Header, PageBar } from "@/components/tasks/bar";
import { Mark } from "@/components/tasks/mark";
import { Typing, useField } from "@/components/tasks/pages";
import { Failure, Faded, SectionHead } from "@/components/tasks/parts";
import { Said, SaidLine, Sent } from "@/components/tasks/said";
import { TraceLine } from "@/components/tasks/trace";
import { useDraft } from "@/hooks/use-draft";
import type { Sending } from "@/live/chat";
import { PLACES, placeOf } from "@/live/inbox";
import { MOST } from "@/live/media";
import type { Picked } from "@/live/media";
import { STATE_WORDS, taskTime } from "@/live/tasks";
import type { Chat, Task, TaskRow } from "@/live/tasks";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { labelOf, metrics, radius, space } from "@/ui/tokens";

export const Messages = ({
  thread,
  chat,
  onOpen,
}: {
  thread: TaskRow;
  chat: Chat;
  onOpen: () => void;
}) => {
  const last = chat.turns.slice(-2);

  return (
    <Column alignment="start" spacing={0}>
      <Column
        alignment="start"
        spacing={0}
        onPress={onOpen}
        modifiers={[
          frame({ maxWidth: Infinity, alignment: "leading" }),
          contentShape(shapes.rectangle()),
          accessibilityLabel(`${thread.place || thread.name}. Opens its messages`),
        ]}
      >
        <SectionHead
          title={
            !thread.place || thread.place === thread.name
              ? "Messages"
              : `Messages · ${thread.place}`
          }
          count={chat.total || undefined}
          opens
        />
        {last.map((turn, i) => (
          <SaidLine
            key={i}
            turn={turn}
            named={turn.from !== last[i - 1]?.from}
            lines={i === last.length - 1 ? 3 : 2}
          />
        ))}
      </Column>
    </Column>
  );
};

export const ThreadPage = ({
  thread,
  beside = false,
  chat,
  pending,
  focus,
  foot = 0,
  onOpen,
  onSteps,
  onSend,
  onRetry,
  onStop,
  onTalk,
  failed,
}: {
  thread: TaskRow | Task;
  beside?: boolean;
  chat: Chat | undefined;
  pending: Sending[];
  focus: boolean;
  foot?: number;
  onOpen: (thread: TaskRow) => void;
  onSteps: () => void;
  onSend: (text: string, media: Picked[]) => void;
  onRetry: (sent: Sending) => void;
  onStop: () => void;
  onTalk?: (() => void) | undefined;
  failed?: string | undefined;
}) => {
  const field = useField();
  const place = PLACES[placeOf(thread.app)];
  const { running } = thread;
  const title = thread.place || thread.name;
  const turns = chat?.turns ?? [];
  const first = (chat?.total ?? 0) - turns.length;

  const doing =
    "steps" in thread ? thread.steps.find((step) => step.kind !== "say")?.text : undefined;

  return (
    <Column
      alignment="center"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      <ThreadHead thread={thread} beside={beside} chat={chat} onOpen={onOpen} onTalk={onTalk} />
      <Faded>
        <ScrollView
          showsIndicators={false}
          modifiers={[
            scrollClipDisabled(),
            defaultScrollAnchor("bottom"),
            accessibilityIdentifier("thread-messages"),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
          ]}
        >
          <Column
            alignment="start"
            spacing={space[5]}
            modifiers={[
              padding({ top: space[5], bottom: space[5] }),
              contentShape(shapes.rectangle()),
              onTapGesture(() => field.current?.blur()),
            ]}
          >
            {first > 0 ? (
              <Text variant="caption" tone="tertiary" modifiers={[frame({ maxWidth: Infinity })]}>
                {`Earlier messages are in ${place}`}
              </Text>
            ) : null}
            {chat && !turns.length && !pending.length ? (
              <Text
                variant="detail"
                tone="tertiary"
                modifiers={[padding({ top: space[10] }), frame({ maxWidth: Infinity })]}
              >
                Nothing said here yet
              </Text>
            ) : null}
            {turns.map((turn, i) => (
              <Said key={first + i} turn={turn} />
            ))}
            {pending.map((sent) => (
              <Sent
                key={sent.key}
                sent={sent}
                onRetry={() => {
                  onRetry(sent);
                }}
              />
            ))}
          </Column>
        </ScrollView>
      </Faded>
      {running ? (
        <TraceLine
          lead={<Mark state="working" />}
          text={doing ?? "Working"}
          time={taskTime(thread)}
          chevron="chevron.right"
          after={
            <Text variant="detail" tone="secondary">
              Steps
            </Text>
          }
          onPress={onSteps}
          label={`Working: ${doing ?? ""}. Shows its steps`}
        />
      ) : null}
      <Failure
        text={failed}
        modifiers={[
          padding({ leading: metrics.list.inset, trailing: metrics.list.inset, top: space[2] }),
        ]}
      />
      {chat?.sends === true ? (
        <Composer
          key={thread.id}
          field={field}
          draft={`thread:${thread.id}`}
          title={title}
          working={running && !pending.some((sent) => !sent.failed)}
          focus={focus}
          foot={foot}
          onSend={onSend}
          onStop={onStop}
        />
      ) : (
        <Spacer modifiers={[frame({ height: Math.max(space[4], foot) })]} />
      )}
    </Column>
  );
};

const ThreadHead = ({
  thread,
  beside,
  chat,
  onOpen,
  onTalk,
}: {
  thread: TaskRow | Task;
  beside: boolean;
  chat: Chat | undefined;
  onOpen: (thread: TaskRow) => void;
  onTalk: (() => void) | undefined;
}) => {
  if (beside) {
    return (
      <PageBar
        title="Messages"
        subtitle={chat === undefined || chat.total === 0 ? undefined : String(chat.total)}
      />
    );
  }

  const heading = !thread.place || thread.place === thread.name ? "Messages" : thread.place;

  return (
    <Header
      title={heading}
      call={onTalk ? { about: heading, onPress: onTalk } : undefined}
      subtitle={
        thread.running
          ? `working for ${taskTime(thread)}`
          : `${STATE_WORDS[thread.state === "working" ? "idle" : thread.state]} · ${taskTime(thread)}`
      }
      door={
        thread.link === undefined || thread.link === ""
          ? undefined
          : {
              place: placeOf(thread.app),
              onPress: () => {
                onOpen(thread);
              },
            }
      }
    />
  );
};

export const Composer = ({
  field: input,
  draft,
  title,
  working,
  focus,
  foot,
  onSend,
  onStop,
}: {
  field: RefObject<TextInputRef | null>;
  draft: string;
  title: string;
  working: boolean;
  focus: boolean;
  foot: number;
  onSend: (text: string, media: Picked[]) => void;
  onStop: () => void;
}) => {
  const { first, keep } = useDraft(draft);
  const [text, setText] = useState(first);
  const [media, setMedia] = useState<Picked[]>([]);
  const [typing, setTyping] = useState(false);
  const typingHere = useContext(Typing);
  useEffect(() => {
    const wait = focus ? setTimeout(() => input.current?.focus(), 350) : undefined;

    return () => {
      clearTimeout(wait);
    };
  }, [focus]);
  const words = text.trim();
  const stops = working && !text && !media.length;
  const lit = stops || !!words || !!media.length;

  const send = () => {
    if (stops) {
      onStop();

      return;
    }

    if (!words && !media.length) {
      return;
    }

    onSend(words, media);
    setMedia([]);
    setText("");
    keep("");
    input.current?.clear();
  };

  return (
    <Row
      alignment="end"
      spacing={space[2]}
      modifiers={[
        padding({
          leading: space[4],
          trailing: space[4],
          top: space[2],
          bottom: typing ? space[2] : Math.max(space[4], foot),
        }),
        frame({ maxWidth: Infinity }),
      ]}
    >
      <AddMedia
        testID="thread-add"
        label="Add a photo or video"
        most={MOST - media.length}
        sends={false}
        onChoose={() => {
          input.current?.blur();
        }}
        onAdd={(more) => {
          setMedia((now) => [...now, ...more].slice(0, MOST));
        }}
      >
        <Row
          alignment="center"
          spacing={0}
          modifiers={[
            frame({ width: metrics.field, height: metrics.field }),
            background(theme.surface),
            clipShape("circle"),
            contentShape(shapes.circle()),
          ]}
        >
          <Icon name="plus" size={metrics.symbol.row} color={theme.text} />
        </Row>
      </AddMedia>
      <Column
        alignment="start"
        spacing={space[3]}
        modifiers={[
          padding({
            leading: media.length ? space[2] : space[5],
            trailing: space[5],
            top: media.length ? space[2] : space[4],
            bottom: space[4],
          }),
          frame({ minHeight: metrics.field }),
          frame({ maxWidth: Infinity }),
          background(theme.surface),
          clipShape("roundedRectangle", radius.field),
        ]}
      >
        {media.length ? (
          <RNHostView matchContents={{ vertical: true }}>
            <Waiting
              media={media}
              onRemove={(at) => {
                setMedia((now) => now.filter((_, i) => i !== at));
              }}
            />
          </RNHostView>
        ) : null}
        <TextInput
          ref={input}
          multiline
          defaultValue={first}
          placeholder={`Message ${title}`}
          placeholderTextColor={theme.tertiary}
          cursorColor={theme.accent}
          onChangeText={(now) => {
            setText(now);
            keep(now);
          }}
          onFocus={() => {
            setTyping(true);
            typingHere?.(true);
          }}
          onBlur={() => {
            setTyping(false);
            typingHere?.(false);
          }}
          textStyle={labelOf("body")}
          testID="thread-input"
          modifiers={[
            foregroundStyle(theme.text),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            ...(media.length ? [padding({ leading: space[3] })] : []),
          ]}
        />
      </Column>
      <Row
        alignment="center"
        spacing={0}
        onPress={send}
        testID="thread-send"
        modifiers={[
          frame({ width: metrics.field, height: metrics.field }),
          background(lit ? theme.prominent : theme.surface),
          clipShape("circle"),
          contentShape(shapes.circle()),
          accessibilityLabel(stops ? "Stop" : "Send"),
        ]}
      >
        <Icon
          name={stops ? "stop.fill" : "arrow.up"}
          size={stops ? 14 : 18}
          color={lit ? theme.onProminent : theme.tertiary}
        />
      </Row>
    </Row>
  );
};

export const Foot = ({
  foot,
  whole = false,
  children,
}: {
  foot: number;
  whole?: boolean;
  children: ReactNode;
}) => (
  <Row
    alignment="center"
    spacing={space[2]}
    modifiers={[
      padding({
        leading: space[4],
        trailing: space[4],
        top: space[2],
        bottom: Math.max(space[4], foot),
      }),
      frame({ maxWidth: Infinity }),
      ...(whole ? [layoutPriority(1)] : []),
    ]}
  >
    {children}
  </Row>
);

export const WriteField = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Row
    alignment="center"
    spacing={0}
    onPress={onPress}
    testID="thread-write"
    modifiers={[
      padding({ leading: space[5], trailing: space[5] }),
      frame({ height: metrics.field }),
      frame({ maxWidth: Infinity }),
      background(theme.surface),
      clipShape("roundedRectangle", radius.field),
      contentShape(shapes.rectangle()),
      accessibilityLabel(`Message ${title}`),
    ]}
  >
    <Text tone="tertiary">{`Message ${title}`}</Text>
    <Spacer flexible />
  </Row>
);
