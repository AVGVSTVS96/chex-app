import * as z from "zod/mini";

export const chatPath = (channel?: string, thread?: string | null, ask?: string) => {
  const params: string[] = [];

  if (channel !== undefined) {
    params.push(`channel=${encodeURIComponent(channel)}`);
  }

  if (thread !== undefined && thread !== null) {
    params.push(`thread=${encodeURIComponent(thread)}`);

    if (ask !== undefined) {
      params.push(`ask=${encodeURIComponent(ask)}`);
    }
  }

  return params.length > 0 ? `/chat?${params.join("&")}` : "/chat";
};

export const tasksPath = (id?: string) =>
  id !== undefined && id !== "" ? `/tasks?task=${encodeURIComponent(id)}` : "/tasks";

const Location = z.union([
  z.string().check(z.regex(/^\/chat(?:\?channel=ch_[\w-]+)?$/u)),
  z
    .string()
    .check(z.regex(/^\/chat\?(?:channel=ch_[\w-]+&)?thread=(?:tk|ch)_[\w-]+(?:&ask=[\w%-]+)?$/u)),
  z.string().check(z.regex(/^\/tasks(?:\?task=tk_[\w-]+)?$/u)),
]);

export const resumePath = (initialLink: string | null, saved: string | undefined) => {
  // WHY: Hangar opens the new build by its versioned scheme after installing it.
  if (initialLink === null || /^com\.shahidy\.chexapp-\d+:\/{2,3}$/iu.test(initialLink)) {
    return Location.safeParse(saved).data;
  }
};
