import type { ReactNode } from "react";
import type { ColorValue } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { Edge } from "react-native-safe-area-context";

const SIDES: Edge[] = ["left", "right"];

// WHY: on iPhone Duo the tab bar sits in the side column, so each tab lays out beside it, in a safe area of its own.
export const TabPage = ({
  color,
  edges = SIDES,
  children,
}: {
  color: ColorValue;
  edges?: Edge[];
  children: ReactNode;
}) => (
  <SafeAreaView mode="padding" edges={edges} style={{ flex: 1, backgroundColor: color }}>
    <SafeAreaProvider>{children}</SafeAreaProvider>
  </SafeAreaView>
);
