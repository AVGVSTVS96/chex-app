import { Row } from "@expo/ui";
import { ProgressView } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  frame,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import type { ModifierConfig } from "@expo/ui/swift-ui/modifiers";

import { Text } from "@/ui/text";
import { space } from "@/ui/tokens";

const listRow = (): ModifierConfig[] => [
  listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
  listRowBackground("transparent"),
  listRowSeparator("hidden"),
];

export const Empty = ({ text }: { text: string }) => (
  <Text
    variant="detail"
    tone="tertiary"
    modifiers={[
      padding({ top: space[12], bottom: space[12] }),
      frame({ maxWidth: Infinity }),
      ...listRow(),
    ]}
  >
    {text}
  </Text>
);

export const Loading = () => (
  <Row
    alignment="center"
    spacing={0}
    modifiers={[
      padding({ top: space[12], bottom: space[12] }),
      frame({ maxWidth: Infinity }),
      ...listRow(),
      accessibilityLabel("Loading"),
    ]}
  >
    <ProgressView />
  </Row>
);

export const UNREACHED = "Can’t reach chex. Trying again…";

export const Failure = ({
  text,
  modifiers,
}: {
  text: string | undefined;
  modifiers?: ModifierConfig[];
}) =>
  text === undefined || text === "" ? null : (
    <Text
      variant="caption"
      tone="danger"
      paragraph
      modifiers={[frame({ maxWidth: Infinity, alignment: "leading" }), ...(modifiers ?? [])]}
    >
      {text}
    </Text>
  );
