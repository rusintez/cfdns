import { build, context } from "esbuild";
import { rm } from "node:fs/promises";
import { chmod } from "node:fs/promises";

const watch = process.argv.includes("--watch");

await rm("dist", { recursive: true, force: true });

const common = {
  bundle: true,
  platform: "node",
  format: "esm",
  target: "es2022",
  sourcemap: true,
  logLevel: "info",
};

const entries = [
  {
    entryPoints: ["src/cli/index.ts"],
    outfile: "dist/cli.js",
    banner: { js: "#!/usr/bin/env node" },
    external: ["commander", "prompts"],
  },
];

if (watch) {
  const ctxs = await Promise.all(
    entries.map((e) => context({ ...common, ...e })),
  );
  await Promise.all(ctxs.map((c) => c.watch()));
} else {
  await Promise.all(entries.map((e) => build({ ...common, ...e })));
  const { execSync } = await import("node:child_process");
  execSync("tsc -p tsconfig.build.json", { stdio: "inherit" });
  await chmod("dist/cli.js", 0o755);
}
