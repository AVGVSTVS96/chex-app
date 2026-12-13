import { spawn } from "node:child_process";
import { once } from "node:events";
import { homedir } from "node:os";
import path from "node:path";

const root = process.env.CHEX_ROOT ?? path.resolve(homedir(), "Developer/chex");
export const { startLocalChex } = await import(path.resolve(root, "packages/cloud/local.mjs"));

if (process.argv[1] === import.meta.filename) {
  const [mac, command] = process.argv.slice(2);
  const worker = await startLocalChex();

  try {
    const { port } = new URL(worker.url);
    const tunnel = `127.0.0.1:${port}:127.0.0.1:${port}`;

    const ssh = spawn(
      "ssh",
      [
        "-o",
        "ExitOnForwardFailure=yes",
        "-o",
        "ControlPath=none",
        "-R",
        tunnel,
        mac,
        `DUO_CHEX_LOCAL=${port} ${command}`,
      ],
      { stdio: "inherit" },
    );

    const [code] = await once(ssh, "exit");
    process.exitCode = code ?? 1;
  } finally {
    await worker.close();
  }
}
