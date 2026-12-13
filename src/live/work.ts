import * as z from "zod/mini";

import { Ask, ChannelId, ChannelLive } from "./channels";
import { AgentTrail, SessionId, TaskStep, WorkId } from "./tasks";

export { WorkId } from "./tasks";

export const isWorkId = (id: ChannelId | WorkId): id is WorkId => id.startsWith("tk_");

export const AttachmentPath = z
  .string()
  .check(
    z.regex(/^\/sessions\/hs_[\w-]+\/attachments\/(?:[\w.!~*'()-]|%[\da-fA-F]{2})+$/u),
    z.refine((path) => !/\/(?:\.|%2[eE]){1,2}$/u.test(path)),
  )
  .brand<"AttachmentPath">();

export type AttachmentPath = z.infer<typeof AttachmentPath>;

const Resource = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  kind: z.nullable(z.string()),
  subtitle: z.nullable(z.string()),
  source: z.enum(["link", "upload", "attachment"]),
  at: z.string(),
});

const Step = z.object({
  title: z.string(),
  status: z.enum(["pending", "in_progress", "waiting", "completed"]),
  note: z.optional(z.string()),
});

export const Work = z.object({
  id: WorkId,
  subject: z.string(),
  description: z.nullable(z.string()),
  channelId: z.nullable(ChannelId),
  workspace: z.nullable(z.string()),
  sessionId: z.nullable(SessionId),
  previousSessions: z.optional(z.array(SessionId)),
  status: z.enum(["suggested", "open", "needs_input", "ready", "completed", "dismissed"]),
  runState: z.enum(["none", "working", "idle", "cut", "failed"]),
  line: z.nullable(z.string()),
  doing: z.nullable(z.string()),
  steps: z.array(Step),
  preview: z.nullable(Resource),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.nullable(z.string()),
  dismissedAt: z.nullable(z.string()),
});

export type Work = z.infer<typeof Work>;

export const WorkList = z.object({ version: z.number(), tasks: z.array(Work) });

const Update = z.object({
  id: z.string(),
  kind: z.string(),
  text: z.string(),
  source: z.nullable(z.string()),
  at: z.string(),
});

export const WorkDetail = z.object({
  version: z.number(),
  task: Work,
  updates: z.array(Update),
  resources: z.array(Resource),
  asks: z.array(Ask),
  workers: z.array(AgentTrail),
  activity: z.array(TaskStep),
  live: z.optional(ChannelLive),
});

export type WorkDetail = z.infer<typeof WorkDetail>;
