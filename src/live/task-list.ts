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

  return { name: item.name, sign, word: SIGN_WORDS[sign] };
};

const firstText = (...values: (string | null | undefined)[]) =>
  values.find((value) => value !== null && value !== undefined && value !== "") ?? "";

const lineOf = (item: TaskItem) => {
  const title = taskTitle(item);
  const working = title.sign === "working";

  if ("subject" in item) {
    const done = item.steps.filter((step) => step.status === "completed").length;

    return {
      ...title,
      item,
      at: item.updatedAt,
      preview: firstText(working ? item.doing : null, item.line, item.description),
      workers: 0,
      share: item.steps.length ? done / item.steps.length : 0,
    };
  }

  const { live } = item;
  const at = live?.at ?? item.updatedAt;
  const progress = live?.progress;
  const share = title.sign === "idle" ? 1 : 0;

  return {
    ...title,
    item,
    at: Date.parse(item.updatedAt) > Date.parse(at) ? item.updatedAt : at,
    preview: firstText(working ? live?.doing : null, live?.line),
    workers: working ? (live?.agents.working ?? 0) : 0,
    share: progress && progress.total > 0 ? progress.done / progress.total : share,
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

export const tasksOf = (items: TaskItem[]) => {
  const lines = items.flatMap((item) =>
    "subject" in item || isTaskTopic(item) ? [lineOf(item)] : [],
  );

  return {
    now: lines
      .filter((line) => rank(line) !== undefined)
      .sort((a, b) => (rank(a) ?? 0) - (rank(b) ?? 0) || newest(a, b)),
    earlier: lines.filter((line) => rank(line) === undefined).sort(newest),
  };
};
