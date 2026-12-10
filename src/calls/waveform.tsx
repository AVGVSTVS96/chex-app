import { View } from "react-native";
import type { ColorValue } from "react-native";

const GRID = 24;
const STROKE = 1.9;
const SPAN = 15;
const BARS = [3.6, 10, 16.8, 10, 3.6];

// WHY: the Call button springs when pressed, and a SwiftUI symbol can't ride a React Native transform, so the waveform is drawn here: v4's five bars on its 24 grid.
export const Waveform = ({ size, color }: { size: number; color: ColorValue }) => {
  const unit = size / GRID;
  const stroke = STROKE * unit;

  return (
    <View
      style={{
        width: size,
        height: size,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: (SPAN + STROKE) * unit,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {BARS.map((bar, at) => (
          <View
            key={at}
            style={{
              width: stroke,
              height: (bar + STROKE) * unit,
              borderRadius: stroke / 2,
              backgroundColor: color,
            }}
          />
        ))}
      </View>
    </View>
  );
};
