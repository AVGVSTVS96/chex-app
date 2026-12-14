import type { Chat, ChatTurn } from "./tasks";

// WHY: older open questions precede the contiguous page until we reach their original position.
const startOf = (chat: Chat) =>
  chat.before === undefined ? 0 : chat.turns.findIndex((turn) => turn.id === chat.before);

const joined = (
  recent: Chat,
  start: number,
  earlier: ChatTurn[],
  before: string | undefined,
): Chat | undefined => {
  const pinned = new Map(recent.turns.slice(0, start).map((turn) => [turn.id, turn]));

  for (const turn of earlier) {
    // WHY: if the poll no longer pins an open question, reload its page for the answer or dismissal.
    if (!pinned.delete(turn.id) && turn.ask?.state === "open") {
      return undefined;
    }
  }

  return {
    ...recent,
    before,
    turns: [...pinned.values(), ...earlier, ...recent.turns.slice(start)],
  };
};

export const prepend = (view: Chat, page: Chat): Chat | undefined => {
  const start = startOf(view);

  if (
    view.before === undefined ||
    view.session !== page.session ||
    view.run !== page.run ||
    view.history !== page.history ||
    start < 0 ||
    page.turns.length === 0 ||
    page.before === view.before ||
    page.turns.some((turn) => turn.id === view.before)
  ) {
    return undefined;
  }

  return joined(view, start, page.turns, page.before);
};

// WHY: the latest page slides forward with each new message. Keep anything that crossed its boundary.
export const withLatest = (view: Chat, latest: Chat): Chat => {
  if (latest.before === undefined || view.session !== latest.session || view.run !== latest.run) {
    return latest;
  }

  if (view.history !== latest.history) {
    return latest;
  }

  const end = view.turns.findIndex((turn) => turn.id === latest.before);
  const start = startOf(view);
  const next = startOf(latest);

  if (start < 0 || end < start || next < 0) {
    return latest;
  }

  // WHY: a late entry above the cursor would leave a permanent gap in the loaded pages.
  const previousCount = view.total - (view.turns.length - end);
  const currentCount = latest.total - (latest.turns.length - next);

  if (previousCount !== currentCount) {
    return latest;
  }

  return joined(latest, next, view.turns.slice(start, end), view.before) ?? latest;
};

export const needsRefresh = (view: Chat, latest: Chat) => {
  if (view.run !== latest.run || view.session !== latest.session || latest.before === undefined) {
    return false;
  }

  if (view.history !== latest.history) {
    return true;
  }

  const tail = new Set(latest.turns.map((t) => t.id));
  const waiting = new Set(latest.waiting.map((w) => w.key));

  const settled = new Set(
    view.waiting.flatMap((w) => (w.id !== undefined && !waiting.has(w.key) ? [w.id] : [])),
  );

  return view.turns.some(
    (t) => t.id !== undefined && !tail.has(t.id) && (t.ask?.state === "open" || settled.has(t.id)),
  );
};

// WHY: keep the reader's loaded range on screen until its replacement is ready.
export const refreshEarlier = async (
  view: Chat,
  latest: Chat,
  read: (before: string) => Promise<Chat>,
) => {
  let chat = latest;
  const oldest = view.turns[startOf(view)]?.id;
  const seen = new Set<string>();

  while (
    chat.before !== undefined &&
    !seen.has(chat.before) &&
    !chat.turns.some((turn) => turn.id === oldest)
  ) {
    seen.add(chat.before);
    // oxlint-disable-next-line no-await-in-loop -- each response supplies the next cursor
    const page = await read(chat.before);
    const next = prepend(chat, page);

    if (!next) {
      return latest;
    }

    chat = next;

    if (chat.turns.length >= view.turns.length + Math.max(0, latest.total - view.total)) {
      break;
    }
  }

  return chat;
};
