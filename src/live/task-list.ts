import { SIGN_WORDS, signOf, currentLines } from "./channels";
import type { Channel, Sign } from "./channels";
import type { Work } from "./work";

export type TaskItem = Work | Channel;

export type TaskSelection = { id: string } | Work;

// WHY: a list update can show the brief before Start attaches its session.
export const selectedTask = (tasks: Work[] | undefined, selection: TaskSelection | undefined) => {
  const listed = tasks?.find((task) => task.id === selection?.id);

  return !listed?.sessionId && selection && "sessionId" in selection ? selection : listed;
};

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

export const running = (item: TaskItem) => {
  if ("subject" in item) {
    return item.runState === "working" && workSign(item) !== "done";
  }

  const { live } = item;

  return (
    !item.archived &&
    !!live &&
    (live.running || live.state === "working" || live.agents.working > 0)
  );
};

export const activeWork = (item: TaskItem, workers: string[]) => {
  if ("subject" in item ? !running(item) : signOf(item) !== "working") {
    return null;
  }

  return {
    doing: currentLines("subject" in item ? item.doing : item.live?.doing, workers),
    workers: "subject" in item ? workers.length : (item.live?.agents.working ?? workers.length),
  };
};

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
  const word = item.archived ? "Archived" : SIGN_WORDS[sign];

  return { name: item.name, sign, word };
};

const firstText = (...values: (string | null | undefined)[]) =>
  values.find((value) => value !== null && value !== undefined && value !== "") ?? "";

const lineOf = (item: Work, channels: Channel[]) => {
  const title = taskTitle(item);
  const project = channels.find((one) => one.id === item.channelId)?.name;

  return {
    ...title,
    item,
    project,
    at: item.updatedAt,
    preview:
      item.status === "suggested"
        ? firstText(item.description, item.line)
        : firstText(item.runState === "working" ? item.doing : null, item.line, item.description),
  };
};

export type TaskLine = ReturnType<typeof lineOf>;

const FIRST: Partial<Record<Sign, number>> = { needs: 0, failed: 1, working: 2 };

const rank = ({ sign, item }: TaskLine) => {
  if (sign === "idle") {
    return item.status === "ready" ? 3 : 4;
  }

  return FIRST[sign];
};

const newest = (a: TaskLine, b: TaskLine) => Date.parse(b.at) - Date.parse(a.at);

export const tasksOf = (items: Work[], channels: Channel[] = []) => {
  const now: TaskLine[] = [];
  const suggestions: TaskLine[] = [];
  const earlier: TaskLine[] = [];

  for (const item of items) {
    const line = lineOf(item, channels);

    if (item.status === "suggested") {
      suggestions.push(line);
    } else if (rank(line) === undefined) {
      earlier.push(line);
    } else {
      now.push(line);
    }
  }

  now.sort((a, b) => (rank(a) ?? 0) - (rank(b) ?? 0) || newest(a, b));

  return { now, suggestions: suggestions.sort(newest), earlier: earlier.sort(newest) };
};

export const activityGroups = (owner: Channel, tasks: Work[], channels: Channel[]) => {
  const groups = new Map<Work["channelId"], TaskLine[]>();

  for (const line of tasksOf(tasks, channels).now) {
    const { item, sign } = line;

    if (
      !item.sessionId ||
      (sign === "idle" && item.status !== "ready") ||
      (owner.kind !== "general" && item.channelId !== owner.id)
    ) {
      continue;
    }

    const key = item.channelId;
    const group = groups.get(key);

    if (group) {
      group.push(line);
    } else {
      groups.set(key, [line]);
    }
  }

  return [...groups];
};
