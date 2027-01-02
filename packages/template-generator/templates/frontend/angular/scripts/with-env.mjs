// Angular does not read .env files. This runs `ng` with the public variables, and the build
// replaces `import.meta.env` with them. Their values end up in the browser.
// Usage: node scripts/with-env.mjs ng <build|serve> [...args]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { config } from "dotenv";

const PUBLIC_PREFIX = "NG_APP_";

// Variables that are already set win over the file.
config({ path: ".env", quiet: true });

const publicEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => key.startsWith(PUBLIC_PREFIX)),
);

const require = createRequire(import.meta.url);
const ng = join(dirname(require.resolve("@angular/cli/package.json")), "bin/ng.js");
const [, command, ...args] = process.argv.slice(2);
const define = `import.meta.env=${JSON.stringify(publicEnv)}`;

const child = spawn(process.execPath, [ng, command, "--define", define, ...args], {
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 1));
