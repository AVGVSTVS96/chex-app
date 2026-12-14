import { useContext, useState } from "react";

import { chex } from "@/chex";
import {
  useChannelDetail,
  useChatSnapshot,
  useConversation,
  useWorkDetail,
} from "@/hooks/use-channels";
import { useFailures } from "@/hooks/use-failures";
import { Showing } from "@/hooks/use-field";
import { cancelSends, usePending } from "@/hooks/use-sends";
import { newKey } from "@/live/chat";
import { conversationKey, sessionOf } from "@/live/read";
import { running, taskTitle } from "@/live/task-list";
import type { TaskItem } from "@/live/task-list";
import { isWorkId } from "@/live/work";

export type { Sent } from "@/hooks/use-sends";

const failures = { stop: "Not stopped", new: "Couldn’t start fresh", dismiss: "Not dismissed" };

export const useExecution = (item: TaskItem) => {
  const [status, show] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { failed, attempt, clear } = useFailures();
  const { id } = item;
  const { target } = useChatSnapshot(item, useContext(Showing));
  const active = target !== null && taskTitle(item).sign !== "done";
  const scope = conversationKey(item);
  const pending = usePending(scope);

  const act = async (action: "stop" | "new" | "dismiss") => {
    if (!active || busy) {
      return;
    }

    cancelSends(scope);
    setBusy(true);
    show(undefined);

    const ok = await attempt(id, failures[action], async () => {
      if (action === "new") {
        await chex.chat.fresh(target, newKey());
      } else if (action === "stop") {
        await chex.chat.stop(target);
      } else if (isWorkId(id)) {
        await chex.work.dismissTask(id);
      }
    });

    if (ok && action === "new") {
      show("Started fresh");
    }

    setBusy(false);
  };

  return {
    active,
    busy,
    status,
    failed: failed[id],
    clear: () => {
      show(undefined);
      clear([id]);
    },
    stop: () => {
      void act("stop");
    },
    fresh: () => {
      void act("new");
    },
    dismiss: () => {
      void act("dismiss");
    },
    running: active && (running(item) || pending.some((sent) => !sent.failed && !sent.settles)),
  };
};

export const useThread = (item: TaskItem, open: boolean) => {
  const { id } = item;
  const session = sessionOf(item);
  const { detail } = useChannelDetail(isWorkId(id) ? null : id, open);
  const { detail: work } = useWorkDetail(isWorkId(id) ? id : null, open);
  const { chat, offline, ...sends } = useConversation(item, open);
  const tries = useFailures();

  return {
    chat,
    detail: detail?.channel.session === session ? detail : undefined,
    work: work?.task.sessionId === session ? work : undefined,
    ...sends,
    offline: offline && !chat,
    failed: tries.failed[id],
    setDone: (done: boolean) => {
      if (isWorkId(id)) {
        void tries.attempt(id, done ? "Not marked done" : "Not reopened", async () => {
          if (done) {
            cancelSends(conversationKey(item));
          }

          await chex.work.setDone(id, done);
        });
      } else if (!done) {
        void tries.attempt(id, "Not reopened", async () => {
          await chex.channels.reopen(id);
        });
      }
    },
  };
};

export type Thread = ReturnType<typeof useThread>;
