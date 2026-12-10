import { RNHostView, Row } from "@expo/ui";
import { Button, Circle, Rectangle } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  animation,
  buttonStyle,
  contentShape,
  contentTransition,
  disabled,
  foregroundStyle,
  frame,
  glassEffect,
  monospacedDigit,
  opacity,
  padding,
  shapes,
  Animation,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect, useState } from "react";

import { Arc } from "@/components/agent-line";
import { motion } from "@/motion";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, radius } from "@/ui/tokens";

const { workLine } = metrics.thread;
const { swap } = motion.work;
const FADES = [1, 0.6, 0.4];

export const WorkLine = ({
  doing,
  workers,
  onPress,
}: {
  doing: string[];
  workers: number;
  onPress: (() => void) | undefined;
}) => {
  const [turn, setTurn] = useState(0);
  const many = doing.length > 1;
  useEffect(() => {
    if (!many) {
      return;
    }

    const timer = setInterval(() => {
      setTurn((now) => now + 1);
    }, swap.every);

    return () => {
      clearInterval(timer);
    };
  }, [many]);
  const now = doing[turn % doing.length] ?? "";

  return (
    <Button
      {...(onPress && { onPress })}
      testID="thread-work"
      modifiers={[
        buttonStyle("plain"),
        disabled(!onPress),
        accessibilityLabel(workers ? `${now}, ${workers} working` : now),
      ]}
    >
      <Row
        alignment="center"
        spacing={workLine.gap}
        modifiers={[
          padding({ leading: workLine.leading, trailing: workLine.trailing }),
          frame({ height: workLine.height }),
          glassEffect({
            glass: { variant: "regular", interactive: !!onPress },
            shape: "roundedRectangle",
            cornerRadius: radius.card,
          }),
          contentShape(shapes.capsule()),
        ]}
      >
        <RNHostView matchContents>
          <Arc size={workLine.arc} stroke={workLine.stroke} />
        </RNHostView>
        <Text
          numberOfLines={1}
          variant="note"
          modifiers={[
            contentTransition("opacity"),
            animation(Animation.easeInOut({ duration: swap.duration / 1000 }), turn),
          ]}
        >
          {now}
        </Text>
        {workers ? (
          <Row alignment="center" spacing={workLine.dots}>
            <Rectangle
              modifiers={[
                frame(workLine.rule),
                foregroundStyle(theme.hair),
                padding({ trailing: workLine.leading - workLine.dots }),
              ]}
            />
            {FADES.slice(0, workers).map((fade) => (
              <Circle
                key={fade}
                modifiers={[
                  frame({ width: workLine.dot, height: workLine.dot }),
                  foregroundStyle(theme.progress),
                  opacity(fade),
                ]}
              />
            ))}
            <Text
              variant="note"
              tone="secondary"
              modifiers={[monospacedDigit(), padding({ leading: workLine.count })]}
            >
              {String(workers)}
            </Text>
          </Row>
        ) : null}
      </Row>
    </Button>
  );
};
