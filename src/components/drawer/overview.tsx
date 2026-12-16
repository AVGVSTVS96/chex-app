import { router } from "expo-router";
import type { ReactElement } from "react";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { LookMark } from "@/components/drawer/marks";
import { Glyph } from "@/components/glyph";
import { closeDrawer } from "@/hooks/use-drawer";
import { useTaskList } from "@/hooks/use-tasks";
import type { Channel, ChannelDetail } from "@/live/channels";
import { activityOf, leadOf, plain } from "@/live/drawer";
import { activeWork, activityGroups, SIGN_TONE } from "@/live/task-list";
import type { TaskItem, TaskLine } from "@/live/task-list";
import { hairline, theme } from "@/theme";
import { metrics, space, textOf } from "@/ui/tokens";

const Chevron = () => (
  <Glyph name="chevron.right" color={theme.tertiary} size={metrics.symbol.mark} />
);

export const openConversation = (item: TaskItem, ask?: string) => {
  closeDrawer();

  if ("subject" in item) {
    router.navigate({ pathname: "/tasks", params: { task: item.id, ask } });
  } else {
    router.navigate({ pathname: "/chat", params: { channel: item.id, ask } });
  }
};

type Visit = (id: TaskItem["id"], overview: boolean) => void;

const directWork = (channel: Channel, detail: ChannelDetail | undefined) => {
  const doing = activeWork(channel, [])?.doing[0];
  const latest = detail ? activityOf(detail, 1).rows[0] : undefined;
  const summary = detail ? leadOf(detail)?.text : channel.status;
  const action = doing === "Working" ? undefined : doing;
  const preview = action ?? latest?.text ?? summary ?? "";
  const heading = action === undefined ? `${channel.name} activity` : "Working now";

  return { heading, preview };
};

export const Overview = ({
  channel,
  children,
  detail,
  visit,
}: {
  channel: Channel;
  children: ReactElement | null;
  detail: ChannelDetail | undefined;
  visit: Visit;
}) => {
  const { channels, items, offline } = useTaskList(true);
  const general = channel.kind === "general";
  const groups = activityGroups(channel, items ?? [], channels ?? []);

  if (!general && items && !offline && !groups.length && detail) {
    return children;
  }

  const { heading, preview } = directWork(channel, detail);

  return (
    <>
      <Pressable
        testID="activity-direct"
        accessibilityRole="button"
        style={styles.row}
        onPress={() => {
          visit(channel.id, false);
        }}
      >
        <View style={styles.words}>
          <Text style={styles.name}>{heading}</Text>
          {preview ? (
            <Text numberOfLines={3} style={styles.note}>
              {plain(preview)}
            </Text>
          ) : null}
        </View>
        <Chevron />
      </Pressable>
      {groups.map(([id, lines]) => (
        <Group key={id ?? "standalone"} lines={lines} general={general} visit={visit} />
      ))}
      {offline ? <Text style={styles.note}>Couldn’t refresh tasks.</Text> : null}
      {!offline && items && !groups.length ? (
        <Text style={styles.note}>No tasks running or waiting for review.</Text>
      ) : null}
      {general && (
        <Pressable
          accessibilityRole="button"
          testID="activity-all"
          style={[styles.section, styles.row]}
          onPress={() => {
            closeDrawer();
            router.navigate("/tasks");
          }}
        >
          <Glyph name="list.bullet" color={theme.secondary} size={metrics.symbol.regular} />
          <Text style={[styles.name, styles.words]}>All tasks</Text>
          <Chevron />
        </Pressable>
      )}
    </>
  );
};

const MARKS = {
  needs: "asking",
  working: "running",
  failed: "failed",
  idle: "done",
  done: "done",
} as const;

const Group = ({
  lines,
  general,
  visit,
}: {
  lines: TaskLine[];
  general: boolean;
  visit: Visit;
}) => {
  const [all, setAll] = useState(false);
  const first = lines[0];

  if (!first) {
    return null;
  }

  const id = general && first.project !== undefined ? first.item.channelId : null;

  const title = general
    ? (first.project ?? (first.item.channelId ? "Other project" : "Standalone"))
    : "Tasks";

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole={id ? "button" : "header"}
        testID={id ? `activity-topic-${id}` : undefined}
        disabled={!id}
        style={styles.row}
        onPress={() => {
          if (id) {
            visit(id, true);
          }
        }}
      >
        <Text style={styles.name}>{title}</Text>
        {id && <Chevron />}
      </Pressable>
      {(general && !all ? lines.slice(0, 3) : lines).map(({ item, preview, name, sign, word }) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          testID={`activity-task-${item.id}`}
          style={styles.row}
          onPress={() => {
            if (sign === "needs") {
              openConversation(item);
            } else {
              visit(item.id, false);
            }
          }}
        >
          <LookMark look={MARKS[sign]} />
          <View style={styles.words}>
            <Text style={styles.title}>{name}</Text>
            {preview ? (
              <Text style={styles.note} numberOfLines={2}>
                {plain(preview)}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.note, { color: theme[SIGN_TONE[sign]] }]}>{word}</Text>
          <Chevron />
        </Pressable>
      ))}
      {general && lines.length > 3 && (
        <Pressable
          accessibilityRole="button"
          style={styles.row}
          onPress={() => {
            setAll(!all);
          }}
        >
          <Text style={styles.note}>{all ? "Show fewer" : `Show all ${lines.length} tasks`}</Text>
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: space[2],
    alignItems: "center",
    minHeight: metrics.tool,
    paddingVertical: space[2],
  },
  section: { borderTopColor: theme.hair, borderTopWidth: hairline, marginTop: space[3] },
  words: { flex: 1, gap: space[1] },
  name: { ...textOf("detail", "semibold"), color: theme.text },
  title: { ...textOf("body"), color: theme.text },
  note: { ...textOf("caption"), color: theme.secondary },
});
