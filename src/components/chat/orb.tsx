import { Circle, ZStack } from "@expo/ui/swift-ui";
import { accessibilityHidden, foregroundStyle, frame, padding } from "@expo/ui/swift-ui/modifiers";

import { glass } from "@/ui/glass-button";
import { metrics, orb } from "@/ui/tokens";

const { size: drawn, light, reach, top } = metrics.chat.orb;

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
    <OrbBall size={drawn} />
  </ZStack>
);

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
