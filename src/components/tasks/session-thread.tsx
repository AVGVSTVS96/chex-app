import { Column, Icon, Row, Spacer } from "@expo/ui";
import { ScrollView } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  defaultScrollAnchor,
  frame,
  monospacedDigit,
  onTapGesture,
  padding,
  scrollClipDisabled,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";

import { Markdown } from "@/components/markdown";
import { Header } from "@/components/tasks/bar";
import { Mark } from "@/components/tasks/mark";
import { useField } from "@/components/tasks/pages";
import { Failure, Faded, Waiting } from "@/components/tasks/parts";
import { Said, Sent } from "@/components/tasks/said";
import { Composer } from "@/components/tasks/thread";
import { KIND, Lead, Live, Output } from "@/components/tasks/trace";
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

  return time;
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
  onOpen,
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
  onOpen: (link: string) => void;
  onSend: (text: string, media: Picked[]) => void;
  onRetry: (sent: Sending) => void;
  onStop: () => void;
}) => {
  const field = useField();
  const title = titleOf(thread);
  const { link } = thread;
  const entries = task ? threadOf(task, chat) : [];
  const waits = task?.needs ?? "";

  return (
    <Column
      alignment="center"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "top" })]}
    >
      <Header
        title={title}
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
      {task ? (
        <Faded>
          <ScrollView
            showsIndicators={false}
            modifiers={[
              scrollClipDisabled(),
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
          accessibilityLabel(`${words}. ${open ? "Hides" : "Shows"} its steps`),
        ]}
      >
        {work.live ? <Mark state="working" /> : null}
        <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
          {doing ? (
            <Text
              numberOfLines={1}
              variant="detail"
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              {doing}
            </Text>
          ) : null}
          <Text
            numberOfLines={1}
            variant="caption"
            tone={work.live ? "secondary" : "tertiary"}
            modifiers={[monospacedDigit(), frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {words}
          </Text>
        </Column>
        <Icon name={open ? "chevron.down" : "chevron.right"} size={11} color={theme.tertiary} />
      </Row>
      {busy.map((one) => (
        <AgentCard key={one.id} agent={one} />
      ))}
      {open ? <Trail steps={work.steps} agents={agents} focus={focus} /> : null}
    </Column>
  );
};

const stepTime = (step: TaskStep, now: Date) => {
  const at = Date.parse(step.at);

  if (step.end !== undefined && step.end !== "") {
    return took(Date.parse(step.end) - at);
  }

  return step.state === "running" ? took(now.getTime() - at) : "";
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
  const now = useNow(steps.some((step) => step.state === "running"));

  return (
    <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
      {steps.map((step) => {
        const key = step.id ?? `${step.at} ${step.text}`;
        const agent = step.kind === "agent" ? agents.find((one) => one.id === step.id) : undefined;

        if (agent) {
          return <AgentCard key={key} agent={agent} opened={agent.id === focus} />;
        }

        return (
          <StepLine
            key={key}
            step={step}
            time={stepTime(step, now)}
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

const stepIcon = (step: TaskStep) => {
  if (step.state === "running") {
    return <Live />;
  }

  return (
    <Icon
      name={step.state === "failed" ? "exclamationmark.circle" : KIND[step.kind]}
      size={metrics.symbol.small}
      color={step.state === "failed" ? theme.danger : theme.tertiary}
    />
  );
};

const StepLine = ({
  step,
  time,
  open,
  onToggle,
}: {
  step: TaskStep;
  time: string;
  open: boolean;
  onToggle: () => void;
}) => {
  const words = step.kind === "think";
  const detail = step.detail ?? "";
  const result = step.result ?? "";
  const opens = words || detail !== "" || result !== "";
  const failed = step.state === "failed";

  return (
    <Row
      alignment="start"
      spacing={space[2]}
      modifiers={[
        padding({ leading: EDGE, trailing: EDGE, top: space[1], bottom: space[1] }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        contentShape(shapes.rectangle()),
        ...(opens ? [onTapGesture(onToggle)] : []),
      ]}
    >
      <Row
        alignment="center"
        spacing={0}
        modifiers={[frame({ width: metrics.list.mark, height: metrics.list.line })]}
      >
        {words ? null : stepIcon(step)}
      </Row>
      <Column alignment="start" spacing={0} modifiers={[frame({ maxWidth: Infinity })]}>
        {words ? (
          <Markdown
            inline
            lines={open ? undefined : 2}
            variant="detail"
            tone="secondary"
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {step.text}
          </Markdown>
        ) : (
          <Text
            {...(open ? {} : { numberOfLines: 1 })}
            variant="detail"
            tone={failed ? "danger" : "secondary"}
            paragraph
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            {step.text}
          </Text>
        )}
        {open && detail ? <Output lines={[detail]} wraps={4} tone="secondary" /> : null}
        {open && result ? (
          <Output
            lines={result.split("\n").slice(0, 6)}
            wraps={1}
            tone={failed ? "danger" : "tertiary"}
          />
        ) : null}
      </Column>
      {time ? (
        <Text numberOfLines={1} variant="caption" tone="tertiary" modifiers={[monospacedDigit()]}>
          {time}
        </Text>
      ) : null}
    </Row>
  );
};

const AgentCard = ({ agent, opened = false }: { agent: AgentTrail; opened?: boolean }) => {
  const [open, setOpen] = useState(opened);
  const working = agent.state === "working";
  const now = useNow(working);
  const meta = agentMeta(agent, now);
  const newest = working ? (agent.line ?? agent.steps[0]?.text ?? "") : "";
  const result = working ? "" : (agent.result ?? "");
  const under = newest || result;

  return (
    <Column
      alignment="start"
      spacing={0}
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "leading" }),
        background(theme.surface),
        clipShape("roundedRectangle", radius.control),
        padding({
          leading: EDGE - space[1],
          trailing: EDGE - space[1],
          top: space[1],
          bottom: space[1],
        }),
      ]}
    >
      <Row
        alignment="start"
        spacing={space[2]}
        modifiers={[
          padding({ leading: space[3], trailing: space[4], top: space[3], bottom: space[3] }),
          frame({ maxWidth: Infinity, alignment: "leading" }),
          contentShape(shapes.rectangle()),
          onTapGesture(() => {
            setOpen(!open);
          }),
          accessibilityLabel(
            `${agent.label}, ${meta || agent.state}. ${open ? "Hides" : "Shows"} what it did`,
          ),
        ]}
      >
        <Row
          alignment="center"
          spacing={0}
          modifiers={[frame({ width: metrics.list.mark, height: metrics.list.line })]}
        >
          <Lead state={agent.state} />
        </Row>
        <Column alignment="start" spacing={space[0.5]} modifiers={[frame({ maxWidth: Infinity })]}>
          <Row alignment="start" spacing={space[2]} modifiers={[frame({ maxWidth: Infinity })]}>
            <Text
              numberOfLines={2}
              variant="detail"
              weight="medium"
              paragraph
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              {agent.label}
            </Text>
            {meta ? (
              <Text
                numberOfLines={1}
                variant="caption"
                tone="tertiary"
                modifiers={[monospacedDigit()]}
              >
                {meta}
              </Text>
            ) : null}
          </Row>
          {under ? (
            <Markdown
              inline
              lines={open ? undefined : 2}
              variant="detail"
              tone="secondary"
              modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
            >
              {under}
            </Markdown>
          ) : null}
        </Column>
      </Row>
      {open && agent.steps.length ? (
        <Column alignment="start" spacing={0} modifiers={[padding({ bottom: space[2] })]}>
          <Trail steps={agent.steps.toReversed().filter((step) => step.kind !== "say")} />
        </Column>
      ) : null}
    </Column>
  );
};
