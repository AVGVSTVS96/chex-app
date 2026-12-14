import * as z from "zod/mini";

import { timeOfDay } from "./calls";
import { Shared } from "./media";

export const SessionId = z
  .string()
  .check(z.regex(/^hs_\S+$/u))
  .brand<"SessionId">();

export type SessionId = z.infer<typeof SessionId>;

export const WorkId = z
  .string()
  .check(z.regex(/^tk_\S+$/u))
  .brand<"WorkId">();

export type WorkId = z.infer<typeof WorkId>;

const StepKind = z.catch(
  z.enum(["think", "say", "plan", "run", "read", "edit", "search", "web", "agent", "tool"]),
  "tool",
);

export type StepKind = z.infer<typeof StepKind>;

export const TaskStep = z.object({
  id: z.optional(z.string()),
  at: z.string(),
  end: z.optional(z.string()),
  kind: StepKind,
  text: z.string(),
  state: z.catch(z.optional(z.enum(["running", "done", "failed"])), undefined),
  detail: z.optional(z.string()),
  result: z.optional(z.string()),
  agent: z.optional(z.string()),
});

export type TaskStep = z.infer<typeof TaskStep>;

const AgentState = z.catch(z.enum(["working", "done", "failed", "stopped"]), "done");

type AgentState = z.infer<typeof AgentState>;

const agentFields = {
  id: z.string(),
  label: z.string(),
  state: AgentState,
  who: z.optional(z.string()),
  since: z.optional(z.string()),
  end: z.optional(z.string()),
  line: z.optional(z.string()),
  result: z.optional(z.string()),
  link: z.optional(z.string()),
  model: z.optional(z.string()),
};

export const AgentTrail = z.object({ ...agentFields, steps: z.array(TaskStep) });

export type AgentTrail = z.infer<typeof AgentTrail>;

export const ReplyFile = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  size: z.number(),
});

export type ReplyFile = z.infer<typeof ReplyFile>;

const Speaker = z.catch(z.enum(["me", "chex"]), "chex");

const Quote = z.object({ id: z.optional(z.string()), from: Speaker, text: z.string() });

export type Quote = z.infer<typeof Quote>;

export type ReplyTarget = Quote & { id: string };

export const OpenAsk = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  multiple: z.boolean(),
  pick: z.optional(z.string()),
  url: z.optional(z.string()),
  expiresAt: z.optional(z.string()),
});

const AskTurn = z.object({
  ...OpenAsk.shape,
  state: z.catch(z.enum(["open", "answered", "dismissed", "expired", "closed"]), "closed"),
  choices: z.optional(z.array(z.string())),
  text: z.optional(z.string()),
});

export type AskTurn = z.infer<typeof AskTurn>;

const ChatTurn = z.object({
  id: z.optional(z.string()),
  key: z.optional(z.string()),
  cancelled: z.optional(z.boolean()),
  uncertain: z.optional(z.boolean()),
  answerTo: z.optional(z.string()),
  readOnly: z.optional(z.boolean()),
  from: Speaker,
  text: z.string(),
  at: z.optional(z.string()),
  media: z.optional(z.array(Shared)),
  via: z.optional(
    z.object({
      kind: z.catch(z.enum(["channel", "call", "task"]), "channel"),
      id: z.string(),
      name: z.string(),
      forwarded: z.boolean(),
    }),
  ),
  files: z.optional(z.array(ReplyFile)),
  task: z.optional(
    z.object({
      id: WorkId,
      kind: z.enum(["started", "ask", "ready"]),
      askId: z.optional(z.string()),
    }),
  ),
  replyTo: z.optional(Quote),
  ask: z.optional(AskTurn),
});

export type ChatTurn = z.infer<typeof ChatTurn>;

export const Chat = z.object({
  session: z.optional(SessionId),
  version: z.number(),
  sends: z.boolean(),
  total: z.number(),
  turns: z.array(ChatTurn),
  waiting: z.array(z.object({ key: z.string(), text: z.string(), at: z.string() })),
});

export type Chat = z.infer<typeof Chat>;

export const taskTime = (
  task: { state: "needs" | "working" | "idle" | "failed"; since: string; at: string },
  now = new Date(),
) => {
  if (task.state === "working") {
    return duration(now.getTime() - Date.parse(task.since));
  }

  return clock(new Date(task.state === "needs" ? task.since : task.at), now);
};

export const clock = (at: Date, now = new Date()) => {
  if (at.getTime() >= startOfDay(now)) {
    return timeOfDay(at.toISOString());
  }

  return at.toLocaleDateString([], { month: "short", day: "numeric" });
};

const duration = (ms: number) => {
  const minutes = Math.max(0, Math.round(ms / 60_000));

  if (minutes < 1) {
    return "now";
  }

  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.round(minutes / 60);

  return hours < 24 ? `${hours} hr` : `${Math.round(hours / 24)} d`;
};

export const took = (ms: number) => {
  const seconds = Math.max(1, Math.round(ms / 1000));

  return seconds < 60 ? `${seconds}s` : duration(ms);
};

const started = (agent: AgentTrail) =>
  agent.since === undefined || agent.since === "" ? 0 : Date.parse(agent.since);

const ended = (agent: AgentTrail) =>
  agent.end === undefined || agent.end === "" ? started(agent) : Date.parse(agent.end);

const inOrder = <A extends AgentTrail>(agents: A[]) => [
  ...agents.filter((agent) => agent.state === "working").sort((a, b) => started(b) - started(a)),
  ...agents.filter((agent) => agent.state !== "working").sort((a, b) => ended(b) - ended(a)),
];

export const agentsInOrder = <A extends AgentTrail>(agents: A[]) => {
  const retried = (agent: A) =>
    agent.state === "stopped" &&
    agents.some((other) => other.label === agent.label && started(other) > started(agent));

  return {
    shown: inOrder(agents.filter((agent) => !retried(agent))),
    tries: inOrder(agents.filter(retried)),
  };
};

export const startOfDay = (now: Date) => {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);

  return day.getTime();
};
