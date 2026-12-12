import { requireNativeView } from "expo";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { ColorValue, ViewProps } from "react-native";

interface Spring {
  duration: number;
  bounce: number;
}

export interface Feel {
  edge: number;
  parallax: number;
  parallaxEnd: number;
  resist: number;
  open: Spring;
  close: Spring;
  letGo: { open: number; close: number; speed: number };
  reveal: { duration: number; soft: number };
  shadow: { width: number; opacity: number };
}

export interface SidebarProps {
  open: boolean;
  enabled: boolean;
  // WHY: not `width`, which Fabric reads as the container's own layout width: the app was laid out as wide as the sidebar and its tab bar left the Duo's side column.
  reach: number;
  corner: number;
  scrim: ColorValue;
  closeLabel: string;
  feel: Feel;
  onOpenChange: (open: boolean) => void;
  sidebar: ReactNode;
  children: ReactNode;
}

type NativeProps = ViewProps &
  Omit<SidebarProps, "onOpenChange" | "sidebar"> & {
    onOpenChange: (event: { nativeEvent: { open: boolean } }) => void;
  };

const Native = process.env.EXPO_OS === "ios" ? requireNativeView<NativeProps>("Sidebar") : null;

const styles = StyleSheet.create({
  sidebar: { position: "absolute", top: 0, bottom: 0, left: 0 },
});

// WHY: the native view puts its first child under its second, so it gets exactly these two.
export const SidebarView = ({
  sidebar,
  children,
  onOpenChange,
  ...rest
}: SidebarProps): ReactNode => {
  if (!Native) {
    return children;
  }

  return (
    <Native
      style={StyleSheet.absoluteFill}
      {...rest}
      onOpenChange={({ nativeEvent }) => {
        onOpenChange(nativeEvent.open);
      }}
    >
      <View collapsable={false} style={[styles.sidebar, { width: rest.reach }]}>
        {sidebar}
      </View>
      <View collapsable={false} style={StyleSheet.absoluteFill}>
        {children}
      </View>
    </Native>
  );
};
