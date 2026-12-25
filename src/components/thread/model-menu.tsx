import { Icon, Row } from "@expo/ui";
import { Menu, Picker, Text as NativeText } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  contentShape,
  frame,
  labelsHidden,
  lineLimit,
  menuOrder,
  padding,
  pickerStyle,
  shapes,
  tag,
} from "@expo/ui/swift-ui/modifiers";

import type { ModelChoice } from "@/hooks/use-agent";
import { effortName, familyOf, switchTo } from "@/live/agent";
import { modelName } from "@/live/drawer";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, space } from "@/ui/tokens";

const { field } = metrics.thread;

export const ModelMenu = ({ choice, full }: { choice: ModelChoice; full: boolean }) => {
  const { agent, models, choose } = choice;
  const current = models.find(({ model }) => model === agent.model);
  const name = current?.name ?? modelName(agent.model);
  const effort = effortName(agent.effort);

  return (
    <Menu
      testID="thread-model"
      label={
        <Row
          alignment="center"
          spacing={space[1]}
          modifiers={[
            padding({ horizontal: space[2] }),
            frame({ minHeight: field.button }),
            contentShape(shapes.rectangle()),
          ]}
        >
          <Text variant="note" weight="medium" tone="secondary" modifiers={[lineLimit(1)]}>
            {full ? `${name} · ${effort}` : familyOf(name)}
          </Text>
          <Icon name="chevron.down" size={metrics.symbol.mark} color={theme.tertiary} />
        </Row>
      }
      modifiers={[menuOrder("fixed"), accessibilityLabel(`Model, ${name}, ${effort}`)]}
    >
      <Picker
        label="Model"
        selection={agent.model}
        onSelectionChange={(model) => {
          const next = models.find((one) => one.model === model);

          if (next && next !== current) {
            choose(switchTo(next, agent));
          }
        }}
        modifiers={[pickerStyle("inline"), labelsHidden()]}
      >
        {models.map(({ model, name: label }) => (
          <NativeText key={model} modifiers={[tag(model)]}>
            {label}
          </NativeText>
        ))}
      </Picker>
      {current ? (
        <Picker
          label="Effort"
          selection={agent.effort}
          onSelectionChange={(next) => {
            if (next !== agent.effort) {
              choose({ ...agent, effort: next });
            }
          }}
          modifiers={[pickerStyle("menu")]}
        >
          {current.efforts.map((one) => (
            <NativeText key={one} modifiers={[tag(one)]}>
              {effortName(one)}
            </NativeText>
          ))}
        </Picker>
      ) : null}
    </Menu>
  );
};
