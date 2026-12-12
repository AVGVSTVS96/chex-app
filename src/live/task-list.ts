import { SIGN_WORDS, isActiveProject, isTaskTopic, signOf, workingLines } from "./channels";
import type { Channel, ChannelId, Sign } from "./channels";
import { newKey } from "./chat";
import type { Work, WorkDetail } from "./work";

// WHY: On the original API a task was a channel. A project channel on the new API is never a task.
export type TaskItem = Work | Channel;

export type Destination = ChannelId | "standalone";

export const taskProjects = (
  channels: Channel[],
  selected: ChannelId | null,
  chosen?: Destination,
) => {
  const projects = channels.filter(isActiveProject);
  const destination = chosen ?? projects.find((one) => one.id === selected)?.id ?? "standalone";

  const unavailable =
    destination !== "standalone" && !projects.some((one) => one.id === destination);

  return { projects, destination, unavailable };
};

interface Attempt {
  prompt: string;
  key: string;
  channelId: ChannelId | undefined;
}

// WHY: retries must reuse their key, but the same prompt sent to a different project is new work.
export const taskAttempt = (prompt: string, channelId: ChannelId | undefined, last?: Attempt) =>
  last?.prompt === prompt && last.channelId === channelId
    ? last
    : { prompt, channelId, key: newKey() };

export const workSign = (task: Work): Sign => {
  if (task.status === "completed" || task.status === "dismissed") {
    return "done";
  }

  if (task.status === "needs_input") {
    return "needs";
  }

  if (task.runState === "failed" || task.runState === "cut") {
    return "failed";
  }

  return task.runState === "working" ? "working" : "idle";
};

export const workLineOf = ({ task, live, activity, workers }: WorkDetail) =>
  workSign(task) === "working"
    ? {
        doing: workingLines(task.doing ?? live?.doing, activity, workers),
        workers: live?.agents.working ?? 0,
      }
    : null;

const workWord = (task: Work, sign: Sign) => {
  if (task.status === "dismissed") {
    return "Dismissed";
  }

  if (sign === "idle") {
    if (task.status === "suggested") {
      return "Suggested";
    }

    return task.status === "ready" ? "Ready" : "Open";
  }

  return SIGN_WORDS[sign];
};

export const SIGN_TONE = {
  needs: "needs",
  working: "progress",
  failed: "danger",
  idle: "secondary",
  done: "secondary",
} as const;

export const taskTitle = (item: TaskItem) => {
  if ("subject" in item) {
    const sign = workSign(item);

    return { name: item.subject, sign, word: workWord(item, sign) };
  }

  const sign = signOf(item);
  const word = item.archived && !isTaskTopic(item) ? "Archived" : SIGN_WORDS[sign];

  return { name: item.name, sign, word };
};

const firstText = (...values: (string | null | undefined)[]) =>
  values.find((value) => value !== null && value !== undefined && value !== "") ?? "";

const lineOf = (item: TaskItem, channels: Channel[]) => {
  const title = taskTitle(item);
  const working = title.sign === "working";

  if ("subject" in item) {
    const project =
      item.channelId === null
        ? "Standalone"
        : (channels.find((one) => one.id === item.channelId)?.name ?? "Project unavailable");

    return {
      ...title,
      item,
      project,
      at: item.updatedAt,
      preview: firstText(working ? item.doing : null, item.line, item.description),
      workers: 0,
    };
  }

  const { live } = item;
  const at = live?.at ?? item.updatedAt;

  return {
    ...title,
    item,
    project: undefined,
    at: Date.parse(item.updatedAt) > Date.parse(at) ? item.updatedAt : at,
    preview: firstText(working ? live?.doing : null, live?.line),
    workers: working ? (live?.agents.working ?? 0) : 0,
  };
};

export type TaskLine = ReturnType<typeof lineOf>;

const FIRST: Partial<Record<Sign, number>> = { needs: 0, failed: 1, working: 2 };

const rank = ({ sign, item }: TaskLine) => {
  if (sign === "idle" && "subject" in item) {
    return item.status === "ready" ? 3 : 4;
  }

  return FIRST[sign];
};

const newest = (a: TaskLine, b: TaskLine) => Date.parse(b.at) - Date.parse(a.at);

export const tasksOf = (items: TaskItem[], channels: Channel[] = []) => {
  const lines = items.flatMap((item) =>
    "subject" in item || isTaskTopic(item) ? [lineOf(item, channels)] : [],
  );

  return {
    now: lines
      .filter((line) => rank(line) !== undefined)
      .sort((a, b) => (rank(a) ?? 0) - (rank(b) ?? 0) || newest(a, b)),
    earlier: lines.filter((line) => rank(line) === undefined).sort(newest),
  };
};
