import { Column, Icon, Row, Spacer } from "@expo/ui";
import { Circle, ScrollView } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  defaultScrollAnchor,
  foregroundStyle,
  frame,
  monospacedDigit,
  onTapGesture,
  padding,
  scrollClipDisabled,
  scrollDismissesKeyboard,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import type { ReactNode } from "react";

import { Markdown } from "@/components/markdown";
import { Header } from "@/components/tasks/bar";
import { Composer } from "@/components/tasks/composer";
import { Mark } from "@/components/tasks/mark";
import { Output } from "@/components/tasks/output";
import { useField } from "@/components/tasks/pages";
import { Failure, Faded, Waiting } from "@/components/tasks/parts";
import { Said, Sent } from "@/components/tasks/said";
import { useNow } from "@/hooks/use-now";
import type { Answered } from "@/hooks/use-watch";
import type { Sending } from "@/live/chat";
import { placeOf, titleOf } from "@/live/inbox";
import type { Picked } from "@/live/media";
import { agentMeta, atWork, taskTime, took } from "@/live/tasks";
import type { AgentTrail, Chat, Task, TaskRow, TaskStep } from "@/live/tasks";
import { agentsIn, dayLabel, doingIn, threadOf, workSpan, workWords } from "@/live/thread";
import type { Entry } from "@/live/thread";
import { theme } from "@/theme";
import { Text } from "@/ui/text";
import { metrics, radius, space } from "@/ui/tokens";

type Work = Extract<Entry, { kind: "work" }>;

const EDGE = metrics.list.inset;

export const statusOf = (thread: TaskRow) => {
  const agents = atWork(thread.agents).length;
  const time = taskTime(thread);

  if (thread.state === "needs") {
    return `Waiting on you · ${time}`;
  }

  if (thread.state === "working") {
    return ["Working", time, agents ? `${agents} agent${agents === 1 ? "" : "s"}` : ""]
      .filter(Boolean)
      .join(" · ");
  }

  return `Idle · ${time}`;
};

export const ThreadHead = ({
  thread,
  onOpen,
}: {
  thread: TaskRow;
  onOpen: (link: string) => void;
}) => {
  const { link } = thread;

  return (
    <Header
      title={titleOf(thread)}
      subtitle={statusOf(thread)}
      door={
        link === undefined || link === ""
          ? undefined
          : {
              place: placeOf(thread.app),
              onPress: () => {
                onOpen(link);
              },
            }
      }
    />
  );
};

export const SessionThread = ({
  thread,
  task,
  answered,
  chat,
  pending,
  failed,
  agent,
  foot,
  onSend,
  onRetry,
  onStop,
}: {
  thread: TaskRow;
  task: Task | undefined;
  answered: Answered;
  chat: Chat | undefined;
  pending: Sending[];
  failed: string | undefined;
  agent: string | null;
  foot: number;
  onSend: (text: string, media: Picked[]) => void;
  onRetry: (sent: Sending) => void;
  onStop: () => void;
}) => {
  const field = useField();
  const title = titleOf(thread);
  const entries = task ? threadOf(task, chat) : [];
  const waits = task?.needs ?? "";

  return (
    <Column
      alignment="center"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      {task ? (
        <Faded>
          <ScrollView
            showsIndicators={false}
            modifiers={[
              scrollClipDisabled(),
              scrollDismissesKeyboard("immediately"),
              defaultScrollAnchor("bottom"),
              accessibilityIdentifier("thread-messages"),
              frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" }),
            ]}
          >
            <Column
              alignment="start"
              spacing={space[5]}
              modifiers={[
                padding({ top: space[5], bottom: space[5] }),
                contentShape(shapes.rectangle()),
                onTapGesture(() => field.current?.blur()),
              ]}
            >
              {!entries.length && !pending.length && !waits ? (
                <Text
                  variant="detail"
                  tone="tertiary"
                  modifiers={[padding({ top: space[10] }), frame({ maxWidth: Infinity })]}
                >
                  Nothing here yet
                </Text>
              ) : null}
              {entries.map((entry) => (
                <Shown key={entry.key} entry={entry} agents={task.agents} focus={agent} />
              ))}
              {waits ? <Asked question={waits} /> : null}
              {pending.map((sent) => (
                <Sent
                  key={sent.key}
                  sent={sent}
                  onRetry={() => {
                    onRetry(sent);
                  }}
                />
              ))}
            </Column>
          </ScrollView>
        </Faded>
      ) : (
        <Column
          alignment="center"
          spacing={0}
          modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
        >
          <Waiting {...answered} gone="This task isn’t there any more." />
        </Column>
      )}
      <Failure
        text={failed}
        modifiers={[padding({ leading: EDGE, trailing: EDGE, top: space[2] })]}
      />
      {chat?.sends === false ? (
        <Spacer modifiers={[frame({ height: Math.max(space[4], foot) })]} />
      ) : (
        <Composer
          key={thread.id}
          field={field}
          draft={`thread:${thread.id}`}
          title={title}
          working={thread.running && !pending.some((sent) => !sent.failed)}
          focus={false}
          foot={foot}
          onSend={onSend}
          onStop={onStop}
        />
      )}
    </Column>
  );
};

const Shown = ({
  entry,
  agents,
  focus,
}: {
  entry: Entry;
  agents: AgentTrail[];
  focus: string | null;
}) => {
  if (entry.kind === "said") {
    return <Said turn={entry.turn} />;
  }

  if (entry.kind === "day") {
    return (
      <Text variant="caption" tone="tertiary" modifiers={[frame({ maxWidth: Infinity })]}>
        {dayLabel(entry.at)}
      </Text>
    );
  }

  return <Worked work={entry} agents={agents} focus={focus} />;
};

const Asked = ({ question }: { question: string }) => (
  <Column
    alignment="start"
    spacing={space[1]}
    modifiers={[
      padding({ leading: space[4], trailing: space[4], top: space[3], bottom: space[3] }),
      frame({ maxWidth: Infinity, alignment: "leading" }),
      background(theme.accentMuted),
      clipShape("roundedRectangle", radius.control),
      padding({ leading: EDGE - space[1], trailing: EDGE - space[1] }),
    ]}
  >
    <Text variant="caption" weight="medium" tone="accent">
      Waiting on you
    </Text>
    <Markdown modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}>
      {question}
    </Markdown>
  </Column>
);

const Worked = ({
  work,
  agents,
  focus,
}: {
  work: Work;
  agents: AgentTrail[];
  focus: string | null;
}) => {
  const ran = agentsIn(work);
  const [open, setOpen] = useState(focus !== null && ran.includes(focus));
  const now = useNow(work.live);
  const words = workWords(work, took(workSpan(work, now)));
  const doing = work.live ? doingIn(work) : "";
  const busy = work.live && !open ? atWork(agents.filter((one) => ran.includes(one.id))) : [];

  return (
    <Column alignment="start" spacing={space[2]} modifiers={[frame({ maxWidth: Infinity })]}>
      <Row
        alignment="center"
        spacing={space[2]}
        modifiers={[
          padding({ leading: EDGE, trailing: EDGE, top: space[1], bottom: space[1] }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          contentShape(shapes.rectangle()),
          onTapGesture(() => {
            setOpen(!open);
          }),
          accessibilityLabel(`${words}. ${open ? "Hides" : "Shows"} what it did`),
        ]}
      >
        {work.live ? <Mark state="working" /> : null}
        <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
          {doing ? (
            <Text
              numberOfLines={1}
              variant="detail"
              weight="medium"
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              {doing}
            </Text>
          ) : null}
          <Text
            numberOfLines={1}
            variant="caption"
            tone="secondary"
            modifiers={[monospacedDigit(), frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {words}
          </Text>
        </Column>
        <Icon name={open ? "chevron.down" : "chevron.right"} size={11} color={theme.tertiary} />
      </Row>
      {busy.map((one) => (
        <Card key={one.id}>
          <AgentDid agent={one} />
        </Card>
      ))}
      {open ? (
        <Card>
          <Trail steps={work.steps} agents={agents} focus={focus} />
        </Card>
      ) : null}
    </Column>
  );
};

const Card = ({ children }: { children: ReactNode }) => (
  <Column
    alignment="start"
    spacing={0}
    modifiers={[
      padding({ top: space[2], bottom: space[2] }),
      frame({ maxWidth: Infinity, alignment: "leading" }),
      background(theme.surface),
      clipShape("roundedRectangle", radius.control),
      padding({ leading: EDGE - space[1], trailing: EDGE - space[1] }),
    ]}
  >
    {children}
  </Column>
);

type Ticked = "done" | "working" | "failed" | "stopped" | "note";

const TICKS = {
  done: { icon: "checkmark.circle.fill", ink: theme.secondary },
  failed: { icon: "exclamationmark.circle.fill", ink: theme.danger },
  stopped: { icon: "stop.circle.fill", ink: theme.tertiary },
} as const;

const Tick = ({ state }: { state: Ticked }) => {
  if (state === "working") {
    return <Mark state="working" />;
  }

  if (state === "note") {
    return (
      <Circle
        modifiers={[frame({ width: space[1], height: space[1] }), foregroundStyle(theme.tertiary)]}
      />
    );
  }

  return (
    <Icon name={TICKS[state].icon} size={metrics.symbol.row - space[1]} color={TICKS[state].ink} />
  );
};

const Did = ({
  state,
  title,
  sub = "",
  open,
  label,
  onToggle,
  children,
}: {
  state: Ticked;
  title: string;
  sub?: string;
  open: boolean;
  label?: string;
  onToggle?: (() => void) | undefined;
  children?: ReactNode;
}) => {
  const note = state === "note";

  return (
    <Row
      alignment="start"
      spacing={space[3]}
      modifiers={[
        padding({ leading: space[3], trailing: space[4], top: space[2], bottom: space[2] }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        contentShape(shapes.rectangle()),
        ...(onToggle ? [onTapGesture(onToggle)] : []),
        ...(label === undefined ? [] : [accessibilityLabel(label)]),
      ]}
    >
      <Row
        alignment="center"
        spacing={0}
        modifiers={[frame({ width: metrics.list.mark, height: metrics.list.line })]}
      >
        <Tick state={state} />
      </Row>
      <Column alignment="start" spacing={space[0.5]} modifiers={[frame({ maxWidth: Infinity })]}>
        {note ? (
          <Markdown
            inline
            lines={open ? undefined : 3}
            variant="detail"
            tone="secondary"
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {title}
          </Markdown>
        ) : (
          <Text
            {...(open ? {} : { numberOfLines: 2 })}
            variant="detail"
            weight={state === "working" ? "medium" : "regular"}
            tone={state === "stopped" ? "secondary" : "text"}
            paragraph
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {title}
          </Text>
        )}
        {sub ? (
          <Markdown
            inline
            lines={open ? undefined : 2}
            variant="caption"
            tone="secondary"
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {sub}
          </Markdown>
        ) : null}
        {children}
      </Column>
    </Row>
  );
};

const ALONE: AgentTrail[] = [];

const Trail = ({
  steps,
  agents = ALONE,
  focus = null,
}: {
  steps: TaskStep[];
  agents?: AgentTrail[];
  focus?: string | null;
}) => {
  const [opened, setOpened] = useState<string | null>(null);

  return (
    <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
      {steps.map((step) => {
        const key = step.id ?? `${step.at} ${step.text}`;
        const agent = step.kind === "agent" ? agents.find((one) => one.id === step.id) : undefined;

        if (agent) {
          return <AgentDid key={key} agent={agent} opened={agent.id === focus} />;
        }

        return (
          <StepDid
            key={key}
            step={step}
            open={opened === key}
            onToggle={() => {
              setOpened(opened === key ? null : key);
            }}
          />
        );
      })}
    </Column>
  );
};

const stateOf = (step: TaskStep): Ticked => {
  if (step.kind === "think") {
    return "note";
  }

  return step.state === "running" ? "working" : (step.state ?? "done");
};

const StepDid = ({
  step,
  open,
  onToggle,
}: {
  step: TaskStep;
  open: boolean;
  onToggle: () => void;
}) => {
  const detail = step.detail ?? "";
  const result = (step.result ?? "").trim();
  const lines = result.split("\n");
  const more = step.kind === "think" || detail !== "" || lines.length > 1;

  return (
    <Did
      state={stateOf(step)}
      title={step.text}
      sub={open ? "" : (lines[0] ?? "")}
      open={open}
      onToggle={more ? onToggle : undefined}
    >
      {open && detail ? <Output lines={[detail]} wraps={4} tone="secondary" /> : null}
      {open && result ? (
        <Output
          lines={lines.slice(0, 8)}
          wraps={1}
          tone={step.state === "failed" ? "danger" : "tertiary"}
        />
      ) : null}
    </Did>
  );
};

const AgentDid = ({ agent, opened = false }: { agent: AgentTrail; opened?: boolean }) => {
  const [open, setOpen] = useState(opened);
  const working = agent.state === "working";
  const now = useNow(working);
  const meta = agentMeta(agent, now);
  const newest = working ? (agent.line ?? agent.steps[0]?.text ?? "") : (agent.result ?? "");
  const steps = agent.steps.toReversed().filter((step) => step.kind !== "say");

  return (
    <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
      <Did
        state={agent.state}
        title={[agent.label, meta].filter(Boolean).join(" · ")}
        sub={newest}
        open={open}
        label={`${agent.label}, ${meta || agent.state}. ${open ? "Hides" : "Shows"} what it did`}
        onToggle={() => {
          setOpen(!open);
        }}
      />
      {open && steps.length ? (
        <Column
          alignment="start"
          spacing={0}
          modifiers={[padding({ leading: metrics.list.mark }), frame({ maxWidth: Infinity })]}
        >
          <Trail steps={steps} />
        </Column>
      ) : null}
    </Column>
  );
};
