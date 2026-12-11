import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { theme } from "@/theme";
import { metrics, radius } from "@/ui/tokens";

export const Turn = ({ you, children }: { you: boolean; children: ReactNode }) => (
  <View style={you ? styles.you : styles.chex}>{children}</View>
);

const styles = StyleSheet.create({
  you: {
    alignSelf: "flex-end",
    maxWidth: "86%",
    backgroundColor: theme.bubble,
    borderRadius: radius.bubble,
    borderCurve: "continuous",
    paddingHorizontal: metrics.bubbleX,
    paddingVertical: metrics.bubbleY,
  },
  chex: { alignSelf: "flex-start", maxWidth: "96%" },
});
