import { Column } from "@expo/ui";
import { Mask, Rectangle, ScrollView, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  contentShape,
  defaultScrollAnchor,
  foregroundStyle,
  frame,
  onTapGesture,
  padding,
  scrollClipDisabled,
  scrollDismissesKeyboard,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { ReactNode } from "react";

import { useField } from "@/components/tasks/pages";
import { Failure, UNREACHED } from "@/components/tasks/parts";
import { Composer } from "@/components/thread/composer";
import { Asked, Said, Sending, Stamp, Swiped, askKey } from "@/components/thread/messages";
import { WorkLine } from "@/components/thread/work-line";
import type { Thread as Read } from "@/hooks/use-thread";
import { workOf } from "@/live/channels";
import type { Channel } from "@/live/channels";
import type { ReplyTarget } from "@/live/tasks";
import { threadOf } from "@/live/thread";
import { useBleed } from "@/screens/tab-page";
import { Text } from "@/ui/text";
import { gaps, gutters, mask, metrics, space } from "@/ui/tokens";

const { field, workLine, fade, quote } = metrics.thread;

export const Thread = ({
  channel,
  thread,
  foot,
  head = 0,
  onDrawer,
}: {
  channel: Channel;
  thread: Read;
  foot: number;
  head?: number;
  onDrawer?: (() => void) | undefined;
}) => {
  const input = useField();
  const [replying, setReplying] = useState<ReplyTarget | null>(null);
  const { detail, pending } = thread;
  const work = detail ? workOf(detail) : null;

  const strip = replying ? quote.room : 0;
  const dock = field.height + (work ? workLine.height + workLine.above : 0) + strip;

  return (
    <ZStack
      alignment="bottom"
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "bottom" })]}
    >
      <Faded head={head} foot={foot + strip}>
        <ScrollView
          showsIndicators={false}
          modifiers={[
            scrollClipDisabled(),
            scrollDismissesKeyboard("immediately"),
            defaultScrollAnchor("bottom"),
            accessibilityIdentifier("thread-messages"),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
          ]}
        >
          <Column
            alignment="start"
            spacing={gaps.thread}
            modifiers={[
              padding({ top: head || space[5], bottom: foot + dock + metrics.dock.cover }),
              frame({ maxWidth: Infinity }),
              contentShape(shapes.rectangle()),
              onTapGesture(() => input.current?.blur()),
            ]}
          >
            <Messages thread={thread} onDrawer={onDrawer} onReply={setReplying} />
          </Column>
        </ScrollView>
      </Faded>
      <Column
        alignment="start"
        spacing={workLine.above}
        modifiers={[frame({ maxWidth: Infinity })]}
      >
        <Failure
          text={thread.failed}
          modifiers={[padding({ leading: gutters.thread, trailing: gutters.thread })]}
        />
        {work ? (
          <Column alignment="start" spacing={0} modifiers={[padding({ leading: gutters.dock })]}>
            <WorkLine {...work} onPress={onDrawer} />
          </Column>
        ) : null}
        <Composer
          key={channel.id}
          input={input}
          draft={`thread:${channel.session}`}
          placeholder="Add a reply"
          idle={
            channel.live?.running === true && !pending.some((sent) => !sent.failed)
              ? { label: "Stop", testID: "thread-stop", onPress: thread.stop }
              : undefined
          }
          foot={foot}
          quote={replying ?? undefined}
          onUnquote={() => {
            setReplying(null);
          }}
          onSend={(text, media) => {
            thread.send(text, media, replying ?? undefined);
            setReplying(null);
          }}
        />
      </Column>
    </ZStack>
  );
};

const Messages = ({
  thread,
  onDrawer,
  onReply,
}: {
  thread: Read;
  onDrawer: (() => void) | undefined;
  onReply: (quote: ReplyTarget) => void;
}) => {
  const { chat, pending } = thread;

  return (
    <>
      {thread.offline ? <Unread text={UNREACHED} /> : null}
      {chat?.total === 0 && !pending.length ? <Unread text="Nothing here yet" /> : null}
      {threadOf(chat, pending).map((entry) => {
        if (entry.kind === "stamp") {
          return <Stamp key={entry.key} at={entry.at} />;
        }

        return entry.kind === "ask" ? (
          <Asked
            key={askKey(entry)}
            asked={entry}
            onAnswer={thread.answer}
            onReply={onReply}
            onDismiss={thread.dismiss}
            onRetry={thread.retry}
          />
        ) : (
          <Swiped key={entry.key} turn={entry.turn} onReply={onReply}>
            <Said turn={entry.turn} onDrawer={onDrawer} />
          </Swiped>
        );
      })}
      {pending.map((sent) =>
        sent.settles ? null : (
          <Sending
            key={sent.key}
            sent={sent}
            onRetry={() => {
              thread.retry(sent);
            }}
          />
        ),
      )}
    </>
  );
};

const Unread = ({ text }: { text: string }) => (
  <Text
    variant="detail"
    tone="tertiary"
    modifiers={[padding({ top: space[10] }), frame({ maxWidth: Infinity })]}
  >
    {text}
  </Text>
);

const Faded = ({ head, foot, children }: { head: number; foot: number; children: ReactNode }) => {
  const under = fade.foot.height - metrics.dock.foot + foot;
  const bleed = useBleed();

  return (
    <Mask
      alignment="top"
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      {children}
      <Mask.Content>
        <Column
          alignment="center"
          spacing={0}
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity }),
            padding({ leading: -bleed.leading, trailing: -bleed.trailing }),
          ]}
        >
          {head ? (
            <>
              <Fade height={head * fade.head.turn} colors={mask.thread.head} />
              <Fade
                height={head * (1 - fade.head.turn)}
                colors={[mask.thread.head[1], mask.shown]}
              />
            </>
          ) : null}
          <Rectangle
            modifiers={[
              frame({ maxWidth: Infinity, maxHeight: Infinity }),
              foregroundStyle(mask.shown),
            ]}
          />
          <Fade height={under * (1 - fade.foot.turn)} colors={[mask.shown, mask.thread.foot[1]]} />
          <Fade
            height={under * fade.foot.turn}
            colors={[mask.thread.foot[1], mask.thread.foot[0]]}
          />
        </Column>
      </Mask.Content>
    </Mask>
  );
};

const Fade = ({ height, colors }: { height: number; colors: readonly [string, string] }) => (
  <Rectangle
    modifiers={[
      frame({ height }),
      frame({ maxWidth: Infinity }),
      foregroundStyle({
        type: "linearGradient",
        colors: [...colors],
        startPoint: { x: 0.5, y: 0 },
        endPoint: { x: 0.5, y: 1 },
      }),
    ]}
  />
);
