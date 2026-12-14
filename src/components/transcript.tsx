import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text } from "react-native";
import type {
  ScrollViewInstance,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ViewStyle,
} from "react-native";

import { LinkCard } from "@/components/link-card";
import { SentMedia } from "@/components/media/sent";
import type { TranscriptEntry } from "@/live/types";
import { motion } from "@/motion";
import { theme } from "@/theme";
import { ScrollView } from "@/ui/scroll";
import { metrics, space, textOf } from "@/ui/tokens";
import { Turn } from "@/ui/turn";

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export const Transcript = ({
  entries,
  active,
  size = "regular",
  emptyAt = "end",
  content,
}: {
  entries: TranscriptEntry[];
  active: boolean;
  size?: "regular" | "large" | undefined;
  emptyAt?: "end" | "center";
  content?: ViewStyle;
}) => {
  const scroll = useRef<ScrollViewInstance>(null);
  const following = useRef(true);
  const touching = useRef(false);

  const moments = entries.filter(
    (entry) => entry.media !== undefined || entry.item !== undefined || entry.text.trim() !== "",
  );

  useEffect(() => {
    if (!active) {
      return;
    }

    following.current = true;
    scroll.current?.scrollToEnd({ animated: false });
  }, [active]);

  const follow = ({
    nativeEvent: { contentOffset, contentSize, layoutMeasurement },
  }: ScrollEvent) => {
    following.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 40;
  };

  return (
    <ScrollView
      ref={scroll}
      scrollEventThrottle={32}
      showsVerticalScrollIndicator={false}
      onScrollBeginDrag={() => {
        touching.current = true;
      }}
      onScrollEndDrag={(event) => {
        touching.current = false;
        follow(event);
      }}
      onMomentumScrollEnd={follow}
      onScroll={(event) => {
        if (touching.current) {
          follow(event);
        }
      }}
      onContentSizeChange={() => {
        if (following.current) {
          scroll.current?.scrollToEnd({ animated: active });
        }
      }}
      contentContainerStyle={[
        styles.content,
        !moments.length && emptyAt === "center" && styles.centered,
        content,
      ]}
    >
      {moments.length ? (
        moments.map((moment) => {
          if (moment.item) {
            return <LinkCard key={moment.id} item={moment.item} />;
          }

          if (moment.media) {
            return (
              <SentMedia
                key={moment.id}
                id={moment.id}
                media={moment.media}
                sending={moment.sending}
                failed={moment.failed}
              />
            );
          }

          return <Line key={moment.id} entry={moment} size={size} />;
        })
      ) : (
        <Text style={styles.empty}>Your conversation will appear here.</Text>
      )}
    </ScrollView>
  );
};

const Line = ({ entry, size }: { entry: TranscriptEntry; size: "regular" | "large" }) => {
  const text = entry.text.trim();
  const [warm, settled] = useSettledLength(text.length);
  const user = entry.role === "user";

  return (
    <Turn you={user}>
      <Text
        accessibilityLabel={`${user ? "You" : "chex"}: ${text}`}
        selectable
        style={styles[size]}
      >
        {text.slice(0, settled)}
        <Text style={styles.warm}>{text.slice(settled, warm)}</Text>
        <Text style={styles.fresh}>{text.slice(warm)}</Text>
      </Text>
    </Turn>
  );
};

const useSettledLength = (length: number) => {
  const [warm, setWarm] = useState(0);
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    setTimeout(() => {
      setWarm((current) => Math.max(current, length));
    }, motion.caption.warm);
    setTimeout(() => {
      setSettled((current) => Math.max(current, length));
    }, motion.caption.settled);
  }, [length]);

  return [Math.min(warm, length), Math.min(settled, length)] as const;
};

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: "flex-end",
    gap: space[6],
    paddingTop: metrics.fade,
    paddingBottom: metrics.fade,
  },
  centered: { justifyContent: "center" },
  regular: { ...textOf("words"), color: theme.text },
  large: { ...textOf("words"), color: theme.text },
  warm: { color: theme.secondary },
  fresh: { color: theme.tertiary },
  empty: {
    ...textOf("body"),
    color: theme.secondary,
    textAlign: "center",
    paddingBottom: space[3],
  },
});
