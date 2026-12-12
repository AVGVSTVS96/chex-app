import type { CommonViewModifierProps } from "@expo/ui/swift-ui";
import { createViewModifierEventListener } from "@expo/ui/swift-ui/modifiers";
import { requireNativeView } from "expo";
import type { ReactElement } from "react";

type PagesProps = CommonViewModifierProps & {
  detailPresented: boolean;
  bleed: { leading: number; trailing: number };
  onCapacityChange: (paired: boolean) => void;
  children: [ReactElement, ReactElement];
};

type NativeProps = Omit<PagesProps, "onCapacityChange"> & {
  onCapacityChange: (event: { nativeEvent: { paired: boolean } }) => void;
};

const Native =
  process.env.EXPO_OS === "ios" ? requireNativeView<NativeProps>("Pages", "PagesView") : null;

export const PagesView = ({ modifiers, onCapacityChange, ...rest }: PagesProps) =>
  Native && (
    <Native
      {...(modifiers && { modifiers, ...createViewModifierEventListener(modifiers) })}
      {...rest}
      onCapacityChange={({ nativeEvent }) => {
        onCapacityChange(nativeEvent.paired);
      }}
    />
  );
