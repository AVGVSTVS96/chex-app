import { SIGN_WORDS, isTaskTopic, signOf, workingLines } from "./channels";
import type { Channel, Sign } from "./channels";
import type { Work, WorkDetail } from "./work";

// WHY: On the original API a task was a channel. A project channel on the new API is never a task.
export type TaskItem = Work | Channel;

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
      item.channelId === null ? undefined : channels.find((one) => one.id === item.channelId)?.name;

    return {
      ...title,
      item,
      project,
      at: item.updatedAt,
      preview:
        item.status === "suggested"
          ? firstText(item.description, item.line)
          : firstText(working ? item.doing : null, item.line, item.description),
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

// WHY: the old Tasks tab listed conversations. Keep their links out of the work queue.
export const earlierConversation = (item: TaskItem) =>
  "sessionId" in item &&
  item.sessionId === null &&
  item.status === "dismissed" &&
  item.preview?.kind === "conversation" &&
  item.preview.url === `chex://channel/${item.channelId}`
    ? item.channelId
    : null;

export const tasksOf = (items: TaskItem[], channels: Channel[] = []) => {
  const now: TaskLine[] = [];
  const suggestions: TaskLine[] = [];
  const earlier: TaskLine[] = [];
  const history: Channel[] = [];

  for (const item of items) {
    if ("kind" in item && !isTaskTopic(item)) {
      continue;
    }

    if ("subject" in item && item.status === "dismissed") {
      const id = earlierConversation(item);
      const channel = channels.find((one) => one.id === id);

      if (channel) {
        history.push(channel);
      }

      continue;
    }

    const line = lineOf(item, channels);

    if ("subject" in item && item.status === "suggested") {
      suggestions.push(line);
    } else if (rank(line) === undefined) {
      earlier.push(line);
    } else {
      now.push(line);
    }
  }

  now.sort((a, b) => (rank(a) ?? 0) - (rank(b) ?? 0) || newest(a, b));

  return { now, suggestions: suggestions.sort(newest), earlier: earlier.sort(newest), history };
};
