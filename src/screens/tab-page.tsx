import { createContext, use, useMemo } from "react";
import type { ReactNode } from "react";
import type { ColorValue } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { Edge } from "react-native-safe-area-context";

const SIDES: Edge[] = ["left", "right"];

const Bleed = createContext({ leading: 0, trailing: 0 });

export const useBleed = () => use(Bleed);

// WHY: on iPhone Duo the tab bar sits in the side column, so each tab lays out beside it, in a safe area of its own, and says how far the window runs on under the column (`useBleed`) for what draws out to its edge.
export const TabPage = ({
  color,
  edges = SIDES,
  children,
}: {
  color: ColorValue;
  edges?: Edge[];
  children: ReactNode;
}) => {
  const { left, right } = useSafeAreaInsets();
  const leading = edges.includes("left") ? left : 0;
  const trailing = edges.includes("right") ? right : 0;
  const bleed = useMemo(() => ({ leading, trailing }), [leading, trailing]);

  return (
    <SafeAreaView mode="padding" edges={edges} style={{ flex: 1, backgroundColor: color }}>
      <SafeAreaProvider>
        <Bleed value={bleed}>{children}</Bleed>
      </SafeAreaProvider>
    </SafeAreaView>
  );
};
