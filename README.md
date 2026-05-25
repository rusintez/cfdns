# cfdns

Manage Cloudflare DNS records from the command line. Add, update, remove, and list A, CNAME, TXT, MX, and any other record type across multiple Cloudflare accounts. No dashboard clicking required.

```bash
cfdns config add personal          # one-time: paste API token
cfdns ls                           # list your zones
cfdns ls example.com               # list all records for a zone
cfdns add example.com A @ 1.2.3.4 --proxied
cfdns set example.com CNAME www example.com
cfdns remove example.com TXT @ --force
```

## Why

- **CLI-first DNS** — add/remove/update records without opening the Cloudflare dashboard.
- **Multi-account** — workspaces let you manage personal, work, and client accounts with one tool. Switch with `-w`.
- **Human names** — use `www` not `www.example.com`; use `@` for root. No zone IDs or record IDs anywhere.
- **No Wrangler dep** — talks directly to the Cloudflare REST API. Only needs a token with DNS:Edit + Zone:Read.

## Install

```bash
npm i -g @rusintez/cfdns       # or: pnpm add -g @rusintez/cfdns
```

Or from source:
```bash
git clone https://github.com/rusintez/cfdns && cd cfdns
pnpm install && pnpm build && pnpm link --global
```

## Quickstart

```bash
cfdns config add personal            # opens CF dashboard with pre-filled token template; paste token
# → auto-discovers account, saves workspace as "personal"

cfdns ls                             # list zones
cfdns ls example.com                 # list records for a zone
cfdns ls example.com --type A        # filter by record type
```

## Commands

### Config

| Command | Description |
|---|---|
| `cfdns config add [name]` | Add a workspace with CF API token |
| `cfdns config list` | List configured workspaces |
| `cfdns config remove <name>` | Remove a workspace |
| `cfdns config set-default <name>` | Set the default workspace |
| `cfdns config show` | Print config (secrets redacted) |

### Records

| Command | Description |
|---|---|
| `cfdns ls` | List zones for the current workspace |
| `cfdns ls <domain>` | List DNS records for a domain |
| `cfdns ls <domain> --type A` | Filter by record type |
| `cfdns add <domain> <type> <name> <content>` | Create a DNS record |
| `cfdns set <domain> <type> <name> <content>` | Upsert a DNS record (add or update) |
| `cfdns remove <domain> <type> <name>` | Delete a DNS record |

### Record options

```bash
cfdns add example.com A @ 1.2.3.4 \
  --proxied                          # orange-cloud it
  --ttl 300                          # TTL in seconds (default: auto)
  --comment "main web server"

cfdns add example.com MX @ mail.example.com \
  --priority 10

cfdns add example.com TXT @ "v=spf1 include:_spf.google.com ~all"
```

`<name>` accepts short forms: `www` expands to `www.example.com`, `@` means root. Fully-qualified names pass through as-is.

`remove` prompts for confirmation unless `--force`.

`set` is an upsert: if a record with that type+name exists, it updates; otherwise it creates.

### Workspace switching

```bash
cfdns -w work ls                    # per-command
CFDNS_WORKSPACE=work cfdns ls       # env var
cfdns config set-default work       # persistent default
```

### Output formats

```bash
cfdns ls --format json              # machine-readable
cfdns ls --format table             # default
```

## Requirements

- Node >= 20
- A Cloudflare API token with **DNS:Edit** and **Zone:Read** permissions (the CLI opens the dashboard with a pre-filled template)

## Config

`~/.config/cfdns/config.json` — one entry per workspace. Each workspace stores the account ID and API token.

## License

MIT
