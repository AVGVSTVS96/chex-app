import * as z from "zod/mini";

import { Sent } from "./chat";
import { Draft, createDrafts } from "./drafts";
import type { SavedOutbox } from "./outbox";

interface Snapshot {
  drafts: Record<string, Draft>;
  outbox: SavedOutbox;
}

const Rows = z.object({
  drafts: z.record(z.string(), z.unknown()),
  outbox: z.record(z.string(), z.array(z.unknown())),
});

interface Storage {
  read: () => string | null;
  edit: (json: string) => Promise<void>;
  save: (json: string) => void;
  mediaDirectory: string;
  prune: (used: Set<string>) => void;
  warn: () => void;
}

const attachments = ({ drafts, outbox }: Snapshot) =>
  [...Object.values(drafts), ...Object.values(outbox).flat()].flatMap((item) => item.media);

export const createComposerStorage = (storage: Storage, legacy: Record<string, string>) => {
  let state: Snapshot = { drafts: {}, outbox: {} };
  const unreadable: z.infer<typeof Rows> = { drafts: {}, outbox: {} };
  let readable = true;

  try {
    const json = storage.read();

    if (json === null) {
      for (const [key, text] of Object.entries(legacy)) {
        state.drafts[key] = { text, reply: null, media: [] };
      }
    } else {
      const rows = Rows.parse(JSON.parse(json));

      for (const [key, value] of Object.entries(rows.drafts)) {
        const draft = Draft.safeParse(value).data;

        if (draft) {
          state.drafts[key] = draft;
        } else {
          unreadable.drafts[key] = value;
        }
      }

      for (const [key, items] of Object.entries(rows.outbox)) {
        for (const value of items) {
          const sent = Sent.safeParse(value).data;

          if (sent) {
            (state.outbox[key] ??= []).push(sent);
          } else {
            (unreadable.outbox[key] ??= []).push(value);
          }
        }
      }

      // WHY: iOS can move the app's whole data container during an update.
      for (const picked of attachments(state)) {
        const name = picked.uri.slice(picked.uri.lastIndexOf("/") + 1);
        picked.uri = storage.mediaDirectory + (/^[\w-]+(?:\.\w+)?$/u.test(name) ? name : "missing");
      }
    }
  } catch {
    // WHY: don't replace an unreadable file with an empty outbox.
    readable = false;
  }

  const damaged = Object.keys(unreadable.drafts).length + Object.keys(unreadable.outbox).length > 0;

  const encode = (next: Snapshot) => {
    if (!damaged) {
      return JSON.stringify(next);
    }

    const outbox: z.infer<typeof Rows>["outbox"] = { ...next.outbox };

    for (const [key, items] of Object.entries(unreadable.outbox)) {
      outbox[key] = [...(next.outbox[key] ?? []), ...items];
    }

    return JSON.stringify({ drafts: { ...unreadable.drafts, ...next.drafts }, outbox });
  };

  const prune = () => {
    if (!readable || damaged) {
      return;
    }

    try {
      storage.prune(new Set(attachments(state).map(({ uri }) => uri)));
    } catch {
      // WHY: cleanup can wait for the next launch. A committed send must still proceed.
    }
  };

  prune();

  const save = (next: Snapshot) => {
    if (!readable) {
      storage.warn();

      return false;
    }

    try {
      storage.save(encode(next));
    } catch {
      storage.warn();

      return false;
    }

    state = next;
    prune();

    return true;
  };

  const drafts = createDrafts(state.drafts, (next, typing) => {
    state = { ...state, drafts: next };

    if (typing && readable) {
      void storage.edit(encode(state)).catch(storage.warn);

      return true;
    }

    return save(state);
  });

  return {
    drafts,
    savedOutbox: state.outbox,
    saveOutbox: (outbox: SavedOutbox, clearScope?: string) => {
      if (clearScope === undefined) {
        return save({ drafts: state.drafts, outbox });
      }

      const { [clearScope]: _removed, ...kept } = state.drafts;

      return save({ drafts: kept, outbox });
    },
  };
};
