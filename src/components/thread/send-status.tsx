import { Icon, Row } from "@expo/ui";
import { Button } from "@expo/ui/swift-ui";
import { accessibilityLabel, buttonStyle, onTapGesture } from "@expo/ui/swift-ui/modifiers";
import { Alert } from "react-native";

import { discardSend } from "@/hooks/use-sends";
import type { Sent } from "@/hooks/use-sends";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, space } from "@/ui/tokens";

export const SendStatus = ({ sent, onRetry }: { sent: Sent; onRetry: () => void }) => {
  const { failed } = sent;

  if (!failed) {
    return (
      <Text variant="note" tone="tertiary">
        Sending
      </Text>
    );
  }

  const remove = () => {
    Alert.alert(
      "Remove this local copy?",
      "This won’t cancel delivery or change the conversation on chex.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            discardSend(sent);
          },
        },
      ],
    );
  };

  return (
    <Row alignment="center" spacing={space[3]}>
      <Text
        numberOfLines={1}
        variant="note"
        tone="danger"
        modifiers={failed.again === true ? [onTapGesture(onRetry)] : []}
      >
        {failed.why}
      </Text>
      <Button
        testID="thread-remove-send"
        onPress={remove}
        modifiers={[buttonStyle("plain"), accessibilityLabel("Remove local copy")]}
      >
        <Icon name="xmark.circle" size={metrics.symbol.bar} color={theme.secondary} />
      </Button>
    </Row>
  );
};
