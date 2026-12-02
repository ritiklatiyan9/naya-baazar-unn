import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const command = process.argv[2] === "dev" ? "dev" : "start";
const child = spawn("npm", ["run", command], {
  cwd: root,
  env: {
    ...process.env,
    ACCOUNTS_API_URL: process.env.ACCOUNTS_API_URL ?? "http://127.0.0.1:8000",
  },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 1));
