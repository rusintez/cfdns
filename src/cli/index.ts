import { Command, Option } from "commander";
import { registerConfigCommands } from "./config.js";
import { registerRecordCommands } from "./records.js";

const program = new Command();

program
  .name("cfdns")
  .description(
    "Cloudflare DNS CLI — manage DNS records across multiple accounts",
  )
  .version("0.0.1")
  .addOption(
    new Option("-w, --workspace <name>", "Workspace to use").env(
      "CFDNS_WORKSPACE",
    ),
  )
  .addOption(
    new Option("--format <format>", "Output format")
      .choices(["json", "table"])
      .default("table"),
  );

registerConfigCommands(program);
registerRecordCommands(program);

program.parseAsync().catch((e) => {
  console.error(`error: ${(e as Error).message}`);
  process.exit(1);
});
