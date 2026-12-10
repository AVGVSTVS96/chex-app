import { Image } from "@expo/ui/swift-ui";
import { font } from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, View } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

import { Arc } from "@/components/agent-line";
import type { Look } from "@/live/drawer";
import { circle, theme } from "@/theme";
import { Host } from "@/ui/host";
import { metrics } from "@/ui/tokens";
import type { Tone } from "@/ui/tokens";

const { mark } = metrics.drawer;

const DISCS: Record<
  Exclude<Look, "running" | "paused" | "next">,
  { disc: Tone; glyph: SFSymbol; ink: Tone }
> = {
  done: { disc: "tertiary", glyph: "checkmark", ink: "bg" },
  asking: { disc: "needs", glyph: "questionmark", ink: "onNeeds" },
  failed: { disc: "danger", glyph: "exclamationmark", ink: "bg" },
};

export const LookMark = ({ look }: { look: Look }) => {
  if (look === "running") {
    return <Arc size={mark.ring} />;
  }

  if (look === "paused" || look === "next") {
    return <View style={styles[look]} />;
  }

  const { disc, glyph, ink } = DISCS[look];

  return (
    <View style={[styles.disc, { backgroundColor: theme[disc] }]}>
      <Host matchContents>
        <Image
          systemName={glyph}
          size={metrics.symbol.mark}
          color={theme[ink]}
          modifiers={[font({ size: metrics.symbol.mark, weight: "bold" })]}
        />
      </Host>
    </View>
  );
};

export const Dot = ({ yours }: { yours: boolean }) => (
  <View style={[styles.dot, { backgroundColor: yours ? theme.accent : theme.tertiary }]} />
);

const styles = StyleSheet.create({
  disc: { ...circle(mark.disc), alignItems: "center", justifyContent: "center" },
  next: { ...circle(mark.next), borderWidth: mark.stroke, borderColor: theme.tertiary },
  paused: {
    ...circle(mark.ring),
    borderWidth: mark.stroke,
    borderColor: theme.hair,
    borderTopColor: theme.tertiary,
    borderRightColor: theme.tertiary,
  },
  dot: circle(mark.dot),
});
