import { useState } from "react";

import { failure } from "@/hooks/use-failures";
import type { CallId } from "@/live/calls";

export const useTrouble = (callNow: CallId | undefined) => {
  const [trouble, setTrouble] = useState<{ call?: string | undefined; why: string }>();

  const tried = async (what: string, action: Promise<unknown>) => {
    const on = callNow;
    setTrouble(undefined);

    try {
      await action;
    } catch (error) {
      setTrouble({ call: on, why: failure(what, error) });
    }
  };

  return { tried, troubleNow: trouble && trouble.call === callNow ? trouble.why : undefined };
};
