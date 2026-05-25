export interface Workspace {
  name: string;
  cloudflare: {
    accountId: string;
    apiToken: string;
  };
  addedAt: string;
}

export interface Config {
  workspaces: Workspace[];
  defaultWorkspace?: string;
}

export interface DnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  ttl: number;
  proxied: boolean;
  priority?: number;
  comment?: string;
  created_on: string;
  modified_on: string;
}

export interface Zone {
  id: string;
  name: string;
  account: { id: string; name: string };
  status: string;
  name_servers: string[];
}
