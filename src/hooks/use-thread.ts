import { chex } from "@/chex";
import { useChannelDetail, useConversation, useWorkDetail } from "@/hooks/use-channels";
import { useFailures } from "@/hooks/use-failures";
import { sessionOf } from "@/live/read";
import type { TaskItem } from "@/live/task-list";
import { isWorkId } from "@/live/work";

export type { Sent } from "@/hooks/use-sends";

export const useThread = (item: TaskItem, open: boolean) => {
  const { id } = item;
  const session = sessionOf(item);
  const { detail } = useChannelDetail(isWorkId(id) ? null : id, open);
  const { detail: work } = useWorkDetail(isWorkId(id) ? id : null, open);
  const { chat, offline, ...sends } = useConversation(item, open);
  const tries = useFailures();

  const attempt = (what: string, action: (target: TaskItem["id"]) => Promise<void>) => {
    void tries.attempt(id, what, async () => {
      await action(id);
    });
  };

  return {
    chat,
    detail: detail?.channel.session === session ? detail : undefined,
    work: work?.task.sessionId === session ? work : undefined,
    ...sends,
    offline: offline && !chat,
    failed: tries.failed[id],
    stop: () => {
      if (session !== null) {
        attempt("Not stopped", async () => {
          await chex.chat.stop({ id, session });
        });
      }
    },
    setDone: (done: boolean) => {
      attempt(done ? "Not marked done" : "Not reopened", async (target) => {
        if (isWorkId(target)) {
          await chex.work.setDone(target, done);
        } else {
          await (done ? chex.channels.close(target) : chex.channels.reopen(target));
        }
      });
    },
  };
};

export type Thread = ReturnType<typeof useThread>;
