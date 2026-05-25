import { Command } from "commander";
import prompts from "prompts";
import { resolveWorkspace } from "../lib/resolve.js";
import { output, err } from "../lib/output.js";
import {
  listZones,
  findZone,
  listDnsRecords,
  createDnsRecord,
  updateDnsRecord,
  deleteDnsRecord,
} from "../lib/cf-api.js";
import type { CfCreds } from "../lib/cf-api.js";

function creds(workspace: ReturnType<typeof resolveWorkspace>): CfCreds {
  return {
    accountId: workspace.cloudflare.accountId,
    apiToken: workspace.cloudflare.apiToken,
  };
}

function qualifyName(name: string, zoneName: string): string {
  if (name === "@") return zoneName;
  if (name.endsWith(`.${zoneName}`) || name === zoneName) return name;
  return `${name}.${zoneName}`;
}

export function registerRecordCommands(program: Command): void {
  // cfdns ls — list zones
  // cfdns ls <domain> — list records for that zone
  program
    .command("ls")
    .description("list zones, or list records for a domain")
    .argument("[domain]", "domain to list records for")
    .option("--type <type>", "filter by record type (A, CNAME, TXT, etc.)")
    .action(async (domain: string | undefined, opts) => {
      const { format } = program.optsWithGlobals();
      const ws = resolveWorkspace(program.optsWithGlobals().workspace);
      const c = creds(ws);

      if (!domain) {
        const zones = await listZones(c);
        output(
          zones.map((z) => ({
            domain: z.name,
            status: z.status,
            id: z.id,
          })),
          format,
        );
        return;
      }

      const zone = await findZone(c, domain);
      if (!zone) err(`zone not found for "${domain}"`);

      const records = await listDnsRecords(c, zone.id, { type: opts.type });
      output(
        records.map((r) => ({
          type: r.type,
          name: r.name,
          content: r.content,
          ttl: r.ttl === 1 ? "auto" : String(r.ttl),
          proxied: r.proxied ? "✓" : "",
        })),
        format,
      );
    });

  // cfdns add <domain> <type> <name> <content>
  program
    .command("add")
    .description("add a DNS record")
    .argument("<domain>", "zone domain (e.g. example.com)")
    .argument("<type>", "record type (A, CNAME, TXT, MX, etc.)")
    .argument("<name>", "record name (@ for root, or subdomain like www)")
    .argument("<content>", "record value")
    .option("--ttl <seconds>", "TTL in seconds (default: auto)", parseInt)
    .option("--proxied", "enable Cloudflare proxy (orange cloud)")
    .option("--priority <n>", "priority (MX records)", parseInt)
    .option("--comment <text>", "record comment")
    .action(async (domain: string, type: string, name: string, content: string, opts) => {
      const ws = resolveWorkspace(program.optsWithGlobals().workspace);
      const c = creds(ws);
      const zone = await findZone(c, domain);
      if (!zone) err(`zone not found for "${domain}"`);

      const qname = qualifyName(name, zone.name);
      const record = await createDnsRecord(c, zone.id, {
        type: type.toUpperCase(),
        name: qname,
        content,
        ttl: opts.ttl,
        proxied: opts.proxied,
        priority: opts.priority,
        comment: opts.comment,
      });

      console.log(
        `Created ${record.type} ${record.name} → ${record.content}`,
      );
    });

  // cfdns remove <domain> <type> <name>
  program
    .command("remove")
    .alias("rm")
    .description("remove a DNS record")
    .argument("<domain>", "zone domain")
    .argument("<type>", "record type")
    .argument("<name>", "record name")
    .option("--force", "skip confirmation")
    .action(async (domain: string, type: string, name: string, opts) => {
      const ws = resolveWorkspace(program.optsWithGlobals().workspace);
      const c = creds(ws);
      const zone = await findZone(c, domain);
      if (!zone) err(`zone not found for "${domain}"`);

      const qname = qualifyName(name, zone.name);
      const records = await listDnsRecords(c, zone.id, {
        type: type.toUpperCase(),
      });

      const matches = records.filter(
        (r) => r.type === type.toUpperCase() && r.name === qname,
      );

      if (matches.length === 0) {
        err(`no ${type.toUpperCase()} record found for "${qname}"`);
      }

      if (matches.length > 1 && !opts.force) {
        console.log("Multiple matching records found:");
        for (const r of matches) {
          console.log(`  ${r.type} ${r.name} → ${r.content}`);
        }
        err(
          "multiple matches — use set/remove with more specific filters, or --force to remove all",
        );
      }

      if (!opts.force) {
        const r = matches[0]!;
        const confirm = await prompts(
          {
            type: "confirm",
            name: "ok",
            message: `Remove ${r.type} ${r.name} → ${r.content}?`,
            initial: false,
          },
          { onCancel: () => process.exit(1) },
        );
        if (!confirm.ok) {
          console.log("Cancelled.");
          return;
        }
      }

      for (const r of matches) {
        await deleteDnsRecord(c, zone.id, r.id);
        console.log(`Removed ${r.type} ${r.name} → ${r.content}`);
      }
    });

  // cfdns set <domain> <type> <name> <content>
  program
    .command("set")
    .description("add or update a DNS record (upsert)")
    .argument("<domain>", "zone domain")
    .argument("<type>", "record type (A, CNAME, TXT, MX, etc.)")
    .argument("<name>", "record name (@ for root, or subdomain)")
    .argument("<content>", "record value")
    .option("--ttl <seconds>", "TTL in seconds", parseInt)
    .option("--proxied", "enable Cloudflare proxy")
    .option("--priority <n>", "priority (MX records)", parseInt)
    .option("--comment <text>", "record comment")
    .action(async (domain: string, type: string, name: string, content: string, opts) => {
      const ws = resolveWorkspace(program.optsWithGlobals().workspace);
      const c = creds(ws);
      const zone = await findZone(c, domain);
      if (!zone) err(`zone not found for "${domain}"`);

      const qname = qualifyName(name, zone.name);
      const existing = await listDnsRecords(c, zone.id, {
        type: type.toUpperCase(),
      });

      const matches = existing.filter(
        (r) => r.type === type.toUpperCase() && r.name === qname,
      );

      if (matches.length === 1) {
        const record = await updateDnsRecord(c, zone.id, matches[0]!.id, {
          type: type.toUpperCase(),
          name: qname,
          content,
          ttl: opts.ttl,
          proxied: opts.proxied,
          priority: opts.priority,
          comment: opts.comment,
        });
        console.log(
          `Updated ${record.type} ${record.name} → ${record.content}`,
        );
      } else if (matches.length > 1) {
        err(
          `multiple ${type.toUpperCase()} records for "${qname}" — use the Cloudflare dashboard to resolve`,
        );
      } else {
        const record = await createDnsRecord(c, zone.id, {
          type: type.toUpperCase(),
          name: qname,
          content,
          ttl: opts.ttl,
          proxied: opts.proxied,
          priority: opts.priority,
          comment: opts.comment,
        });
        console.log(
          `Created ${record.type} ${record.name} → ${record.content}`,
        );
      }
    });
}
