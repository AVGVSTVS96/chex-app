import { Row } from "@expo/ui";
import { Capsule } from "@expo/ui/swift-ui";
import { foregroundStyle, frame } from "@expo/ui/swift-ui/modifiers";

import type { Quote } from "@/live/tasks";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics } from "@/ui/tokens";

const { quote: look } = metrics.thread;

export const Quoted = ({ quote }: { quote: Quote }) => (
  <Row alignment="center" spacing={look.gap}>
    <Capsule
      modifiers={[frame({ width: look.bar, height: look.line }), foregroundStyle(theme.tertiary)]}
    />
    <Text numberOfLines={1} variant="note" tone="secondary">
      {quote.text}
    </Text>
  </Row>
);
