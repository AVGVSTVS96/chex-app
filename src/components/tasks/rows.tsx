import {
  background,
  clipShape,
  fixedSize,
  monospacedDigit,
  padding,
} from "@expo/ui/swift-ui/modifiers";

import { inkOf, tintOf, washOf } from "@/components/tasks/mark";
import type { MarkState } from "@/components/tasks/mark";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { space } from "@/ui/tokens";

export const Meta = ({ text }: { text: string }) => (
  <Text
    numberOfLines={1}
    variant="caption"
    tone="tertiary"
    modifiers={[fixedSize({ horizontal: true, vertical: false })]}
  >
    {text}
  </Text>
);

export const Count = ({ count, mark }: { count: number; mark: MarkState }) => {
  const look = tintOf(mark);

  return (
    <Text
      variant="caption"
      weight="medium"
      tone={look ? inkOf(look) : "tertiary"}
      modifiers={[
        monospacedDigit(),
        padding({ leading: space[2], trailing: space[2], top: space[0.5], bottom: space[0.5] }),
        ...(look ? [background(theme[washOf(look)])] : []),
        clipShape("capsule"),
        fixedSize({ horizontal: true, vertical: false }),
      ]}
    >
      {String(count)}
    </Text>
  );
};
