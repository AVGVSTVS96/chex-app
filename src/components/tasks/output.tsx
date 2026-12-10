import { Column } from "@expo/ui";
import { frame, padding } from "@expo/ui/swift-ui/modifiers";

import { Text } from "@/ui/text";
import { space } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

export const Output = ({ lines, wraps, tone }: { lines: string[]; wraps: number; tone: Tone }) => (
  <Column alignment="start" spacing={0} modifiers={[padding({ top: space[1] })]}>
    {lines.map((line, i) => (
      <Text
        key={i}
        numberOfLines={wraps}
        variant="code"
        tone={tone}
        modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
      >
        {line}
      </Text>
    ))}
  </Column>
);
