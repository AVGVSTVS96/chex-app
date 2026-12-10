import { Column, Icon, Row } from "@expo/ui";
import { List, Rectangle, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityLabel,
  animation,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  id,
  listStyle,
  padding,
  scrollClipDisabled,
  scrollContentBackground,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect, useMemo } from "react";

import { CheckRow, PicksRow, TopicHead } from "@/archive/hex/inbox";
import { Search, SearchButton, Tabs } from "@/archive/hex/list-head";
import { EntryRow, ProjectRow } from "@/archive/hex/rows";
import { PageBar, useChrome } from "@/components/tasks/bar";
import type { Tint } from "@/components/tasks/mark";
import { useField } from "@/components/tasks/pages";
import type { Pages, Spot } from "@/components/tasks/pages";
import { Empty, Faded, Loading, StageHead, UNREACHED, listRow } from "@/components/tasks/parts";
import type { Feel } from "@/components/tasks/parts";
import type { useAsks } from "@/hooks/use-asks";
import type { Counts } from "@/hooks/use-tasks";
import type { Ask, AskOption } from "@/live/asks";
import {
  TABS,
  doneIn,
  picksOf,
  search,
  whyOf,
  stageCounts,
  stageTopics,
  tabEntries,
  homeOf,
  pageOf,
  taskOf,
  topicIn,
  topicsOf,
} from "@/live/inbox";
import type { Entry, PageId, Stage, Tab, Tile, Topic } from "@/live/inbox";
import { silentSince } from "@/live/tasks";
import type { TaskRow } from "@/live/tasks";
import { motion, rowsKey } from "@/motion";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { breakpoint, mask, metrics, space } from "@/ui/tokens";

import { Fits } from "../../../modules/rows";

const EMPTY: Record<Tab, string> = {
  all: "Nothing from hex yet",
  needs: "Nothing waits on you",
  working: "Nothing is working",
  done: "Nothing done in the last day",
  quiet: "Nothing is quiet",
};

type Yours = ReturnType<typeof useAsks>;

export const ListPage = ({
  open,
  stage,
  pages,
  spot,
  tasks,
  entries,
  heard,
  offline,
  current,
  yours,
  feel,
  onAnswer,
  onUndo,
  onOpenTile,
  onGoThrough,
  onCounts,
}: {
  open: boolean;
  stage: Tab;
  pages: Pages;
  spot: Spot;
  tasks: TaskRow[] | undefined;
  entries: Entry[];
  heard: string | undefined;
  offline: boolean;
  current: boolean;
  yours: Yours;
  feel: Feel;
  onAnswer: (ask: Ask, option: AskOption) => void;
  onUndo: (ask: Ask) => void;
  onOpenTile: (tile: Tile) => void;
  onGoThrough: () => void;
  onCounts: (counts: Counts | undefined) => void;
}) => {
  const { back } = useChrome();
  const { query } = pages;

  const setQuery = (next: string | null) => {
    pages.go({ to: "search", query: next });
  };

  const counts = stageCounts(entries, yours.answered);
  const { loaded, behind, unreachable } = statusOf(yours, tasks, offline);
  const { needs, working } = counts;
  const counted = open && loaded && current && yours.current;
  useEffect(() => {
    if (!counted) {
      return;
    }

    onCounts({ needs, working });

    return () => {
      onCounts(undefined);
    };
  }, [counted, needs, working, onCounts]);

  const shown = useMemo(
    () => (query === null ? tabEntries(entries, stage) : search(entries, query)),
    [entries, stage, query],
  );

  const topics = useMemo(
    () => (query === null ? stageTopics(entries, stage) : topicsOf(shown, entries)),
    [shown, entries, query, stage],
  );

  const picks = picksOf(entries, yours.answered);
  const searching = query !== null;
  const needsTab = !searching && stage === "needs";
  const { beside, apart, selected, openTopic } = besideOf(pages, shown, entries);
  const unopened = unopenedOf(pages, firstPage(searching, shown, topics, tasks));
  useEffect(() => {
    if (open && unopened !== null) {
      pages.go({ to: "topic", id: unopened });
    }
  }, [open, unopened]);

  const searchField = useField();

  const openPage = (page: PageId, row?: string) => {
    feel.tick();
    searchField.current?.blur();
    pages.go({ to: "topic", id: page, row });
  };

  const chooseStage = (next: Tab) => {
    feel.tick();
    pages.go({ to: "stage", stage: next });
    const lead = stageTopics(entries, next).at(0);

    if (beside) {
      pages.go({ to: "topic", id: lead ? homeOf(pageOf(lead), tasks) : null });
    }
  };

  const startSearch = () => {
    feel.tick();
    setQuery("");
  };

  const actions = {
    selected,
    answered: yours.answered,
    onOpen: openPage,
    onOpenTile,
    onAnswer,
    onUndo,
    onDismiss: (ask: Ask) => {
      feel.tap();
      yours.dismiss(ask);
    },
    onAgain: (ask: Ask) => {
      feel.tap();
      yours.again(ask);
    },
    onAct: (item: string) => {
      feel.tap();
      void yours.act(item);
    },
    onRead: (item: string) => {
      feel.tick();
      void yours.read(item);
    },
  };

  const loading = loaded ? null : <Loading />;
  const tabs = { counts, stage, unknown: !loaded, onChange: chooseStage };

  const under = needsTab && yours.open.length > 0 ? goThroughHeight(spot.foot) : 0;

  return (
    <Column
      alignment="start"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      {searching ? (
        <Search
          field={searchField}
          query={query}
          onChange={setQuery}
          onCancel={() => {
            feel.tick();
            setQuery(null);
          }}
        />
      ) : (
        <Fits>
          <Tabs
            {...tabs}
            title="Tasks"
            back={back}
            onSearch={startSearch}
            modifiers={[frame({ minWidth: breakpoint.beside })]}
          />
          <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
            <PageBar
              title="Tasks"
              large
              back={back}
              trailing={<SearchButton onPress={startSearch} />}
            />
            <Tabs {...tabs} />
          </Column>
        </Fits>
      )}
      <ZStack alignment="bottom" modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
        <Faded under={under}>
          <List
            modifiers={[
              listStyle("plain"),
              scrollContentBackground("hidden"),
              scrollClipDisabled(),
              frame({ maxWidth: metrics.readable, maxHeight: Infinity }),
              animation(
                motion.list,
                rowsKey(shown.map((entry) => `${entry.id}:${yours.answered[entry.id] ?? ""}`)),
              ),
              id(searching ? "search" : stage),
            ]}
          >
            {behind ? <Behind heard={[heard, yours.heard]} /> : null}
            {needsTab && picks.length > 1 ? (
              <PicksRow
                n={picks.length}
                selected={apart === "picks"}
                onOpen={() => {
                  feel.tick();
                  pages.go({ to: "picks" });
                }}
              />
            ) : null}
            {topics.flatMap((topic, at) => {
              if (!searching) {
                return [
                  ...(stage === "all" ? stageHead(topic, topics[at - 1]) : []),
                  <ProjectRow
                    key={(stage === "done" ? topic.entries[0]?.id : undefined) ?? topic.name}
                    topic={topic}
                    selected={
                      stage === "done" ? pageOf(topic) === pages.task : topic.name === openTopic
                    }
                    onOpen={() => {
                      openPage(homeOf(pageOf(topic), tasks), topic.entries[0]?.id);
                    }}
                  />,
                ];
              }

              const lead = topic.entries.map(taskOf).find(Boolean);

              return [
                <TopicHead
                  key={`${topic.name}:head`}
                  topic={topic}
                  onPress={() => {
                    openPage(homeOf(lead ?? pageOf(topic), tasks));
                  }}
                />,
                ...topic.entries.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} why={whyOf(entry, query)} {...actions} />
                )),
              ];
            })}
            {needsTab && yours.list?.check ? (
              <CheckRow
                check={yours.list.check}
                selected={apart === "check"}
                onPress={() => {
                  feel.tick();
                  pages.go({ to: "check" });
                }}
              />
            ) : null}
            {loaded && !topics.length ? <Empty text={emptyText(query, stage)} /> : null}
            {unreachable ? <Empty text={UNREACHED} /> : loading}
            <Room under={under} />
          </List>
        </Faded>
        {under > 0 ? (
          <GoThrough
            foot={spot.foot}
            onPress={() => {
              feel.tick();
              onGoThrough();
            }}
          />
        ) : null}
      </ZStack>
    </Column>
  );
};

const HEAD_TINT: Record<Stage, Tint> = {
  needs: "needs",
  working: "working",
  done: "settled",
  quiet: "settled",
};

const stageHead = (topic: Topic, before: Topic | undefined) => {
  const stage = topic.entries[0]?.stage;

  if (stage === undefined || stage === before?.entries[0]?.stage) {
    return [];
  }

  return [
    <StageHead
      key={`${stage}:head`}
      tint={HEAD_TINT[stage]}
      title={TABS.find((tab) => tab.key === stage)?.title ?? stage}
      gap={{ top: before ? space[5] : space[1], bottom: space[1] }}
    />,
  ];
};

const statusOf = (yours: Yours, tasks: TaskRow[] | undefined, offline: boolean) => {
  const loaded = !!(yours.list && tasks);
  const away = offline || yours.offline;

  return { loaded, behind: loaded && away, unreachable: away && !loaded };
};

const besideOf = (pages: Pages, shown: Entry[], entries: Entry[]) => {
  const beside = pages.shape !== "one";
  const [lead] = pages.path;
  const apart = beside && (lead === "picks" || lead === "check") ? lead : undefined;

  if (!beside || apart !== undefined) {
    return { beside, apart, selected: null, openTopic: undefined };
  }

  return {
    beside,
    apart,
    selected: selectedIn(shown, pages),
    openTopic: entries.find((entry) => taskOf(entry) === pages.task)?.topic ?? topicIn(pages.task),
  };
};

const unopenedOf = ({ shape, path, task, ask }: Pages, first: PageId | undefined) =>
  shape === "one" || path.length > 0 || (task === null && ask !== null)
    ? null
    : (task ?? first ?? null);

const firstPage = (
  searching: boolean,
  shown: Entry[],
  topics: Topic[],
  tasks: TaskRow[] | undefined,
) => {
  const top = topics.at(0);

  return searching ? shown.map(taskOf).find(Boolean) : top && homeOf(pageOf(top), tasks);
};

const selectedIn = (shown: Entry[], { task, row }: Pages) =>
  (
    shown.find((entry) => entry.id === doneIn(task)) ??
    shown.find((entry) => entry.id === row && taskOf(entry) === task) ??
    shown.find((entry) => taskOf(entry) === task)
  )?.id ?? null;

const emptyText = (query: string | null, stage: Tab) =>
  query === null || query === "" ? EMPTY[stage] : "Nothing matches";

const Behind = ({ heard }: { heard: (string | undefined)[] }) => (
  <Text
    variant="caption"
    tone="tertiary"
    modifiers={[
      padding({ leading: metrics.list.inset, top: space[2], bottom: space[2] }),
      frame({ maxWidth: Infinity, alignment: "leading" }),
      ...listRow(),
    ]}
  >
    {silentSince(heard)}
  </Text>
);

export const goThroughHeight = (foot: number) =>
  space[3] + metrics.pill.height + Math.max(space[4], foot);

const Room = ({ under }: { under: number }) =>
  under > 0 ? (
    <Rectangle
      modifiers={[
        frame({ height: under + metrics.list.rest }),
        frame({ maxWidth: Infinity }),
        foregroundStyle(mask.hidden),
        accessibilityHidden(true),
        ...listRow(),
      ]}
    />
  ) : null;

const GoThrough = ({ foot, onPress }: { foot: number; onPress: () => void }) => (
  <Row
    alignment="center"
    spacing={0}
    onPress={onPress}
    modifiers={[
      frame({ height: metrics.pill.height }),
      frame({ maxWidth: metrics.readable }),
      background(theme.fill),
      clipShape("capsule"),
      contentShape(shapes.capsule()),
      padding({
        leading: space[4],
        trailing: space[4],
        top: space[3],
        bottom: Math.max(space[4], foot),
      }),
      frame({ maxWidth: Infinity }),
      accessibilityLabel("Go through them with hex"),
    ]}
  >
    <Fits modifiers={[frame({ maxWidth: Infinity })]}>
      <Row alignment="center" spacing={metrics.pill.gap}>
        <Icon name="bubble.left.and.bubble.right" size={metrics.symbol.bar} color={theme.text} />
        <Text variant="headline">Go through them with hex</Text>
      </Row>
      <Text numberOfLines={1} variant="headline">
        Go through with hex
      </Text>
    </Fits>
  </Row>
);
