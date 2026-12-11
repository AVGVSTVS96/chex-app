import * as z from "zod/mini";

import { AgentTrail, ReplyFile, TaskId, TaskStep, taskTime } from "./tasks";

export const ChannelId = z.string().brand<"ChannelId">();

export type ChannelId = z.infer<typeof ChannelId>;

export const ChannelLive = z.object({
  state: z.catch(z.enum(["needs", "working", "idle"]), "idle"),
  running: z.boolean(),
  line: z.string(),
  at: z.string(),
  since: z.string(),
  agents: z.object({ working: z.number(), total: z.number() }),
  doing: z.optional(z.string()),
  progress: z.optional(z.object({ done: z.number(), total: z.number() })),
  failed: z.optional(z.boolean()),
  cut: z.optional(z.boolean()),
});

export type ChannelLive = z.infer<typeof ChannelLive>;

export const Channel = z.object({
  id: ChannelId,
  name: z.string(),
  kind: z.catch(z.enum(["general", "channel"]), "channel"),
  session: TaskId,
  status: z.nullable(z.string()),
  archived: z.boolean(),
  updatedAt: z.string(),
  bindings: z.array(
    z.object({ platform: z.string(), link: z.nullable(z.string()), primary: z.boolean() }),
  ),
  live: z.optional(ChannelLive),
});

export type Channel = z.infer<typeof Channel>;

export const ChannelList = z.object({ version: z.number(), channels: z.array(Channel) });

export type ChannelList = z.infer<typeof ChannelList>;

export const Made = z.object({ channel: Channel });

const StatusStep = z.object({
  title: z.string(),
  state: z.catch(z.enum(["pending", "in_progress", "waiting", "done"]), "pending"),
  note: z.optional(z.string()),
});

const Ask = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()),
  multiple: z.boolean(),
  pick: z.optional(z.string()),
});

export type Ask = z.infer<typeof Ask>;

export type StatusStep = z.infer<typeof StatusStep>;

export const ChannelDetail = z.object({
  version: z.number(),
  channel: Channel,
  steps: z.array(TaskStep),
  workers: z.array(AgentTrail),
  status: z.optional(
    z.object({ summary: z.string(), steps: z.optional(z.array(StatusStep)), at: z.string() }),
  ),
  ask: z.optional(Ask),
  files: z.array(ReplyFile),
});

export type ChannelDetail = z.infer<typeof ChannelDetail>;

export const generalOf = (channels: Channel[]) =>
  channels.find((channel) => channel.kind === "general");

// WHY: only General is a channel yet. `kind === "channel"` is still every legacy task topic, which Tasks lists, until chex splits /tasks from /channels.
export const sidebarChannelsOf = (channels: Channel[]) =>
  channels.filter((channel) => channel.kind === "general");

export type Sign = "needs" | "failed" | "working" | "idle" | "done";

// WHY: a channel has one sign on every screen. An open question leads, and a turn that failed counts as stopped whatever its state says, since the server can leave a session working after it has exited.
export const signOf = ({ archived, live }: Channel): Sign => {
  if (archived) {
    return "done";
  }

  if (live?.state === "needs") {
    return "needs";
  }

  if (live?.failed === true) {
    return "failed";
  }

  return live?.state === "working" ? "working" : "idle";
};

export const SIGN_WORDS: Record<Sign, string> = {
  needs: "Needs input",
  failed: "Stopped",
  working: "Working",
  idle: "Idle",
  done: "Done",
};

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const whenOf = (channel: Channel, now = new Date()) => {
  const state = signOf(channel);
  const { live } = channel;

  if (state === "done" || !live) {
    return "";
  }

  return state === "working" && live.agents.working
    ? count(live.agents.working, "worker")
    : taskTime({ state, since: live.since, at: live.at }, now);
};

const firstLine = (text: string) => text.trim().split("\n")[0] ?? "";

export const workOf = ({ channel, steps, workers }: ChannelDetail) => {
  const own = channel.live?.doing ?? steps.find((step) => step.state === "running")?.text ?? "";

  const doing = [
    own,
    ...workers.flatMap((one) => (one.state === "working" ? [one.line ?? one.label] : [])),
  ].flatMap((line) => firstLine(line) || []);

  return signOf(channel) === "working"
    ? { doing: doing.length ? doing : ["Working"], workers: channel.live?.agents.working ?? 0 }
    : null;
};

export interface TaskLine {
  channel: Channel;
  sign: Sign;
  at: string;
}

const FIRST: Partial<Record<Sign, number>> = { needs: 0, failed: 1, working: 2 };

const rank = (line: TaskLine) => FIRST[line.sign];

const newest = (a: TaskLine, b: TaskLine) => Date.parse(b.at) - Date.parse(a.at);

const lineOf = (channel: Channel): TaskLine => {
  const at = channel.live?.at ?? channel.updatedAt;

  return {
    channel,
    sign: signOf(channel),
    at: Date.parse(channel.updatedAt) > Date.parse(at) ? channel.updatedAt : at,
  };
};

export const tasksOf = (channels: Channel[]) => {
  const lines = channels.flatMap((channel) =>
    channel.kind === "channel" ? [lineOf(channel)] : [],
  );

  return {
    now: lines
      .filter((line) => rank(line) !== undefined)
      .sort((a, b) => (rank(a) ?? 0) - (rank(b) ?? 0) || newest(a, b)),
    earlier: lines.filter((line) => rank(line) === undefined).sort(newest),
  };
};

export const previewOf = ({ channel: { live }, sign }: TaskLine) => {
  const doing = sign === "working" ? live?.doing : undefined;

  return doing === undefined || doing === "" ? (live?.line ?? "") : doing;
};

export const shareOf = ({ channel: { live }, sign }: TaskLine) => {
  if (live?.progress && live.progress.total > 0) {
    return live.progress.done / live.progress.total;
  }

  return sign === "idle" ? 1 : 0;
};
