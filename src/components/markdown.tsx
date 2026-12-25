import { Column, Text } from "@expo/ui";
import type { ModifierConfig } from "@expo/ui/swift-ui/modifiers";

import { Failure } from "@/components/tasks/parts";
import { openURL, useFailures } from "@/hooks/use-failures";
import { theme } from "@/theme";
import { textLook } from "@/ui/text";
import { radius, space, type } from "@/ui/tokens";
import type { TextStyle, TextVariant } from "@/ui/tokens";

import { MarkdownView } from "../../modules/markdown";

export const Markdown = ({
  children,
  tone = "text",
  variant = "body",
  inline,
  lines,
  selectable,
  gap = space[3],
  hugs,
  modifiers,
}: {
  children: string;
  tone?: "text" | "secondary";
  variant?: TextVariant;
  inline?: boolean;
  lines?: number | undefined;
  selectable?: boolean;
  gap?: number;
  hugs?: boolean;
  modifiers?: ModifierConfig[];
}) => {
  const tries = useFailures();

  if (process.env.EXPO_OS !== "ios") {
    return <Text>{children}</Text>;
  }

  const [failed] = Object.values(tries.failed);
  const { lineSpacing = 0 }: TextStyle = type[variant];

  return (
    <Column alignment="start" spacing={space[1]} {...(modifiers && { modifiers })}>
      <MarkdownView
        markdown={children}
        inline={inline}
        lines={lines}
        selectable={selectable}
        hugs={hugs}
        modifiers={textLook({ variant, tone })}
        leading={lineSpacing}
        gap={gap}
        radius={radius.inner}
        color={theme[tone]}
        secondary={theme.secondary}
        edge={theme.edge}
        surface={theme.surface}
        accent={theme.accent}
        progress={theme.progress}
        ask={theme.needs}
        danger={theme.danger}
        onLink={(url) => {
          void tries.attempt(url, "Not opened", async () => {
            await openURL(url);
          });
        }}
      />
      {failed === undefined ? null : <Failure text={failed} />}
    </Column>
  );
};
