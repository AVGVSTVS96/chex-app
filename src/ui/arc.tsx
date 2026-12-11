import { useEffect } from "react";
import { View } from "react-native";
import type { ColorValue } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { motion } from "@/motion";
import { circle, theme } from "@/theme";

// WHY: UIViewHost sets frame = bounds on its direct child, which makes a rotated UIView orbit; keep a stationary wrapper between them.
export const Arc = ({
  size = 12,
  stroke = 2,
  track = theme.progressMuted,
  color = theme.progress,
}: {
  size?: number;
  stroke?: number;
  track?: ColorValue;
  color?: ColorValue;
}) => {
  const spin = useSharedValue(0);
  const still = useReducedMotion();

  useEffect(() => {
    if (still) {
      return;
    }

    spin.set(withRepeat(withTiming(1, { duration: motion.work.spin, easing: Easing.linear }), -1));

    return () => {
      cancelAnimation(spin);
      spin.set(0);
    };
  }, [spin, still]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get() * 360}deg` }] }));

  return (
    <View collapsable={false} style={{ width: size, height: size }}>
      <Animated.View
        style={[
          circle(size),
          { borderWidth: stroke, borderColor: track, borderTopColor: color },
          style,
        ]}
      />
    </View>
  );
};
