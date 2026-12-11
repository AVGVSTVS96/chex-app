import { fixedSize } from "@expo/ui/swift-ui/modifiers";

import { Text } from "@/ui/text";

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
