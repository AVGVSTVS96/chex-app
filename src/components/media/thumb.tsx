import { useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from "react-native";
import type { DimensionValue } from "react-native";

import { Glyph } from "@/components/glyph";
import { mediaSource, previewMedia } from "@/hooks/use-media";
import type { Shown } from "@/live/media";
import { bevel, circle, theme } from "@/theme";
import { film, metrics, radius, space } from "@/ui/tokens";

export const Thumb = ({
  media,
  width,
  corner,
  square = false,
}: {
  media: Shown;
  width: DimensionValue;
  corner: number;
  square?: boolean;
}) => {
  const [shape, setShape] = useState(4 / 3);
  const [opening, setOpening] = useState(false);
  const source = mediaSource(media);
  const label = media.kind === "video" ? "Video" : "Photo";

  const open = async () => {
    if (!("id" in media) || opening) {
      return;
    }

    setOpening(true);

    try {
      await previewMedia(media.id);
    } catch {
      Alert.alert(`Couldn’t open the ${media.kind}`, "Tap it to try again.");
    }

    setOpening(false);
  };

  return (
    <Pressable
      accessibilityRole={"id" in media ? "button" : "image"}
      accessibilityLabel={label}
      disabled={!("id" in media) || opening}
      onPress={() => {
        void open();
      }}
      style={[styles.frame, { width, aspectRatio: square ? 1 : shape, borderRadius: corner }]}
    >
      <Image
        source={source}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
        onLoad={({ nativeEvent: { source: loaded } }) => {
          setShape(Math.min(4 / 3, Math.max(3 / 4, loaded.width / loaded.height)));
        }}
      />
      {(opening || media.kind === "video") && (
        <View style={styles.play}>
          {opening ? (
            <ActivityIndicator color={film.ink} />
          ) : (
            <Glyph name="play.fill" size={metrics.symbol.bar} color={film.ink} />
          )}
        </View>
      )}
      <View pointerEvents="none" style={[styles.edge, { borderRadius: corner }]} />
    </Pressable>
  );
};

export const Album = ({
  media,
  width,
  dim = false,
  side: edge = "end",
}: {
  media: Shown[];
  width: number;
  dim?: boolean;
  side?: "start" | "end";
}) => {
  const one = media.length === 1;
  const side = one ? width : (width - space[1]) / 2;

  return (
    <View style={[styles.album, { width, justifyContent: `flex-${edge}` }, dim && styles.dim]}>
      {media.map((each, i) => (
        <Thumb key={i} media={each} width={side} corner={radius.media} square={!one} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  album: { flexDirection: "row", flexWrap: "wrap", gap: space[1] },
  dim: { opacity: 0.6 },
  frame: {
    overflow: "hidden",
    borderCurve: "continuous",
    backgroundColor: theme.skeleton,
    alignItems: "center",
    justifyContent: "center",
  },
  play: {
    ...circle(metrics.tool),
    backgroundColor: film.glass,
    alignItems: "center",
    justifyContent: "center",
  },
  edge: {
    ...StyleSheet.absoluteFill,
    borderCurve: "continuous",
    borderWidth: bevel.width,
    borderColor: bevel.side,
    borderTopColor: bevel.light,
    borderBottomColor: bevel.shade,
  },
});
