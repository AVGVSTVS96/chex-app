import * as z from "zod/mini";

export class RefusedError extends Error {
  override readonly name = "RefusedError";

  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type SendFile = (
  url: string,
  file: { uri: string; type: string },
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ status: number; text: string }>;

export interface Config {
  url?: string | undefined;
  token?: string | undefined;
  fetch: typeof globalThis.fetch;
  sendFile?: SendFile;
  onPending?: (delta: 1 | -1) => void;
}

export type Client = ReturnType<typeof createClient>;

interface Options {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  after?: number | undefined;
  signal?: AbortSignal | undefined;
  timeout?: number;
}

const READ = 90_000;
const WRITE = 60_000;

// WHY: chex answers a watch within 25 s. Anything longer is a dead connection.
const WATCH = 40_000;

const UPLOAD = 300_000;
const UNREACHABLE = new Set(["Network request failed", "Failed to fetch", "fetch failed"]);

export const createClient = ({ url, token, fetch, sendFile, onPending }: Config) => {
  const origin = url?.trim().replace(/\/+$/u, "");

  const auth: Record<string, string> =
    token === undefined || token === "" ? {} : { Authorization: `Bearer ${token}` };

  const reach = async (
    path: string,
    { signal, timeout }: Pick<Options, "signal" | "timeout">,
    go: (href: string, signal: AbortSignal) => Promise<{ status: number; text: string }>,
  ): Promise<string> => {
    if (origin === undefined || origin === "") {
      throw new Error("Set EXPO_PUBLIC_CHEX_URL to your chex address, then rebuild the app.");
    }

    // WHY: the upload may have completed after Stop, before the message could be posted.
    if (signal?.aborted ?? false) {
      throw new Error("Cancelled");
    }

    const controller = new AbortController();

    const abort = () => {
      controller.abort();
    };

    signal?.addEventListener("abort", abort);
    const deadline = setTimeout(abort, timeout);

    try {
      const { status, text } = await go(`${origin}${path}`, controller.signal);

      if (status < 200 || status >= 300) {
        throw refusal(status, text);
      }

      return text;
    } catch (error) {
      if (signal?.aborted === true) {
        throw error;
      }

      if (
        controller.signal.aborted ||
        (error instanceof Error &&
          (["AbortError", "NetworkError"].includes(error.name) || UNREACHABLE.has(error.message)))
      ) {
        throw new Error(`Cannot reach chex. Check your connection, then try again.`, {
          cause: error,
        });
      }

      throw error;
    } finally {
      clearTimeout(deadline);
      signal?.removeEventListener("abort", abort);
    }
  };

  const call = async (path: string, { method = "GET", body, after, ...options }: Options) => {
    const tracked = after === undefined && onPending !== undefined;

    if (tracked) {
      onPending(1);
    }

    try {
      return await reach(
        after === undefined ? path : `${path}${path.includes("?") ? "&" : "?"}after=${after}`,
        options,
        async (href, signal) => {
          const response = await fetch(href, {
            method,
            headers: body === undefined ? auth : { ...auth, "Content-Type": "application/json" },
            ...(body !== undefined && { body: JSON.stringify(body) }),
            signal,
          });

          return {
            status: response.status,
            text: response.status === 204 ? "" : await response.text(),
          };
        },
      );
    } finally {
      if (tracked) {
        onPending(-1);
      }
    }
  };

  return {
    request: async <S extends z.ZodMiniType>(
      path: string,
      schema: S,
      options: Options = {},
    ): Promise<z.output<S>> =>
      read(
        path,
        schema,
        await call(path, {
          ...options,
          timeout: options.timeout ?? (options.after === undefined ? READ : WATCH),
        }),
      ),
    upload: async <S extends z.ZodMiniType>(
      path: string,
      schema: S,
      file: { uri: string; type: string },
      signal?: AbortSignal,
    ): Promise<z.output<S>> => {
      if (!sendFile) {
        throw new Error("This app can’t send files from here.");
      }

      const headers = { ...auth, "Content-Type": file.type };

      return read(
        path,
        schema,
        await reach(
          path,
          { timeout: UPLOAD, signal },
          async (href, active) => await sendFile(href, file, { headers, signal: active }),
        ),
      );
    },
    source: (path: string) => ({ uri: `${origin}${path}`, headers: auth }),
    send: async (path: string, options: Omit<Options, "after"> = {}) => {
      await call(path, { method: "POST", ...options, timeout: options.timeout ?? WRITE });
    },
  };
};

const read = <S extends z.ZodMiniType>(path: string, schema: S, text: string): z.output<S> => {
  const parsed = schema.safeParse(text ? JSON.parse(text) : undefined);

  if (parsed.success) {
    return parsed.data;
  }

  const where = parsed.error.issues[0]?.path.join(".") ?? "";
  throw new Error(`chex sent ${path} in a shape this app can’t read${where ? ` (${where})` : ""}.`);
};

const Said = z.object({ error: z.object({ message: z.string() }) });

const wordsIn = (text: string) => {
  try {
    return Said.parse(JSON.parse(text)).error.message;
  } catch {
    return text.trim();
  }
};

const refusal = (status: number, text: string) => {
  const said = wordsIn(text).slice(0, 300) || `chex answered HTTP ${status}.`;
  const message = said.slice(0, 1).toUpperCase() + said.slice(1);

  return status < 500 ? new RefusedError(message, status) : new Error(message);
};
