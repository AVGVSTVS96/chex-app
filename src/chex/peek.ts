import * as z from "zod/mini";

export const PeekCommand = z.object({
  id: z.string(),
  action: z.enum(["go", "reload"]),
  url: z.optional(z.string()),
  remount: z.optional(z.boolean()),
  settleMs: z.optional(z.number()),
});

export type PeekCommand = z.infer<typeof PeekCommand>;

const STAND_IN = /^https?:\/\/127\.0\.0\.1:\d+$/u;
const MAX_WAIT_MS = 12_000;
const RETRY_MS = 200;
const DEFAULT_SETTLE_MS = 180;

const sleep = async (ms: number) => {
  // oxlint-disable-next-line promise/avoid-new -- React Native's timer API has no promise form
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
};

const defaultNextFrame = async () => {
  // oxlint-disable-next-line promise/avoid-new -- requestAnimationFrame has no promise form
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });
};

export const normalizeOrigin = (url: string | undefined) => url?.trim().replace(/\/+$/u, "");

export const isStandIn = (url: string | undefined, token: string | undefined) => {
  const origin = normalizeOrigin(url);

  return origin !== undefined && STAND_IN.test(origin) && token === "check";
};

export const hrefOf = (raw: string) => {
  if (raw.startsWith("/")) {
    return raw;
  }

  const parsed = new URL(raw);
  const path = parsed.pathname.startsWith("/") ? parsed.pathname : `/${parsed.pathname}`;

  return `${path}${parsed.search}`;
};

export const createPendingTracker = (frame: () => Promise<void> = defaultNextFrame) => {
  let inflight = 0;
  let version = 0;
  const listeners = new Set<() => void>();

  const track = (delta: 1 | -1) => {
    inflight = Math.max(0, inflight + delta);
    version += 1;

    for (const listener of listeners) {
      listener();
    }
  };

  const waitZero = async (deadline: number) => {
    if (inflight === 0) {
      return;
    }

    // oxlint-disable-next-line promise/avoid-new -- resolves when the active request counter returns to zero
    await new Promise<void>((resolve) => {
      const remaining = Math.max(0, deadline - Date.now());

      const finish = () => {
        clearTimeout(timer);
        listeners.delete(check);
        resolve();
      };

      const check = () => {
        if (inflight === 0) {
          finish();
        }
      };

      const timer = setTimeout(finish, remaining);
      listeners.add(check);
    });
  };

  const settleStep = async (settleMs: number, deadline: number): Promise<boolean> => {
    await waitZero(deadline);

    if (Date.now() + settleMs >= deadline) {
      return false;
    }

    const mark = version;

    if (settleMs > 0) {
      await sleep(settleMs);
    }

    await frame();

    if (Date.now() >= deadline) {
      return false;
    }

    if (inflight === 0 && version === mark) {
      return true;
    }

    return await settleStep(settleMs, deadline);
  };

  const waitSettled = async (settleMs = DEFAULT_SETTLE_MS) => {
    const deadline = Date.now() + MAX_WAIT_MS;
    await frame();
    await frame();

    return await settleStep(settleMs, deadline);
  };

  return { track, frame, waitSettled };
};

interface BridgeConfig {
  url: string | undefined;
  token: string | undefined;
  fetch: typeof globalThis.fetch;
  reload: () => Promise<void>;
  waitSettled: (settleMs?: number) => Promise<boolean>;
  onGo: (cmd: { href: string; remount: boolean }) => Promise<void>;
}

const bootId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const startPeekBridge = ({ url, token, fetch, reload, waitSettled, onGo }: BridgeConfig) => {
  const origin = normalizeOrigin(url);

  if (!isStandIn(origin, token) || origin === undefined) {
    return () => {};
  }

  const controller = new AbortController();
  const { signal } = controller;

  const pollOnce = async (): Promise<boolean> => {
    try {
      const response = await fetch(`${origin}/__peek/next?boot=${bootId}`, { signal });

      if (response.status === 204) {
        return true;
      }

      if (!response.ok) {
        await sleep(RETRY_MS);

        return true;
      }

      const cmd = PeekCommand.parse(JSON.parse(await response.text()));

      if (cmd.action === "reload") {
        await reload();

        return false;
      }

      await onGo({ href: hrefOf(cmd.url ?? "/"), remount: cmd.remount ?? true });
      const settled = await waitSettled(cmd.settleMs);
      await fetch(`${origin}/__peek/ready`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cmd.id, settled }),
        signal,
      });

      return true;
    } catch {
      if (!signal.aborted) {
        await sleep(RETRY_MS);
      }

      return !signal.aborted;
    }
  };

  const loop = async (): Promise<void> => {
    if (!signal.aborted && (await pollOnce())) {
      await loop();
    }
  };

  void loop();

  return () => {
    controller.abort();
  };
};
