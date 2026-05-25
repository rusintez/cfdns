import type { Zone, DnsRecord } from "./types.js";

const CF_BASE = "https://api.cloudflare.com/client/v4";

export interface CfCreds {
  accountId: string;
  apiToken: string;
}

interface CfResult<T> {
  success: boolean;
  errors: Array<{ code: number; message: string }>;
  messages: unknown[];
  result: T;
}

async function cf<T>(
  creds: CfCreds,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${CF_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${creds.apiToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  let json: CfResult<T> | null = null;
  try {
    json = JSON.parse(text) as CfResult<T>;
  } catch {
    throw new Error(
      `Cloudflare API ${path} → ${res.status}: ${text.slice(0, 200)}`,
    );
  }
  if (!json.success) {
    const msg = json.errors?.map((e) => `${e.code}: ${e.message}`).join("; ");
    throw new Error(`Cloudflare API ${path} failed: ${msg || res.status}`);
  }
  return json.result;
}

export async function listZones(creds: CfCreds): Promise<Zone[]> {
  return cf<Zone[]>(creds, "/zones?per_page=500");
}

export async function findZone(
  creds: CfCreds,
  domain: string,
): Promise<Zone | undefined> {
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join(".");
    const zones = await cf<Zone[]>(
      creds,
      `/zones?name=${encodeURIComponent(candidate)}`,
    );
    if (zones.length > 0) return zones[0];
  }
  return undefined;
}

export async function listDnsRecords(
  creds: CfCreds,
  zoneId: string,
  query?: { type?: string; name?: string },
): Promise<DnsRecord[]> {
  const params = new URLSearchParams();
  params.set("per_page", "500");
  if (query?.type) params.set("type", query.type);
  if (query?.name) params.set("name", query.name);
  return cf<DnsRecord[]>(
    creds,
    `/zones/${zoneId}/dns_records?${params.toString()}`,
  );
}

export async function createDnsRecord(
  creds: CfCreds,
  zoneId: string,
  record: {
    type: string;
    name: string;
    content: string;
    ttl?: number;
    proxied?: boolean;
    priority?: number;
    comment?: string;
  },
): Promise<DnsRecord> {
  return cf<DnsRecord>(creds, `/zones/${zoneId}/dns_records`, {
    method: "POST",
    body: JSON.stringify(record),
  });
}

export async function updateDnsRecord(
  creds: CfCreds,
  zoneId: string,
  recordId: string,
  record: {
    type?: string;
    name?: string;
    content?: string;
    ttl?: number;
    proxied?: boolean;
    priority?: number;
    comment?: string;
  },
): Promise<DnsRecord> {
  return cf<DnsRecord>(creds, `/zones/${zoneId}/dns_records/${recordId}`, {
    method: "PUT",
    body: JSON.stringify(record),
  });
}

export async function deleteDnsRecord(
  creds: CfCreds,
  zoneId: string,
  recordId: string,
): Promise<{ id: string }> {
  return cf<{ id: string }>(
    creds,
    `/zones/${zoneId}/dns_records/${recordId}`,
    { method: "DELETE" },
  );
}
