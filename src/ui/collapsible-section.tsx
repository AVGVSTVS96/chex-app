import { Icon, Row } from "@expo/ui";
import {
  accessibilityLabel,
  contentShape,
  frame,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { ReactNode } from "react";

import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, space, touch } from "@/ui/tokens";

export const CollapsibleSection = ({
  label,
  collapsed = false,
  children,
}: {
  label: string;
  collapsed?: boolean;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(!collapsed);
  const { side } = metrics.tasks.row;

  return (
    <>
      <Row
        alignment="center"
        spacing={space[2]}
        onPress={() => {
          setOpen(!open);
        }}
        modifiers={[
          padding({ leading: side, trailing: side }),
          frame({ maxWidth: Infinity, minHeight: touch.inner, alignment: "leading" }),
          contentShape(shapes.rectangle()),
          accessibilityLabel(`${label}, ${open ? "expanded" : "collapsed"}`),
        ]}
      >
        <Text variant="headline" weight="semibold">
          {label}
        </Text>
        <Icon
          name={open ? "chevron.down" : "chevron.right"}
          size={metrics.symbol.mark}
          color={theme.secondary}
        />
      </Row>
      {open ? children : null}
    </>
  );
};
