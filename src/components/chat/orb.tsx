import { Circle, ZStack } from "@expo/ui/swift-ui";
import { accessibilityHidden, foregroundStyle, frame, padding } from "@expo/ui/swift-ui/modifiers";

import { glass } from "@/ui/glass-button";
import { metrics, orb } from "@/ui/tokens";

const { size, light, reach, top } = metrics.chat.orb;
const ball = frame({ width: size, height: size });

export const Orb = () => (
  <ZStack
    alignment="center"
    modifiers={[
      frame({ width: metrics.tool, height: metrics.tool }),
      glass("circle", { disabled: true }),
      padding({ top }),
      accessibilityHidden(true),
    ]}
  >
    <Circle
      modifiers={[
        ball,
        foregroundStyle({
          type: "radialGradient",
          colors: [...orb.body],
          center: light,
          startRadius: 0,
          endRadius: reach,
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
