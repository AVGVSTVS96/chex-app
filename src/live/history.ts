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
