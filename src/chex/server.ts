import * as z from "zod/mini";

const Address = z.optional(z.string());

export interface Server {
  id: string;
  label: string;
  url: string | undefined;
  token: string | undefined;
  tasks: "hex" | "sessions";
  kept: string;
  reach: string;
}

export const SERVERS: readonly [Server, ...Server[]] = [
  {
    id: "chex",
    label: "chex",
    url: Address.parse(process.env.EXPO_PUBLIC_CHEX_URL),
    token: Address.parse(process.env.EXPO_PUBLIC_CHEX_TOKEN),
    tasks: "sessions",
    kept: "",
    reach: "Check your connection",
  },
  // WHY: old hex, still offered while its voice plugin may come back.
  {
    id: "hex",
    label: "hex",
    url: Address.parse(process.env.EXPO_PUBLIC_HEX_URL),
    token: Address.parse(process.env.EXPO_PUBLIC_HEX_TOKEN),
    tasks: "hex",
    kept: "hex:",
    reach: "Check that Tailscale is on",
  },
];

const set = (value: string | undefined) => (value ?? "").trim() !== "";

export const offered = ([first, ...rest]: readonly [Server, ...Server[]]): [
  Server,
  ...Server[],
] => [first, ...rest.filter(({ url, token }) => set(url) && set(token))];

export const chosen = (servers: readonly [Server, ...Server[]], saved: string) =>
  servers.find(({ id }) => id === saved) ?? servers[0];

export interface Kept {
  exists: boolean;
  textSync: () => string;
  writeSync: (text: string) => void;
}

export const savedIn = (file: Kept) => {
  try {
    return file.exists ? file.textSync().trim() : "";
  } catch {
    return "";
  }
};

export const switchIn = async (file: Kept, id: string, restart: () => Promise<void>) => {
  file.writeSync(id);
  await restart();
};
