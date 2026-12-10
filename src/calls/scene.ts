import type { CallId } from "@/live/calls";

export type Viewing = CallId | "live" | null;

export interface Scene {
  history: boolean;
  settings: boolean;
  viewing: Viewing;
}

export type Action =
  | { to: "history"; open: boolean }
  | { to: "settings"; open: boolean }
  | { to: "view"; call: Viewing }
  | { to: "pick"; call: Viewing }
  | { to: "open"; open: Opening };

export type Opening = "settings" | "calls" | undefined;

export const start = (open: Opening): Scene => ({
  history: open === "calls",
  settings: open === "settings",
  viewing: null,
});

export const step = (now: Scene, action: Action): Scene => {
  switch (action.to) {
    case "history": {
      return { ...now, history: action.open, settings: action.open ? false : now.settings };
    }

    case "settings": {
      return { ...now, settings: action.open, history: action.open ? false : now.history };
    }

    case "view": {
      return { ...now, viewing: action.call };
    }

    case "pick": {
      return { ...now, history: false, viewing: action.call };
    }

    case "open": {
      return { ...start(action.open), viewing: now.viewing };
    }

    default: {
      return now;
    }
  }
};
