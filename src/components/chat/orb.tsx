import { Column, RNHostView } from "@expo/ui";
import { Circle, ZStack } from "@expo/ui/swift-ui";
import { accessibilityHidden, foregroundStyle, frame, padding } from "@expo/ui/swift-ui/modifiers";

import { useVoiceAppearance } from "@/call/use-call";
import { Persona } from "@/components/persona";
import { opalPaletteInput } from "@/components/persona/variants";
import { useWorkList } from "@/hooks/use-channels";
import { openActivity } from "@/hooks/use-drawer";
import type { Channel } from "@/live/channels";
import { activeWork, running } from "@/live/task-list";
import { glass } from "@/ui/glass-button";
import { Pressed } from "@/ui/pressed";
import { Text } from "@/ui/text";
import { metrics, orb } from "@/ui/tokens";

const { size: drawn, light, reach, top } = metrics.chat.orb;

export const Orb = ({ channel }: { channel: Channel }) => {
  const { variant, color, palette } = useVoiceAppearance();

  const project = channel.kind !== "general";
  const { tasks, current } = useWorkList(project);
  const work = activeWork(channel, []);

  const count =
    project && current
      ? (tasks?.filter((task) => task.channelId === channel.id && running(task)).length ?? 0)
      : 0;

  const caption = work?.doing[0] ?? (count ? `${count} task${count === 1 ? "" : "s"} running` : "");

  return (
    <Pressed
      label={[`Open ${channel.name} activity`, caption].filter(Boolean).join(", ")}
      testID={project ? "chat-channel" : "chat-activity"}
      onPress={() => {
        openActivity(channel.id);
      }}
    >
      <Column
        alignment="center"
        spacing={0}
        modifiers={[
          padding({
            top: top / 2,
            horizontal: metrics.chat.gutter + metrics.tool + metrics.head.gap,
          }),
        ]}
      >
        <RNHostView matchContents>
          <Persona
            size={metrics.chat.orb.canvas}
            state={work ? "thinking" : "idle"}
            paused={!work}
            variant={variant}
            color={color}
            palette={opalPaletteInput(palette)}
          />
        </RNHostView>
        {project || caption ? (
          <Column
            alignment="center"
            spacing={metrics.chat.orb.gap}
            modifiers={[padding(metrics.chat.orb.caption), glass("capsule")]}
          >
            {project && (
              <Text variant="detail" weight="semibold" numberOfLines={1}>
                {channel.name}
              </Text>
            )}
            {caption ? (
              <Text variant="caption" tone={project ? "secondary" : "text"} numberOfLines={1}>
                {caption}
              </Text>
            ) : null}
          </Column>
        ) : null}
      </Column>
    </Pressed>
  );
};

export const OrbBall = ({ size }: { size: number }) => {
  const ball = frame({ width: size, height: size });

  return (
    <ZStack alignment="center" modifiers={[accessibilityHidden(true)]}>
      <Circle
        modifiers={[
          ball,
          foregroundStyle({
            type: "radialGradient",
            colors: [...orb.body],
            center: light,
            startRadius: 0,
            endRadius: (reach * size) / drawn,
          }),
        ]}
      />
      <Circle
        modifiers={[
          ball,
          foregroundStyle({
            type: "linearGradient",
            colors: [...orb.shade],
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 1 },
          }),
        ]}
      />
    </ZStack>
  );
};
