import type { CommonViewModifierProps } from "@expo/ui/swift-ui";
import { createViewModifierEventListener } from "@expo/ui/swift-ui/modifiers";
import { requireNativeView } from "expo";
import type { ComponentType, ReactNode } from "react";
import type { ColorValue } from "react-native";

export type FitsProps = CommonViewModifierProps & { children: ReactNode };

export type EvenRowProps = CommonViewModifierProps & { spacing: number; children: ReactNode };

export type LaneProps = CommonViewModifierProps & {
  spans: { from: number; to: number }[];
  failures: number[];
  line: ColorValue;
  work: ColorValue;
  failure: ColorValue;
};

export interface Breath {
  duration: number;
  opacity: number;
  stagger: number;
}

export type SignProps = CommonViewModifierProps & {
  size: number;
  glyph?: "question" | "bang" | "check";
  color: ColorValue;
  ink?: ColorValue;
  track?: ColorValue;
  share?: number;
  core?: boolean;
  breath: Breath;
};

export type WorkersProps = CommonViewModifierProps & {
  count: number;
  size: number;
  spacing: number;
  color: ColorValue;
  breath: Breath;
};

export type PressProps = CommonViewModifierProps & {
  scale: number;
  duration: number;
  onPress: () => void;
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

export const Fits = view<FitsProps>("FitsView");
export const EvenRow = view<EvenRowProps>("EvenRowView");
export const Lane = view<LaneProps>("LaneView");
export const Sign = view<SignProps>("SignView");
export const Workers = view<WorkersProps>("WorkersView");
export const Press = view<PressProps>("PressView");
