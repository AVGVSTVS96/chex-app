import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { ColorValue, ViewStyle } from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";

import { Glyph } from "@/components/glyph";
import { LinkCard } from "@/components/link-card";
import { SentMedia } from "@/components/media/sent";
import { WrapUp } from "@/components/wrap-up";
import { ENDINGS, SOURCES, clock, timeOfDay, timeline } from "@/live/calls";
import type { CallRecord, CallSummary, CallTask, ShownMark } from "@/live/calls";
import { threadRoute } from "@/live/sidebar";
import { WorkId } from "@/live/work";
import { circle, theme } from "@/theme";
import { ScrollView } from "@/ui/scroll";
import { metrics, space, textOf } from "@/ui/tokens";
import { Turn } from "@/ui/turn";

const MARKS: Record<ShownMark["kind"], SFSymbol> = {
  paused: "pause.circle",
  resumed: "play.circle",
  warned: "timer",
  muted: "speaker.slash",
  unmuted: "speaker.wave.2",
  stopped: "stop.circle",
};

const MARKERS: Record<
  CallTask["state"],
  { symbol: SFSymbol; color: ColorValue; fill: ColorValue }
> = {
  running: { symbol: "circle.dotted", color: theme.progress, fill: theme.progressMuted },
  done: { symbol: "checkmark", color: theme.secondary, fill: theme.fill },
  failed: { symbol: "exclamationmark", color: theme.danger, fill: theme.dangerMuted },
};

interface Props {
  summary: CallSummary;
  call?: CallRecord | undefined;
  failed: boolean;
  live: boolean;
  content?: ViewStyle;
}

export const CallTranscript = ({ summary, call, failed, live, content }: Props) => {
  const ending = summary.end && !live ? ENDINGS[summary.end] : undefined;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, content]}
    >
      <Line symbol={SOURCES[summary.from].symbol}>
        {`${SOURCES[summary.from].started} · ${timeOfDay(summary.started)}`}
      </Line>
      <WrapUp
        why={summary.why ?? call?.why}
        summary={summary.summary ?? call?.summary}
        waiting={summary.waiting ?? call?.waiting}
      />
      {call &&
        timeline(call).map((moment) => {
          if (moment.kind === "task") {
            return <Marker key={moment.key} task={moment.task} />;
          }

          if (moment.kind === "mark") {
            return (
              <Line key={moment.key} symbol={MARKS[moment.mark.kind]}>
                {`${moment.mark.text} · ${clock(moment.at)}`}
              </Line>
            );
          }

          if (moment.kind === "media") {
            return <SentMedia key={moment.key} id={moment.key} media={moment.media} />;
          }

          if (moment.kind === "item") {
            return <LinkCard key={moment.key} item={moment.item} />;
          }

          return (
            <Turn key={moment.key} you={moment.turn.who === "you"}>
              <Text selectable style={styles.text}>
                {moment.turn.text}
              </Text>
            </Turn>
          );
        })}
      {!call &&
        (failed ? (
          <Text style={styles.note}>chex didn’t answer, so this call can’t open yet.</Text>
        ) : (
          <ActivityIndicator color={theme.secondary} style={styles.loading} />
        ))}
      {call && ending && (
        <Line symbol="phone.down" bad={ending.bad}>
          {`${ending.line} · ${clock(summary.seconds * 1000)}`}
        </Line>
      )}
    </ScrollView>
  );
};

const Line = ({
  symbol,
  bad = false,
  children,
}: {
  symbol: SFSymbol;
  bad?: boolean | undefined;
  children: string;
}) => {
  const color = bad ? theme.danger : theme.secondary;

  return (
    <View style={styles.line}>
      <Glyph name={symbol} size={13} color={color} />
      <Text style={[styles.lineText, { color }]}>{children}</Text>
    </View>
  );
};

const Marker = ({ task }: { task: CallTask }) => {
  const look = MARKERS[task.state];
  const id = WorkId.safeParse(task.id).data;

  return (
    <Pressable
      disabled={id === undefined}
      onPress={() => {
        if (id !== undefined) {
          router.navigate(threadRoute(id));
        }
      }}
      accessibilityRole={id === undefined ? undefined : "button"}
      accessibilityHint={id === undefined ? undefined : "Shows its steps"}
      hitSlop={space[3]}
      style={styles.marker}
    >
      <View style={[styles.dot, { backgroundColor: look.fill }]}>
        <Glyph name={look.symbol} size={10} color={look.color} />
      </View>
      <Text style={styles.task}>{task.text}</Text>
      <Text style={styles.at}>{clock(task.at)}</Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  content: { gap: space[6], paddingTop: metrics.fade, paddingBottom: metrics.fade },
  line: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
  lineText: textOf("caption"),
  text: { ...textOf("words"), color: theme.text },
  marker: { flexDirection: "row", alignItems: "flex-start", gap: space[3] },
  dot: {
    ...circle(22),
    alignItems: "center",
    justifyContent: "center",
  },
  task: { ...textOf("detail", "medium"), flex: 1, color: theme.text },
  at: { ...textOf("tag"), color: theme.tertiary, fontVariant: ["tabular-nums"] },
  note: { ...textOf("body"), color: theme.secondary, textAlign: "center" },
  loading: { marginTop: space[10] },
});
