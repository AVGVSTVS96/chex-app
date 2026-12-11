import type { CommonViewModifierProps } from "@expo/ui/swift-ui";
import { createViewModifierEventListener } from "@expo/ui/swift-ui/modifiers";
import { requireNativeView } from "expo";
import type { ComponentType, ReactNode } from "react";
import type { ColorValue } from "react-native";

interface Breath {
  duration: number;
  opacity: number;
  stagger: number;
}

type SignProps = CommonViewModifierProps & {
  size: number;
  glyph?: "question" | "bang" | "check";
  color: ColorValue;
  ink?: ColorValue;
  track?: ColorValue;
  share?: number;
  core?: boolean;
  breath: Breath;
};

type WorkersProps = CommonViewModifierProps & {
  count: number;
  size: number;
  spacing: number;
  color: ColorValue;
  breath: Breath;
};

type PressProps = CommonViewModifierProps & {
  scale: number;
  duration: number;
  onPress: () => void;
  children: ReactNode;
};

interface Side {
  label: string;
  symbol: string;
  tint: ColorValue;
}

type SwipeProps = CommonViewModifierProps & {
  leading?: Side;
  trailing?: Side;
  feel: {
    threshold: number;
    resistance: number;
    driftY?: number;
    maxDriftY?: number;
    tiltDeg?: number;
    blur?: number;
    spring: { duration: number; bounce: number };
  };
  cardRadius?: number;
  gutter?: number;
  onLeading?: () => void;
  onTrailing?: () => void;
  children: ReactNode;
};

const view = <Props extends CommonViewModifierProps>(name: string): ComponentType<Props> => {
  const Native = process.env.EXPO_OS === "ios" ? requireNativeView<Props>("Rows", name) : null;

  const Rows = (props: Props) => {
    if (!Native) {
      return null;
    }

    return (
      <Native
        {...props}
        {...(props.modifiers ? createViewModifierEventListener(props.modifiers) : undefined)}
      />
    );
  };

  return Rows;
};

export const Sign = view<SignProps>("SignView");
export const Workers = view<WorkersProps>("WorkersView");
export const Press = view<PressProps>("PressView");
export const Swipe = view<SwipeProps>("SwipeView");
