import { Column, Spacer } from "@expo/ui";
import type { TextInputRef } from "@expo/ui";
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
import type { ReactNode, RefObject } from "react";

import { Lines } from "@/components/chat/lines";
import { Orb } from "@/components/chat/orb";
import type { Channel } from "@/live/channels";
import type { Line, Posted } from "@/live/general";
import { mask, metrics } from "@/ui/tokens";

const { chat } = metrics;
const FILLS = frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" });

export const General = ({
  lines,
  width,
  dock,
  field,
  onOpen,
  onRetry,
  children,
}: {
  lines: Line[];
  width: number;
  dock: number;
  field: RefObject<TextInputRef | null>;
  onOpen: (channel: Channel) => void;
  onRetry: (sent: Posted) => void;
  children: ReactNode;
}) => (
  <ZStack alignment="top" modifiers={[FILLS]}>
    <Mask alignment="top" modifiers={[FILLS]}>
      <ScrollView
        showsIndicators={false}
        modifiers={[
          scrollClipDisabled(),
          scrollDismissesKeyboard("immediately"),
          defaultScrollAnchor("bottom"),
          accessibilityIdentifier("thread-messages"),
          FILLS,
        ]}
      >
        <Column
          alignment="start"
          spacing={chat.gap}
          modifiers={[
            padding({ top: chat.head, bottom: dock, leading: chat.gutter, trailing: chat.gutter }),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            contentShape(shapes.rectangle()),
            onTapGesture(() => field.current?.blur()),
          ]}
        >
          <Lines lines={lines} width={width} onOpen={onOpen} onRetry={onRetry} />
        </Column>
      </ScrollView>
      <Mask.Content>
        <Column alignment="center" spacing={0} modifiers={[FILLS]}>
          <Fade colors={mask.chat.head} height={chat.head} />
          <Rectangle
            modifiers={[
              frame({ maxWidth: Infinity, maxHeight: Infinity }),
              foregroundStyle(mask.shown),
            ]}
          />
          <Fade colors={mask.chat.foot} height={dock} />
        </Column>
      </Mask.Content>
    </Mask>
    <Orb />
    <Column alignment="center" spacing={0} modifiers={[FILLS]}>
      <Spacer flexible />
      {children}
    </Column>
  </ZStack>
);

const Fade = ({ colors, height }: { colors: readonly string[]; height: number }) => (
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
