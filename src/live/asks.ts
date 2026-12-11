import * as z from "zod/mini";

import { CallId } from "./calls";
import { MediaId } from "./media";
import { TaskId } from "./tasks";
import type { FailedHere } from "./types";

export const AskId = z.string().brand<"AskId">();

export type AskId = z.infer<typeof AskId>;

const AskOption = z.object({
  label: z.string(),
  value: z.optional(z.string()),
  pick: z.optional(z.boolean()),
  shot: z.optional(z.number()),
  shape: z.optional(z.number()),
  detail: z.optional(z.string()),
});

export type AskOption = z.infer<typeof AskOption>;

const AskPicture = z.object({ id: MediaId, shape: z.optional(z.number()) });

const AskLink = z.object({ label: z.string(), url: z.string() });

const AskPlace = z.object({
  app: z.string(),
  place: z.string(),
  task: z.optional(TaskId),
  call: z.optional(CallId),
  link: z.optional(z.string()),
});

export const Ask = z.object({
  id: AskId,
  kind: z.catch(z.enum(["pick", "yesno", "do", "look"]), "pick"),
  task: TaskId,
  app: z.string(),
  topic: z.string(),
  at: z.string(),
  question: z.string(),
  context: z.optional(z.string()),
  why: z.optional(z.string()),
  options: z.array(AskOption),
  multiple: z.optional(z.boolean()),
  pictures: z.optional(z.array(AskPicture)),
  links: z.optional(z.array(AskLink)),
  places: z.array(AskPlace),
  tag: z.optional(z.string()),
  was: z.optional(z.array(AskId)),
});

export const Words = z.object({ place: z.string(), at: z.optional(z.string()), text: z.string() });

export type Words = z.infer<typeof Words>;

export type Ask = z.infer<typeof Ask> & FailedHere & { missed?: number };

export const Sent = z.object({
  thread: z.string(),
  topic: z.string(),
  settled: z.number(),
  missed: z.number(),
});

export type Sent = z.infer<typeof Sent>;

export const PICK = "chex’s pick";

export const unreached = (missed: number) =>
  missed === 1
    ? "One place was out of reach and still asks it"
    : `${missed} places were out of reach and still ask it`;

export const Stuck = z.object({
  id: z.string(),
  app: z.string(),
  title: z.string(),
  why: z.string(),
  action: z.string(),
  mark: z.catch(z.enum(["paused", "failed"]), "paused"),
  at: z.string(),
  request: z.optional(z.string()),
  sent: z.optional(z.string()),
});

export type Stuck = z.infer<typeof Stuck> & FailedHere;

export const Fresh = z.object({
  id: z.string(),
  app: z.string(),
  topic: z.string(),
  title: z.string(),
  line: z.string(),
  at: z.string(),
  read: z.boolean(),
});

export type Fresh = z.infer<typeof Fresh> & FailedHere;

const CheckSummary = z.object({
  at: z.string(),
  why: z.string(),
  fixed: z.number(),
  flagged: z.number(),
});

type CheckSummary = z.infer<typeof CheckSummary>;

const CheckNote = z.object({ title: z.string(), text: z.string(), did: z.optional(z.string()) });

type CheckNote = z.infer<typeof CheckNote>;

export const Check = z.object({
  at: z.string(),
  why: z.string(),
  read: z.record(z.string(), z.number()),
  fixed: z.array(CheckNote),
  flagged: z.array(CheckNote),
});

export type Check = z.infer<typeof Check>;

export const AskList = z.object({
  version: z.number(),
  asks: z.array(Ask),
  stuck: z.array(Stuck),
  fresh: z.array(Fresh),
  check: z.nullable(CheckSummary),
});

export type AskList = Omit<z.infer<typeof AskList>, "asks" | "stuck" | "fresh"> & {
  asks: Ask[];
  stuck: Stuck[];
  fresh: Fresh[];
};
