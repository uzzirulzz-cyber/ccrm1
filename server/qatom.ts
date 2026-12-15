import crypto from 'node:crypto';
import type {
  QatomMarketplaceItem,
  QatomOverview,
  QatomSellerEndpointSpec,
} from '../src/types.ts';
import { getAppUrl } from './oauthHelpers.ts';
import { loadVerifiedStorefrontCatalog } from './storefront.ts';

const DEFAULT_QATOM_API_BASE = 'https://pay.m.todaq.net';
const DEFAULT_QATOM_MCP_URL = 'https://mcp.m.todaq.net';
const QATOM_PORTAL_URL = 'https://www.qatom.ai/';

function getQatomEnv() {
  const apiKey = (
    process.env['QATOM_FULFILMENT_TOKEN'] ||
    process.env['QATOM_API_KEY'] ||
    ''
  ).trim();
  const keyHash = (process.env['QATOM_KEY_HASH'] || '').trim().toLowerCase();
  const apiBase = (process.env['QATOM_API_BASE'] || DEFAULT_QATOM_API_BASE).trim().replace(/\/+$/, '');
  const mcpUrl = (process.env['QATOM_MCP_URL'] || DEFAULT_QATOM_MCP_URL).trim().replace(/\/+$/, '');
  const clientId = (process.env['QATOM_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['QATOM_CLIENT_SECRET'] || '').trim();

  return {
    apiKey,
    keyHash,
    apiBase,
    mcpUrl,
    clientId,
    clientSecret,
    oauthClientConfigured: Boolean(clientId && clientSecret),
  };
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies an incoming Qatom fulfilment Bearer token using constant-time SHA-256 comparison
 * against QATOM_FULFILMENT_TOKEN / QATOM_API_KEY (or pre-hashed QATOM_KEY_HASH).
 */
export function verifyQatomFulfilmentBearer(authHeader: string | undefined): {
  ok: boolean;
  reason?: string;
} {
  const env = getQatomEnv();
  const expectedDigest = env.keyHash
    ? env.keyHash
    : env.apiKey
    ? sha256Hex(env.apiKey)
    : '';

  if (!expectedDigest) {
    return {
      ok: false,
      reason: 'QATOM_API_KEY / QATOM_FULFILMENT_TOKEN is not configured in Settings > Secrets.',
    };
  }

  const rawHeader = String(authHeader || '').trim();
  if (!rawHeader.toLowerCase().startsWith('bearer ')) {
    return { ok: false, reason: 'Missing Authorization: Bearer token header.' };
  }
  const presented = rawHeader.slice(7).trim();
  if (!presented) {
    return { ok: false, reason: 'Empty Bearer token.' };
  }

  const presentedDigest = sha256Hex(presented);
  if (
    timingSafeHexEqual(presentedDigest, expectedDigest) ||
    (env.apiKey && timingSafeHexEqual(sha256Hex(presented), sha256Hex(env.apiKey)))
  ) {
    return { ok: true };
  }

  return { ok: false, reason: 'Bearer token does not match Qatom fulfilment key digest.' };
}

export function buildQatomSellerBlueprint(appBaseUrl: string): QatomSellerEndpointSpec[] {
  const base = appBaseUrl.replace(/\/+$/, '');
  return [
    {
      id: 'pb-qatom-catalog-search',
      name: 'PlayBeat Verified Digital Catalog Search',
      toolName: 'playbeat_verified_digital_catalog_search',
      priceUsdTdn: '0',
      paid: false,
      method: 'POST',
      endpointPath: '/api/qatom/catalog-search',
      fullEndpointUrl: `${base}/api/qatom/catalog-search`,
      requiresFulfilmentHeader: false,
      description:
        'Search verified PC games, software keys, and digital services from PLAYBEAT DIGITAL PRIVATE LIMITED (Cloudflare KV + GitHub true source). Read specifications at ' +
        `${base}/llms.txt before calling.`,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          query: {
            type: 'string',
            description: 'Optional. Search keywords by title, SKU, or platform (e.g. Steam, Website).',
          },
          kind: {
            type: 'string',
            enum: ['digital', 'services', 'livetv'],
            description: 'Optional. Catalog section to query. Default digital.',
          },
          max_price_usd: {
            type: 'number',
            minimum: 0.1,
            maximum: 5000,
            description: 'Optional. Maximum price filter in USD.',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 25,
            description: 'Optional. Number of verified records to return (1-25). Default 8.',
          },
        },
      },
    },
    {
      id: 'pb-qatom-service-quote',
      name: 'PlayBeat Enterprise Digital Service Quote',
      toolName: 'playbeat_enterprise_digital_service_quote',
      priceUsdTdn: '0.500',
      paid: true,
      method: 'POST',
      endpointPath: '/api/qatom/fulfil/service-quote',
      fullEndpointUrl: `${base}/api/qatom/fulfil/service-quote`,
      requiresFulfilmentHeader: true,
      description:
        'Generate a structured deliverables & turnaround quote for a confirmed PlayBeat Digital corporate engineering or AI automation package. Full schema at ' +
        `${base}/llms.txt`,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['sku'],
        properties: {
          sku: {
            type: 'string',
            description: 'Confirmed PlayBeat service SKU (e.g. PB-SVC-BW-CORP).',
          },
          company_name: {
            type: 'string',
            description: 'Optional. Client organization name for the quote header.',
          },
          currency: {
            type: 'string',
            enum: ['USD', 'PKR'],
            description: 'Optional. Target settlement currency. Default USD.',
          },
        },
      },
    },
    {
      id: 'pb-qatom-order-verify',
      name: 'PlayBeat Verified SKU Stock & Price Check',
      toolName: 'playbeat_verified_sku_stock_and_price_check',
      priceUsdTdn: '0.100',
      paid: true,
      method: 'POST',
      endpointPath: '/api/qatom/fulfil/sku-verify',
      fullEndpointUrl: `${base}/api/qatom/fulfil/sku-verify`,
      requiresFulfilmentHeader: true,
      description:
        'Verify real-time stock status, supplier verification, and official USD/PKR pricing for any PlayBeat Digital catalog SKU. Full spec at ' +
        `${base}/llms.txt`,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['sku'],
        properties: {
          sku: {
            type: 'string',
            description: 'PlayBeat SKU or public code (e.g. PB-DIG-101).',
          },
        },
      },
    },
    {
      id: 'pb-qatom-feedback',
      name: 'PlayBeat Customer Feedback',
      toolName: 'playbeat_customer_feedback',
      priceUsdTdn: '0',
      paid: false,
      method: 'POST',
      endpointPath: '/api/qatom/feedback',
      fullEndpointUrl: `${base}/api/qatom/feedback`,
      requiresFulfilmentHeader: false,
      description:
        'Free feedback item for buyers and AI agents to report catalog issues, request new SKUs, or rate PlayBeat fulfilment.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['message'],
        properties: {
          message: {
            type: 'string',
            minLength: 3,
            maxLength: 500,
            description: 'Feedback message or feature/SKU request.',
          },
          rating: {
            type: 'integer',
            minimum: 1,
            maximum: 5,
            description: 'Optional. Satisfaction rating 1-5. Default 5.',
          },
        },
      },
    },
  ];
}

export async function generateQatomLlmsTxt(appBaseUrl?: string): Promise<string> {
  const base = (appBaseUrl || getAppUrl()).replace(/\/+$/, '');
  const [storefront, blueprint] = await Promise.all([
    loadVerifiedStorefrontCatalog(false).catch(() => null),
    Promise.resolve(buildQatomSellerBlueprint(base)),
  ]);

  const countsLine = storefront
    ? `Verified Catalog Depth: ${storefront.digitalProducts.length} digital SKUs, ${storefront.businessServices.length} enterprise services, ${storefront.liveTvChannels.length} live broadcast channels.`
    : 'Verified Catalog Depth: Live sync via Cloudflare KV & GitHub store repository.';

  const lines = [
    '# PLAYBEAT DIGITAL PRIVATE LIMITED — Qatom Agentic Storefront',
    '',
    '> Official AI-agent commerce read-me (llms.txt) for playbeat.digital.',
    `> Portal: https://playbeat.digital | Qatom Storefront Ready | MCP Master: ${DEFAULT_QATOM_MCP_URL}`,
    `> ${countsLine}`,
    '',
    '## Seller Identity',
    '- Legal Entity: PLAYBEAT DIGITAL (PRIVATE) LIMITED',
    '- Domain: playbeat.digital',
    '- Currency: USD / USD-TDN (0.001 precision) / PKR settlement',
    '',
    '## Endpoints & Catalog Tools',
    '',
  ];

  for (const spec of blueprint) {
    lines.push(`### ${spec.name} (${spec.paid ? `${spec.priceUsdTdn} USD-TDN` : 'Free'})`);
    lines.push(`- Tool Name: \`${spec.toolName}\``);
    lines.push(`- Endpoint: \`${spec.method} ${spec.fullEndpointUrl}\``);
    lines.push(
      `- Auth: ${spec.requiresFulfilmentHeader ? 'Authorization: Bearer <QATOM_FULFILMENT_TOKEN> (set via Qatom Sensitive Request Header)' : 'Public / Free discovery endpoint'}`
    );
    lines.push(`- Description: ${spec.description}`);
    lines.push('- Input Schema:');
    lines.push('```json');
    lines.push(JSON.stringify(spec.inputSchema, null, 2));
    lines.push('```');
    lines.push('');
  }

  return lines.join('\n');
}

async function fetchQatomPublicCatalog(apiBase: string): Promise<QatomMarketplaceItem[]> {
  try {
    const res = await fetch(`${apiBase}/v4/catalog/items?limit=36`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: Array<Record<string, any>> };
    const items = Array.isArray(data.items) ? data.items : [];
    return items
      .filter((item) => item && item.id !== undefined)
      .map((item): QatomMarketplaceItem => ({
        id: Number(item.id),
        name: String(item.name || `Item #${item.id}`),
        description: String(item.description || ''),
        price: Number(item.price || 0),
        provider: String(item.provider || 'Qatom Seller'),
        serviceMethod: String(item.service_method || 'GET'),
        commodityId: typeof item.commodity_id === 'number' ? item.commodity_id : null,
        active: Boolean(item.active ?? true),
        featured: Boolean(item.featured),
        source: 'pay.m.todaq.net/v4/catalog/items',
      }));
  } catch {
    return [];
  }
}

async function fetchQatomAccountSummary(
  apiBase: string,
  clientId: string,
  clientSecret: string
): Promise<QatomOverview['accountInfo']> {
  if (!clientId || !clientSecret) return null;
  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    const tokRes = await fetch(`${apiBase}/v4/account/oauth/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        Accept: 'application/json',
      },
    });
    if (!tokRes.ok) return null;
    const tokJson = (await tokRes.json()) as { access_token?: string };
    const bearer = tokJson.access_token;
    if (!bearer) return null;

    const [accRes, twinsRes, revRes] = await Promise.allSettled([
      fetch(`${apiBase}/v4/account`, {
        headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      }),
      fetch(`${apiBase}/v4/twins`, {
        headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      }),
      fetch(`${apiBase}/v4/catalog/revenue`, {
        headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      }),
    ]);

    let id = '';
    let name = 'Qatom Account';
    let businessName: string | null = null;
    let plan: string | null = null;

    if (accRes.status === 'fulfilled' && accRes.value.ok) {
      const a = (await accRes.value.json()) as Record<string, any>;
      id = String(a.id || '');
      name = String(a.name || name);
      businessName = a.business_name ? String(a.business_name) : null;
      plan = a.plan ? String(a.plan) : null;
    }

    let twinsCount = 0;
    if (twinsRes.status === 'fulfilled' && twinsRes.value.ok) {
      const t = (await twinsRes.value.json()) as Record<string, any>;
      twinsCount = Array.isArray(t.twins) ? t.twins.length : Array.isArray(t) ? t.length : 0;
    }

    let revenueUsdTdn: number | null = null;
    if (revRes.status === 'fulfilled' && revRes.value.ok) {
      const r = (await revRes.value.json()) as Record<string, any>;
      const val = Number(r.total_revenue ?? r.revenue);
      if (Number.isFinite(val)) revenueUsdTdn = val;
    }

    return {
      id,
      name,
      businessName,
      plan,
      revenueUsdTdn,
      twinsCount,
    };
  } catch {
    return null;
  }
}

export async function getQatomOverview(appBaseUrl?: string): Promise<QatomOverview> {
  const env = getQatomEnv();
  const base = (appBaseUrl || getAppUrl()).replace(/\/+$/, '');
  const keyConfigured = Boolean(env.apiKey || env.keyHash);
  const activeHash = env.keyHash || (env.apiKey ? sha256Hex(env.apiKey) : '');

  const [oidcCheck, mcpCheck, marketplaceItems, accountInfo] = await Promise.allSettled([
    fetch(`${env.apiBase}/.well-known/openid-configuration`, { headers: { Accept: 'application/json' } }),
    fetch(`${env.mcpUrl}/.well-known/oauth-protected-resource`, { headers: { Accept: 'application/json' } }),
    fetchQatomPublicCatalog(env.apiBase),
    fetchQatomAccountSummary(env.apiBase, env.clientId, env.clientSecret),
  ]);

  let oidcReachable = false;
  let oidcIssuer: string | null = null;
  if (oidcCheck.status === 'fulfilled' && oidcCheck.value.ok) {
    oidcReachable = true;
    const j = (await oidcCheck.value.json().catch(() => ({}))) as { issuer?: string };
    oidcIssuer = j.issuer || env.apiBase;
  }

  let mcpReachable = false;
  if (mcpCheck.status === 'fulfilled' && mcpCheck.value.ok) {
    mcpReachable = true;
  }

  return {
    verifiedAt: new Date().toISOString(),
    apiBase: env.apiBase,
    mcpUrl: env.mcpUrl,
    portalUrl: QATOM_PORTAL_URL,
    llmsTxtUrl: `${base}/llms.txt`,
    keyConfigured,
    keyHashPrefix: activeHash ? `sha256:${activeHash.slice(0, 12)}…` : null,
    oauthClientConfigured: env.oauthClientConfigured,
    oidcReachable,
    mcpReachable,
    oidcIssuer,
    accountInfo: accountInfo.status === 'fulfilled' ? accountInfo.value : null,
    marketplaceItems: marketplaceItems.status === 'fulfilled' ? marketplaceItems.value : [],
    sellerBlueprint: buildQatomSellerBlueprint(base),
  };
}
