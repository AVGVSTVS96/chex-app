import { unreached } from "./asks";
import type { Ask, Sent } from "./asks";
import type { TaskId } from "./tasks";

export type Stage = "needs" | "working" | "done" | "quiet";

export type Tab = "all" | Stage;

type Place = "telegram" | "t3" | "buzz" | "discord" | "server";

export const PLACES: Record<Place, string> = {
  telegram: "Telegram",
  t3: "T3 Code",
  buzz: "Buzz",
  discord: "Discord",
  server: "On the server",
};

export const placeOf = (app: string): Place =>
  app === "telegram" || app === "t3" || app === "buzz" || app === "discord" ? app : "server";

const TOPIC = "topic:";
const DONE = "done:";

export type PageId = TaskId | `${typeof TOPIC}${string}` | `${typeof DONE}${string}`;

const isTopic = (page: PageId): page is `${typeof TOPIC}${string}` => page.startsWith(TOPIC);
const isDone = (page: PageId): page is `${typeof DONE}${string}` => page.startsWith(DONE);

export const taskIn = (page: PageId | null) =>
  page !== null && page !== "" && !isTopic(page) && !isDone(page) ? page : null;

export const reachedBy = (ask: Ask, sent: Sent | undefined) => {
  if (!sent) {
    return "";
  }

  const apps = sent.missed
    ? []
    : [...new Set(ask.places.map((place) => placeOf(place.app)))].flatMap((place) =>
        place === "telegram" || place === "discord" ? [PLACES[place]] : [],
      );

  const cleared = sent.settled
    ? ` and cleared its ${apps.length ? `${apps.join(" and ")} ` : ""}buttons`
    : "";

  return sent.missed ? `${cleared}. ${unreached(sent.missed)}` : cleared;
};
