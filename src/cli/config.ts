import { Command } from "commander";
import { exec } from "node:child_process";
import prompts from "prompts";
import {
  listWorkspaces,
  removeWorkspace,
  setDefaultWorkspace,
  getDefaultWorkspaceName,
  loadConfig,
  upsertWorkspace,
} from "../lib/config.js";
import { output, err } from "../lib/output.js";
import type { Workspace } from "../lib/types.js";

function buildTokenTemplateUrl(): string {
  const permissions = [
    { key: "dns", type: "edit" },
    { key: "zone", type: "read" },
    { key: "account_settings", type: "read" },
  ];
  const encoded = encodeURIComponent(JSON.stringify(permissions));
  return `https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=${encoded}&name=cfdns&accountId=*&zoneId=all`;
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "start"
        : "xdg-open";
  exec(`${cmd} "${url}"`);
}

async function discoverAccountId(apiToken: string): Promise<string> {
  const res = await fetch("https://api.cloudflare.com/client/v4/accounts", {
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
  });
  const json = (await res.json()) as {
    success: boolean;
    result: Array<{ id: string; name: string }>;
  };
  if (!json.success || json.result.length === 0) {
    throw new Error(
      "Could not find any Cloudflare accounts for this token. Check permissions.",
    );
  }
  if (json.result.length === 1) {
    return json.result[0]!.id;
  }
  const choice = await prompts(
    {
      type: "select",
      name: "accountId",
      message: "Select Cloudflare account:",
      choices: json.result.map((a) => ({
        title: `${a.name} (${a.id})`,
        value: a.id,
      })),
    },
    { onCancel: () => process.exit(1) },
  );
  return choice.accountId;
}

export function registerConfigCommands(program: Command): void {
  const config = program
    .command("config")
    .description("manage workspaces and Cloudflare credentials");

  config
    .command("add")
    .description("add a workspace with a Cloudflare API token")
    .argument("[name]", "workspace name (e.g. personal, work)")
    .option("--api-token <token>", "Cloudflare API token")
    .action(async (nameArg: string | undefined, opts) => {
      let apiToken: string = opts.apiToken;
      if (!apiToken) {
        const url = buildTokenTemplateUrl();
        console.log(
          "\nOpening Cloudflare dashboard to create an API token with the required permissions...",
        );
        console.log(`If the browser didn't open, visit:\n  ${url}\n`);
        openBrowser(url);
        apiToken = (
          await prompts(
            {
              type: "password",
              name: "apiToken",
              message: "Paste your Cloudflare API token",
              validate: (v: string) => (v.trim() ? true : "required"),
            },
            { onCancel: () => process.exit(1) },
          )
        ).apiToken;
      }

      const accountId = await discoverAccountId(apiToken);

      const name =
        nameArg ??
        (
          await prompts(
            {
              type: "text",
              name: "name",
              message: "Workspace name:",
              validate: (v: string) =>
                /^[a-z0-9_-]+$/i.test(v) ? true : "letters, numbers, dash, underscore",
            },
            { onCancel: () => process.exit(1) },
          )
        ).name;

      const ws: Workspace = {
        name,
        cloudflare: { accountId, apiToken },
        addedAt: new Date().toISOString(),
      };
      upsertWorkspace(ws);
      console.log(`\n  Workspace "${name}" ready (account ${accountId})`);
      console.log(`  Run: cfdns ls`);
    });

  config
    .command("list")
    .alias("ls")
    .description("list configured workspaces")
    .action(() => {
      const { format } = program.optsWithGlobals();
      const workspaces = listWorkspaces();
      const def = getDefaultWorkspaceName();
      if (workspaces.length === 0) {
        console.log("No workspaces configured. Run: cfdns config add <name>");
        return;
      }
      output(
        workspaces.map((w) => ({
          name: w.name + (w.name === def ? " (default)" : ""),
          account: w.cloudflare.accountId,
          added: w.addedAt,
        })),
        format,
      );
    });

  config
    .command("remove")
    .alias("rm")
    .argument("<name>", "workspace name")
    .description("remove a workspace from local config")
    .action((name: string) => {
      if (!removeWorkspace(name)) err(`workspace "${name}" not found`);
      console.log(`Removed "${name}".`);
    });

  config
    .command("set-default")
    .argument("<name>", "workspace name")
    .description("set the default workspace")
    .action((name: string) => {
      if (!setDefaultWorkspace(name)) err(`workspace "${name}" not found`);
      console.log(`Default workspace set to "${name}".`);
    });

  config
    .command("show")
    .description("print the current config (secrets redacted)")
    .action(() => {
      const { format } = program.optsWithGlobals();
      const cfg = loadConfig();
      const redacted = {
        ...cfg,
        workspaces: cfg.workspaces.map((w) => ({
          ...w,
          cloudflare: { ...w.cloudflare, apiToken: "***" },
        })),
      };
      output(redacted, format);
    });
}
