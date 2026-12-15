import crypto from 'node:crypto';
import type {
  CloudflareDnsRecord,
  CloudflareOverview,
  CloudflareR2Bucket,
  CloudflareR2Object,
  CloudflareZoneSummary,
} from '../src/types.ts';

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const SAFE_BUCKET_RE = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const ALLOWED_DNS_TYPES = new Set(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS']);

function getCfEnv() {
  const apiToken = (process.env['CLOUDFLARE_API_TOKEN'] || '').trim();
  const accountId = (process.env['CLOUDFLARE_ACCOUNT_ID'] || '').trim();
  const domain = (process.env['CLOUDFLARE_ZONE_DOMAIN'] || 'playbeat.digital').trim();
  const r2AccessKeyId = (process.env['CLOUDFLARE_R2_ACCESS_KEY_ID'] || '').trim();
  const r2SecretAccessKey = (process.env['CLOUDFLARE_R2_SECRET_ACCESS_KEY'] || '').trim();
  const r2Endpoint = (process.env['CLOUDFLARE_R2_ENDPOINT'] || '').trim().replace(/\/+$/, '');
  const r2Bucket = (process.env['CLOUDFLARE_R2_BUCKET'] || 'playbeat-digital-assets').trim();

  return {
    apiToken,
    accountId,
    domain,
    r2AccessKeyId,
    r2SecretAccessKey,
    r2Endpoint,
    r2Bucket,
    apiConfigured: Boolean(apiToken && accountId),
    r2Configured: Boolean(r2AccessKeyId && r2SecretAccessKey && r2Endpoint),
  };
}

function maskId(id: string): string {
  if (!id) return 'Not configured';
  if (id.length <= 8) return '****';
  return `${id.slice(0, 4)}••••${id.slice(-4)}`;
}

async function cfRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<{ success: boolean; result?: T; errors?: Array<{ message: string }> }> {
  const { apiToken } = getCfEnv();
  if (!apiToken) {
    throw new Error('CLOUDFLARE_API_TOKEN is not configured in Settings > Secrets.');
  }

  const res = await fetch(`${CF_API_BASE}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    result?: T;
    errors?: Array<{ message: string }>;
  };

  if (!res.ok || json.success === false) {
    const errMsg = json.errors?.[0]?.message || `Cloudflare API error (${res.status})`;
    throw new Error(errMsg);
  }

  return { success: true, result: json.result };
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

async function r2SignedRequest(params: {
  method: 'GET' | 'PUT' | 'DELETE';
  bucket?: string;
  key?: string;
  query?: Record<string, string>;
  body?: string;
  contentType?: string;
}): Promise<{ ok: boolean; status: number; text: string }> {
  const { r2AccessKeyId, r2SecretAccessKey, r2Endpoint } = getCfEnv();
  if (!r2AccessKeyId || !r2SecretAccessKey || !r2Endpoint) {
    throw new Error('Cloudflare R2 S3 credentials are not configured in Settings > Secrets.');
  }

  const baseUrl = new URL(r2Endpoint);
  const cleanBucket = params.bucket ? params.bucket.replace(/^\/+|\/+$/g, '') : '';
  const cleanKey = params.key ? params.key.replace(/^\/+/, '') : '';

  const pathParts = [cleanBucket, ...cleanKey.split('/').filter(Boolean)].filter(Boolean);
  const canonicalUri = `/${pathParts.map(encodeRfc3986).join('/')}`;

  const queryEntries = Object.entries(params.query || {}).sort(([a], [b]) => a.localeCompare(b));
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payload = params.body ?? '';
  const payloadHash = sha256Hex(payload);
  const region = 'auto';
  const service = 's3';

  const headerMap: Record<string, string> = {
    host: baseUrl.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headerMap['content-type'] = params.contentType;
  }

  const sortedHeaderKeys = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headerMap[k]}\n`).join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${r2SecretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${r2AccessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const targetUrl = `${baseUrl.origin}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ''}`;
  const res = await fetch(targetUrl, {
    method: params.method,
    headers: {
      ...headerMap,
      Authorization: authorization,
    },
    ...(params.method === 'PUT' ? { body: payload } : {}),
  });

  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

function parseXmlTags(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g');
  const matches: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    matches.push(m[1]);
  }
  return matches;
}

export async function getCloudflareOverview(requestedDomain?: string): Promise<CloudflareOverview> {
  const env = getCfEnv();
  const domain = (requestedDomain || env.domain || 'playbeat.digital').trim().toLowerCase();

  const overview: CloudflareOverview = {
    apiConfigured: env.apiConfigured,
    r2Configured: env.r2Configured,
    tokenVerified: false,
    accountIdMasked: maskId(env.accountId),
    domain,
    r2EndpointHost: env.r2Endpoint ? new URL(env.r2Endpoint).host : '',
    activeBucket: env.r2Bucket,
    zone: null,
    dnsRecords: [],
    r2Buckets: [],
    r2Objects: [],
    sslMode: 'full',
  };

  if (env.apiConfigured) {
    try {
      const verify = await cfRequest<{ status?: string }>(`/accounts/${env.accountId}/tokens/verify`);
      overview.tokenVerified = verify.result?.status === 'active';
    } catch (err: any) {
      overview.error = err?.message || 'Cloudflare token verification failed.';
    }

    try {
      const zonesRes = await cfRequest<
        Array<{
          id: string;
          name: string;
          status: string;
          name_servers?: string[];
          plan?: { name?: string };
          paused?: boolean;
        }>
      >(`/zones?name=${encodeURIComponent(domain)}`);

      const z = zonesRes.result?.[0];
      if (z) {
        const zoneSummary: CloudflareZoneSummary = {
          id: z.id,
          name: z.name,
          status: z.status,
          nameServers: z.name_servers || [],
          planName: z.plan?.name || 'Cloudflare Edge',
          paused: Boolean(z.paused),
        };
        overview.zone = zoneSummary;

        const [dnsRes, sslRes] = await Promise.allSettled([
          cfRequest<
            Array<{
              id: string;
              type: string;
              name: string;
              content: string;
              proxied?: boolean;
              ttl?: number;
            }>
          >(`/zones/${z.id}/dns_records?per_page=50`),
          cfRequest<{ value?: string }>(`/zones/${z.id}/settings/ssl`),
        ]);

        if (dnsRes.status === 'fulfilled' && dnsRes.value.result) {
          overview.dnsRecords = dnsRes.value.result.map((r): CloudflareDnsRecord => ({
            id: r.id,
            type: r.type,
            name: r.name,
            content: r.content,
            proxied: Boolean(r.proxied),
            ttl: r.ttl || 1,
          }));
        }
        if (sslRes.status === 'fulfilled' && sslRes.value.result?.value) {
          overview.sslMode = sslRes.value.result.value;
        }
      }
    } catch (err: any) {
      overview.error = overview.error || err?.message || 'Unable to fetch Cloudflare zone.';
    }

    try {
      const r2List = await cfRequest<{ buckets?: Array<{ name: string; creation_date?: string }> }>(
        `/accounts/${env.accountId}/r2/buckets`
      );
      if (Array.isArray(r2List.result?.buckets)) {
        overview.r2Buckets = r2List.result.buckets.map((b): CloudflareR2Bucket => ({
          name: b.name,
          creationDate: b.creation_date || '',
        }));
        if (overview.r2Buckets.length > 0 && !overview.r2Buckets.some((b) => b.name === overview.activeBucket)) {
          overview.activeBucket = overview.r2Buckets[0].name;
        }
      }
    } catch {
      // Fallback gracefully if token lacks account R2 list permission
    }
  }

  if (env.r2Configured && overview.activeBucket) {
    try {
      overview.r2Objects = await listR2Objects(overview.activeBucket);
    } catch {
      // Bucket may not exist yet on first run
    }
  }

  return overview;
}

export async function ensureCloudflareZone(domainInput?: string): Promise<CloudflareZoneSummary> {
  const env = getCfEnv();
  if (!env.apiConfigured) {
    throw new Error('CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be configured in Settings > Secrets.');
  }
  const domain = (domainInput || env.domain || 'playbeat.digital').trim().toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    throw new Error('Enter a valid root domain name (e.g., playbeat.digital).');
  }

  const existing = await cfRequest<
    Array<{ id: string; name: string; status: string; name_servers?: string[]; plan?: { name?: string }; paused?: boolean }>
  >(`/zones?name=${encodeURIComponent(domain)}`);

  if (existing.result?.[0]) {
    const z = existing.result[0];
    return {
      id: z.id,
      name: z.name,
      status: z.status,
      nameServers: z.name_servers || [],
      planName: z.plan?.name || 'Cloudflare Edge',
      paused: Boolean(z.paused),
    };
  }

  const created = await cfRequest<{
    id: string;
    name: string;
    status: string;
    name_servers?: string[];
    plan?: { name?: string };
    paused?: boolean;
  }>('/zones', {
    method: 'POST',
    body: {
      name: domain,
      account: { id: env.accountId },
      type: 'full',
      jump_start: true,
    },
  });

  const z = created.result!;
  return {
    id: z.id,
    name: z.name,
    status: z.status,
    nameServers: z.name_servers || [],
    planName: z.plan?.name || 'Cloudflare Edge',
    paused: Boolean(z.paused),
  };
}

export async function createCloudflareDnsRecord(
  zoneId: string,
  payload: { type: string; name: string; content: string; proxied?: boolean; ttl?: number }
): Promise<CloudflareDnsRecord> {
  if (!SAFE_ID_RE.test(zoneId)) {
    throw new Error('Invalid Cloudflare zone ID.');
  }
  const type = String(payload.type || 'A').toUpperCase();
  if (!ALLOWED_DNS_TYPES.has(type)) {
    throw new Error('Unsupported DNS record type.');
  }
  const name = String(payload.name || '').trim();
  const content = String(payload.content || '').trim();
  if (!name || !content) {
    throw new Error('DNS record name and target content are required.');
  }

  const res = await cfRequest<{
    id: string;
    type: string;
    name: string;
    content: string;
    proxied?: boolean;
    ttl?: number;
  }>(`/zones/${zoneId}/dns_records`, {
    method: 'POST',
    body: {
      type,
      name,
      content,
      proxied: type === 'TXT' || type === 'MX' || type === 'NS' ? false : Boolean(payload.proxied),
      ttl: Number(payload.ttl) || 1,
    },
  });

  const r = res.result!;
  return {
    id: r.id,
    type: r.type,
    name: r.name,
    content: r.content,
    proxied: Boolean(r.proxied),
    ttl: r.ttl || 1,
  };
}

export async function deleteCloudflareDnsRecord(zoneId: string, recordId: string): Promise<void> {
  if (!SAFE_ID_RE.test(zoneId) || !SAFE_ID_RE.test(recordId)) {
    throw new Error('Invalid zone or record identifier.');
  }
  await cfRequest(`/zones/${zoneId}/dns_records/${recordId}`, { method: 'DELETE' });
}

export async function purgeCloudflareCache(zoneId: string): Promise<void> {
  if (!SAFE_ID_RE.test(zoneId)) {
    throw new Error('Invalid Cloudflare zone ID.');
  }
  await cfRequest(`/zones/${zoneId}/purge_cache`, {
    method: 'POST',
    body: { purge_everything: true },
  });
}

export async function createR2Bucket(bucketName: string): Promise<void> {
  const clean = bucketName.trim().toLowerCase();
  if (!SAFE_BUCKET_RE.test(clean)) {
    throw new Error('Bucket name must be 3-63 lowercase letters, digits, or hyphens.');
  }
  const env = getCfEnv();
  if (env.apiConfigured) {
    await cfRequest(`/accounts/${env.accountId}/r2/buckets`, {
      method: 'POST',
      body: { name: clean },
    });
    return;
  }
  const res = await r2SignedRequest({ method: 'PUT', bucket: clean });
  if (!res.ok) {
    throw new Error(`Unable to create R2 bucket (${res.status}).`);
  }
}

export async function listR2Objects(bucketName: string): Promise<CloudflareR2Object[]> {
  const clean = bucketName.trim().toLowerCase();
  if (!SAFE_BUCKET_RE.test(clean)) {
    throw new Error('Invalid R2 bucket name.');
  }
  const res = await r2SignedRequest({
    method: 'GET',
    bucket: clean,
    query: { 'list-type': '2', 'max-keys': '50' },
  });
  if (!res.ok) {
    throw new Error(`R2 list failed (${res.status})`);
  }
  const contents = parseXmlTags(res.text, 'Contents');
  return contents.map((block) => ({
    key: parseXmlTags(block, 'Key')[0] || 'unknown',
    size: Number(parseXmlTags(block, 'Size')[0] || 0),
    lastModified: parseXmlTags(block, 'LastModified')[0] || '',
  }));
}

export async function putR2Object(
  bucketName: string,
  key: string,
  body: string,
  contentType = 'application/json'
): Promise<void> {
  const cleanBucket = bucketName.trim().toLowerCase();
  const cleanKey = key.trim().replace(/^\/+/, '');
  if (!SAFE_BUCKET_RE.test(cleanBucket)) {
    throw new Error('Invalid R2 bucket name.');
  }
  if (!cleanKey || cleanKey.includes('..') || !/^[a-zA-Z0-9/_\-.]{1,200}$/.test(cleanKey)) {
    throw new Error('Invalid R2 object key.');
  }
  const res = await r2SignedRequest({
    method: 'PUT',
    bucket: cleanBucket,
    key: cleanKey,
    body,
    contentType,
  });
  if (!res.ok) {
    throw new Error(`R2 upload failed (${res.status}). Ensure bucket "${cleanBucket}" exists.`);
  }
}

// =============================================================================
// Cloudflare D1 & KV Real CRM, WhatsApp, Wallets & Infrastructure Extraction
// =============================================================================

import type {
  AuditEntry,
  CloudflareCrmQuote,
  CloudflareEcosystemData,
  CloudflareOnChainPayment,
  CloudflareOrderRecord,
  CloudflareOutreachRecord,
  CloudflareWalletRail,
  Lead,
  LeadStage,
} from '../src/types.ts';

async function d1Query<T = Record<string, any>>(
  accountId: string,
  databaseUuid: string,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await cfRequest<Array<{ results?: T[]; success?: boolean }>>(
    `/accounts/${accountId}/d1/database/${databaseUuid}/query`,
    {
      method: 'POST',
      body: params.length > 0 ? { sql, params } : { sql },
    }
  );
  return res.result?.[0]?.results || [];
}

async function kvGetJson<T = any>(accountId: string, namespaceId: string, key: string): Promise<T | null> {
  const { apiToken } = getCfEnv();
  if (!apiToken) return null;
  try {
    const res = await fetch(
      `${CF_API_BASE}/accounts/${accountId}/storage/kv/namespaces/${namespaceId}/values/${encodeURIComponent(key)}`,
      {
        headers: { Authorization: `Bearer ${apiToken}` },
      }
    );
    if (!res.ok) return null;
    const text = await res.text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

const PROBE_TEST_PATTERN =
  /(probe|pentest|exploit|validateagent|verifyprobe|flood\d*@|matrix\d*@|@example\.com|@maildrop\.cc|@mailinator\.com|sandbox-verify|^pb-demo)/i;

function isProbeOrDummyRecord(fields: Array<string | null | undefined>): boolean {
  return fields.some((f) => typeof f === 'string' && PROBE_TEST_PATTERN.test(f));
}

function mapAgentStageToLeadStage(rawStage: string | null | undefined): LeadStage {
  const s = (rawStage || '').toLowerCase();
  if (s.includes('won') || s.includes('paid')) return 'Won';
  if (s.includes('payment') || s.includes('quote') || s.includes('proposal')) return 'Proposal';
  if (s.includes('qualif')) return 'Qualified';
  if (s.includes('contact') || s.includes('outreach') || s.includes('nurture')) return 'Contacted';
  if (s.includes('lost') || s.includes('reject')) return 'Lost';
  return 'New';
}

function stableNumericId(externalId: string): number {
  const digits = externalId.replace(/\D/g, '');
  if (digits) {
    const n = Number(digits);
    if (Number.isSafeInteger(n) && n > 0) return n;
  }
  const hash = crypto.createHash('sha1').update(externalId).digest().readUInt32BE(0);
  return 100000 + (hash % 899999);
}

export async function getCloudflareEcosystemData(): Promise<CloudflareEcosystemData> {
  const env = getCfEnv();
  const emptyResult: CloudflareEcosystemData = {
    configured: env.apiConfigured,
    verifiedAt: null,
    zones: [],
    d1Databases: [],
    workers: [],
    crm: {
      leads: [],
      quotes: [],
      outreach: [],
      skippedProbeLeadsCount: 0,
    },
    whatsapp: {
      configured: false,
      wabaId: '',
      waPhoneNumberId: '',
      datasetId: '',
      metaAppConnected: false,
      metaAppEmail: '',
      metaDatasetId: '',
      d1ConversationsCount: 0,
      d1MessagesCount: 0,
      d1PhoneNumbersCount: 0,
      d1IntegrationsCount: 0,
      recentMetaLogs: [],
      source: 'Cloudflare D1 (playbeat-crm) + KV (playbeat-digital-kv)',
    },
    wallets: {
      rails: [],
      payments: [],
      orders: [],
      verifiedUsdtBalance: 0,
      settledUsdOrders: 0,
    },
    audits: [],
  };

  if (!env.apiConfigured) {
    return emptyResult;
  }

  try {
    const [zonesRes, d1ListRes, kvListRes, workersRes] = await Promise.allSettled([
      cfRequest<
        Array<{
          id: string;
          name: string;
          status: string;
          name_servers?: string[];
          plan?: { name?: string };
          paused?: boolean;
        }>
      >('/zones?per_page=50'),
      cfRequest<
        Array<{
          uuid: string;
          name: string;
          file_size?: number;
          created_at?: string;
        }>
      >(`/accounts/${env.accountId}/d1/database`),
      cfRequest<Array<{ id: string; title: string }>>(
        `/accounts/${env.accountId}/storage/kv/namespaces`
      ),
      cfRequest<Array<{ id: string; routes?: unknown[] | null }>>(
        `/accounts/${env.accountId}/workers/scripts`
      ),
    ]);

    if (zonesRes.status === 'fulfilled' && Array.isArray(zonesRes.value.result)) {
      emptyResult.zones = zonesRes.value.result.map((z) => ({
        id: z.id,
        name: z.name,
        status: z.status,
        nameServers: z.name_servers || [],
        planName: z.plan?.name || 'Cloudflare Edge',
        paused: Boolean(z.paused),
      }));
    }

    if (d1ListRes.status === 'fulfilled' && Array.isArray(d1ListRes.value.result)) {
      emptyResult.d1Databases = d1ListRes.value.result.map((db) => ({
        uuid: db.uuid,
        name: db.name,
        fileSize: Number(db.file_size || 0),
        createdAt: db.created_at || '',
      }));
    }

    if (workersRes.status === 'fulfilled' && Array.isArray(workersRes.value.result)) {
      emptyResult.workers = workersRes.value.result.map((w) => ({
        id: w.id,
        routesCount: Array.isArray(w.routes) ? w.routes.length : 0,
      }));
    }

    const kvList =
      kvListRes.status === 'fulfilled' && Array.isArray(kvListRes.value.result)
        ? kvListRes.value.result
        : [];

    const salesAgentDb = emptyResult.d1Databases.find((d) => d.name === 'playbeat-sales-agent');
    const crmDb = emptyResult.d1Databases.find((d) => d.name === 'playbeat-crm');
    const adminDb = emptyResult.d1Databases.find((d) => d.name === 'playbeat-admin-db');
    const kvNs = kvList.find((k) => k.title === 'playbeat-digital-kv');

    const queries: Array<Promise<void>> = [];

    if (salesAgentDb) {
      queries.push(
        (async () => {
          const [agentLeads, agentQuotes, agentOutreach, agentPayments] = await Promise.allSettled([
            d1Query<Record<string, any>>(
              env.accountId,
              salesAgentDb.uuid,
              'SELECT id, business, industry, country, website, channel, email, decision_name, decision_role, primary_sku, score, stage, expected_value, observation, notes, last_contacted, next_follow_up, created_at FROM leads ORDER BY created_at DESC'
            ),
            d1Query<Record<string, any>>(
              env.accountId,
              salesAgentDb.uuid,
              'SELECT id, lead_id, sku, price, status, reference, created_at, sent_at FROM quotes ORDER BY created_at DESC'
            ),
            d1Query<Record<string, any>>(
              env.accountId,
              salesAgentDb.uuid,
              'SELECT id, lead_id, kind, channel, subject, status, created_at, sent_at FROM outreach ORDER BY created_at DESC'
            ),
            d1Query<Record<string, any>>(
              env.accountId,
              salesAgentDb.uuid,
              'SELECT id, quote_id, reference, txid, network, amount_expected, amount_onchain, status, detail, created_at FROM payments ORDER BY created_at DESC'
            ),
          ]);

          if (agentLeads.status === 'fulfilled') {
            for (const row of agentLeads.value) {
              const extId = String(row.id || '');
              const name = String(row.decision_name || row.decision_role || row.business || 'Prospect').trim();
              const company = String(row.business || '').trim();
              const email = String(row.email || '').trim();
              if (isProbeOrDummyRecord([extId, name, company, email])) {
                emptyResult.crm.skippedProbeLeadsCount += 1;
                continue;
              }
              const notesText = [row.observation, row.notes].filter(Boolean).join(' · ');
              emptyResult.crm.leads.push({
                id: stableNumericId(extId),
                externalId: extId,
                name,
                company,
                email: email || 'No email on record',
                phone: String(row.channel || 'Website / LinkedIn'),
                country: String(row.country || 'Global'),
                industry: String(row.industry || 'Enterprise'),
                stage: mapAgentStageToLeadStage(row.stage),
                score: Number(row.score || 0),
                dealValue: Number(row.expected_value || 0),
                enriched: Boolean(row.observation_verified || row.email),
                whatsappVerified: String(row.channel || '').toLowerCase().includes('whatsapp'),
                notes: notesText,
                followUp: String(row.next_follow_up || '').slice(0, 10),
                createdAt: String(row.created_at || '').slice(0, 10),
                website: row.website ? String(row.website) : undefined,
                source: 'Cloudflare D1 · playbeat-sales-agent',
              });

              // Extract official TRON TRC-20 wallet if referenced in verified payment notes
              const walletMatch = notesText.match(/official wallet\s+(T[1-9A-HJ-NP-Za-km-z]{33})/i);
              if (
                walletMatch &&
                !emptyResult.wallets.rails.some((r) => r.addressOrAccount === walletMatch[1])
              ) {
                emptyResult.wallets.rails.push({
                  id: 'cf-tron-trc20',
                  type: 'tron_trc20',
                  label: 'PlayBeat Official TRON Treasury Wallet',
                  addressOrAccount: walletMatch[1],
                  networkOrRouting: 'TRON (TRC-20 USDT)',
                  currency: 'USDT',
                  confirmedBalance: 0,
                  source: 'Cloudflare D1 · playbeat-sales-agent',
                });
              }
            }
          }

          if (agentQuotes.status === 'fulfilled') {
            emptyResult.crm.quotes = agentQuotes.value.map((q): CloudflareCrmQuote => ({
              id: String(q.id),
              leadId: String(q.lead_id || ''),
              sku: String(q.sku || ''),
              price: Number(q.price || 0),
              status: String(q.status || 'issued'),
              reference: String(q.reference || ''),
              createdAt: String(q.created_at || ''),
              sentAt: q.sent_at ? String(q.sent_at) : null,
              source: 'Cloudflare D1 · playbeat-sales-agent',
            }));
          }

          if (agentOutreach.status === 'fulfilled') {
            emptyResult.crm.outreach = agentOutreach.value.map((o): CloudflareOutreachRecord => ({
              id: String(o.id),
              leadId: String(o.lead_id || ''),
              kind: String(o.kind || ''),
              channel: String(o.channel || ''),
              subject: String(o.subject || ''),
              status: String(o.status || 'draft'),
              createdAt: String(o.created_at || ''),
              sentAt: o.sent_at ? String(o.sent_at) : null,
              source: 'Cloudflare D1 · playbeat-sales-agent',
            }));
          }

          if (agentPayments.status === 'fulfilled') {
            let receivedUsdt = 0;
            emptyResult.wallets.payments = agentPayments.value.map((p): CloudflareOnChainPayment => {
              const onchainAmt = Number(p.amount_onchain || 0);
              receivedUsdt += onchainAmt;
              return {
                id: String(p.id),
                quoteId: String(p.quote_id || ''),
                reference: String(p.reference || ''),
                txid: String(p.txid || ''),
                network: String(p.network || 'TRON-TRC20'),
                amountExpected: Number(p.amount_expected || 0),
                amountOnchain: onchainAmt,
                status: String(p.status || ''),
                detail: String(p.detail || ''),
                createdAt: String(p.created_at || ''),
                source: 'Cloudflare D1 · playbeat-sales-agent',
              };
            });
            emptyResult.wallets.verifiedUsdtBalance = Number(receivedUsdt.toFixed(2));
            const tronRail = emptyResult.wallets.rails.find((r) => r.type === 'tron_trc20');
            if (tronRail) {
              tronRail.confirmedBalance = emptyResult.wallets.verifiedUsdtBalance;
            }
          }
        })()
      );
    }

    if (crmDb) {
      queries.push(
        (async () => {
          const [crmLeads, convCnt, msgCnt, phoneCnt, intCnt, crmAudits] = await Promise.allSettled([
            d1Query<Record<string, any>>(
              env.accountId,
              crmDb.uuid,
              'SELECT id, businessName, contactPerson, email, whatsapp, phone, country, industry, status, score, emailVerified, whatsappAvailable, notes, createdAt FROM "Lead" ORDER BY createdAt DESC LIMIT 100'
            ),
            d1Query<{ c: number }>(env.accountId, crmDb.uuid, 'SELECT COUNT(*) as c FROM "Conversation"'),
            d1Query<{ c: number }>(env.accountId, crmDb.uuid, 'SELECT COUNT(*) as c FROM "Message"'),
            d1Query<{ c: number }>(env.accountId, crmDb.uuid, 'SELECT COUNT(*) as c FROM "PhoneNumber"'),
            d1Query<{ c: number }>(env.accountId, crmDb.uuid, 'SELECT COUNT(*) as c FROM "Integration"'),
            d1Query<Record<string, any>>(
              env.accountId,
              crmDb.uuid,
              'SELECT id, userName, action, entity, details, ip, createdAt FROM "AuditLog" ORDER BY createdAt DESC LIMIT 30'
            ),
          ]);

          if (crmLeads.status === 'fulfilled') {
            for (const row of crmLeads.value) {
              const bName = String(row.businessName || '');
              const email = String(row.email || '');
              const notes = String(row.notes || '');
              if (isProbeOrDummyRecord([bName, email, notes, row.contactPerson])) {
                emptyResult.crm.skippedProbeLeadsCount += 1;
                continue;
              }
              emptyResult.crm.leads.push({
                id: stableNumericId(String(row.id)),
                externalId: String(row.id),
                name: String(row.contactPerson || bName || 'Lead'),
                company: bName,
                email: email || '—',
                phone: String(row.whatsapp || row.phone || '—'),
                country: String(row.country || 'Global'),
                industry: String(row.industry || 'Digital'),
                stage: mapAgentStageToLeadStage(row.status),
                score: Number(row.score || 0),
                dealValue: 0,
                enriched: Boolean(row.emailVerified),
                whatsappVerified: Boolean(row.whatsappAvailable),
                notes,
                followUp: '',
                createdAt: String(row.createdAt || '').slice(0, 10),
                source: 'Cloudflare D1 · playbeat-crm',
              });
            }
          }

          if (convCnt.status === 'fulfilled') {
            emptyResult.whatsapp.d1ConversationsCount = Number(convCnt.value[0]?.c || 0);
          }
          if (msgCnt.status === 'fulfilled') {
            emptyResult.whatsapp.d1MessagesCount = Number(msgCnt.value[0]?.c || 0);
          }
          if (phoneCnt.status === 'fulfilled') {
            emptyResult.whatsapp.d1PhoneNumbersCount = Number(phoneCnt.value[0]?.c || 0);
          }
          if (intCnt.status === 'fulfilled') {
            emptyResult.whatsapp.d1IntegrationsCount = Number(intCnt.value[0]?.c || 0);
          }

          if (crmAudits.status === 'fulfilled') {
            for (const a of crmAudits.value) {
              const actor = String(a.userName || 'System');
              const details = String(a.details || a.action || '');
              if (isProbeOrDummyRecord([actor, details])) continue;
              emptyResult.audits.push({
                id: String(a.id).slice(0, 14),
                time: String(a.createdAt || '').slice(0, 16).replace('T', ' '),
                actor,
                action: `${a.action} · ${a.entity}${a.details ? ` (${String(a.details).slice(0, 80)})` : ''}`,
                ip: String(a.ip || 'cloudflare-d1'),
                severity: 'info',
              });
            }
          }
        })()
      );
    }

    if (adminDb) {
      queries.push(
        (async () => {
          const settingsRows = await d1Query<{ key: string; value: string }>(
            env.accountId,
            adminDb.uuid,
            'SELECT key, value FROM "Setting" WHERE key = \'payment_instructions\''
          ).catch(() => []);
          const rawInstr = settingsRows[0]?.value || '';
          const bankMatch = rawInstr.match(/Bank:\s*([^\n]+)/i);
          const ewalletMatch = rawInstr.match(/e-wallet:\s*([^\s\n]+)/i);
          if (bankMatch) {
            emptyResult.wallets.rails.push({
              id: 'cf-bank-settlement',
              type: 'bank_transfer',
              label: 'PlayBeat Corporate Bank Settlement',
              addressOrAccount: bankMatch[1].trim(),
              networkOrRouting: 'Wire / IBAN Settlement',
              currency: 'USD',
              confirmedBalance: 0,
              source: 'Cloudflare D1 · playbeat-admin-db',
            });
          }
          if (ewalletMatch) {
            emptyResult.wallets.rails.push({
              id: 'cf-ewallet-settlement',
              type: 'ewallet',
              label: 'PlayBeat Merchant E-Wallet',
              addressOrAccount: ewalletMatch[1].trim(),
              networkOrRouting: 'Direct E-Wallet Rail',
              currency: 'USD',
              confirmedBalance: 0,
              source: 'Cloudflare D1 · playbeat-admin-db',
            });
          }
        })()
      );
    }

    if (kvNs) {
      queries.push(
        (async () => {
          const [metaCfg, channelsCfg, metaLogs, ordersRaw] = await Promise.all([
            kvGetJson<{ wabaId?: string; waPhoneNumberId?: string; datasetId?: string }>(
              env.accountId,
              kvNs.id,
              'pb:meta:config:v1'
            ),
            kvGetJson<Record<string, any>>(env.accountId, kvNs.id, 'pb:admin:channels:v1'),
            kvGetJson<Array<Record<string, any>>>(env.accountId, kvNs.id, 'pb:admin:meta-logs:v1'),
            kvGetJson<{ orders?: Array<Record<string, any>> }>(env.accountId, kvNs.id, 'orders:v1'),
          ]);

          if (metaCfg) {
            emptyResult.whatsapp.wabaId = String(metaCfg.wabaId || '');
            emptyResult.whatsapp.waPhoneNumberId = String(metaCfg.waPhoneNumberId || '');
            emptyResult.whatsapp.datasetId = String(metaCfg.datasetId || '');
            emptyResult.whatsapp.configured = Boolean(metaCfg.wabaId && metaCfg.waPhoneNumberId);
          }

          if (channelsCfg?.facebook) {
            emptyResult.whatsapp.metaAppConnected = Boolean(channelsCfg.facebook.connected);
            emptyResult.whatsapp.metaAppEmail = String(channelsCfg.facebook.connectedEmail || '');
            emptyResult.whatsapp.metaDatasetId = String(channelsCfg.facebook.accountId || '');
          }

          if (Array.isArray(metaLogs)) {
            emptyResult.whatsapp.recentMetaLogs = metaLogs
              .filter((m) => !isProbeOrDummyRecord([String(m.entityRef || ''), String(m.eventId || '')]))
              .slice(0, 12)
              .map((m) => ({
                id: String(m.id || ''),
                timestamp: String(m.timestamp || ''),
                channel: String(m.channel || ''),
                eventName: String(m.eventName || ''),
                status: String(m.status || ''),
                detail: String(m.detail || ''),
              }));
          }

          if (Array.isArray(ordersRaw?.orders)) {
            let settledUsd = 0;
            for (const o of ordersRaw.orders) {
              const email = String(o.customerEmail || '');
              const orderId = String(o.orderId || '');
              if (isProbeOrDummyRecord([email, orderId, String(o.customerMobile || '')])) continue;
              const amt = Number(o.totalUsd || 0);
              if (String(o.status || '').toUpperCase().includes('PAID')) {
                settledUsd += amt;
              }
              emptyResult.wallets.orders.push({
                orderId,
                customerEmail: email,
                customerMobile: String(o.customerMobile || ''),
                paymentRail: String(o.paymentRail || ''),
                channel: String(o.manualChannel || o.paymentRail || ''),
                totalUsd: amt,
                status: String(o.status || ''),
                createdAt: String(o.createdAt || ''),
                source: 'Cloudflare KV · playbeat-digital-kv',
              });
            }
            emptyResult.wallets.settledUsdOrders = Number(settledUsd.toFixed(2));
          }
        })()
      );
    }

    await Promise.all(queries);
    emptyResult.verifiedAt = new Date().toISOString();
    return emptyResult;
  } catch (err: any) {
    emptyResult.error = err?.message || 'Cloudflare ecosystem extraction failed.';
    return emptyResult;
  }
}

export async function updateCloudflareAgentLeadStage(
  externalId: string,
  stage: LeadStage
): Promise<boolean> {
  const env = getCfEnv();
  if (!env.apiConfigured || !/^PB-L-\d+$/i.test(externalId)) return false;
  try {
    const d1List = await cfRequest<Array<{ uuid: string; name: string }>>(
      `/accounts/${env.accountId}/d1/database`
    );
    const salesAgentDb = d1List.result?.find((d) => d.name === 'playbeat-sales-agent');
    if (!salesAgentDb) return false;
    await d1Query(
      env.accountId,
      salesAgentDb.uuid,
      'UPDATE leads SET stage = ? WHERE id = ?',
      [stage, externalId]
    );
    return true;
  } catch {
    return false;
  }
}

