import { Button, Group } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityIdentifier,
  accessibilityLabel,
  buttonStyle,
} from "@expo/ui/swift-ui/modifiers";
import type { ReactElement } from "react";

export const Pressed = ({
  onPress,
  label,
  testID,
  children,
}: {
  onPress: (() => void) | undefined;
  label: string;
  testID: string;
  children: ReactElement;
}) =>
  onPress ? (
    <Button
      onPress={onPress}
      testID={testID}
      modifiers={[buttonStyle("plain"), accessibilityLabel(label)]}
    >
      {children}
    </Button>
  ) : (
    <Group
      modifiers={[
        accessibilityElement("combine"),
        accessibilityLabel(label),
        accessibilityIdentifier(testID),
      ]}
    >
      {children}
    </Group>
  );
