import crypto from 'node:crypto';
import type {
  CloudflareWhatsAppStatus,
  MetaCapiDispatchResult,
  MetaDeclaredAsset,
  MetaGraphDiagnosticError,
  MetaOverview,
  MetaVerifiedCatalog,
  MetaVerifiedPage,
  MetaVerifiedWaba,
  MetaWhatsAppSendResult,
} from '../src/types.ts';

const META_GRAPH_VERSION = 'v23.0';
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const SAFE_META_ID_RE = /^[0-9]{5,32}$/;
const SAFE_PHONE_RE = /^[0-9]{7,16}$/;
const ALLOWED_CAPI_EVENTS = new Set([
  'Purchase',
  'Lead',
  'InitiateCheckout',
  'ViewContent',
  'CompleteRegistration',
  'Contact',
]);
const ALLOWED_ACTION_SOURCES = new Set(['website', 'business_messaging', 'system_generated', 'app']);

const SYSTEM_USER_DECLARED_ASSETS: Array<Omit<MetaDeclaredAsset, 'verificationStatus' | 'verifiedId'>> = [
  { category: 'Facebook Page', name: 'Playbeat Digital', accessLevel: 'Full access' },
  { category: 'Instagram Account', name: 'playbeatdigital', accessLevel: 'Full access' },
  { category: 'Catalog', name: 'WhatsApp Product Catalog (#1)', accessLevel: 'Full access' },
  { category: 'Catalog', name: 'WhatsApp Product Catalog (#2)', accessLevel: 'Full access' },
  {
    category: 'App',
    name: 'Conversions API Application',
    accessLevel: 'Partial access (Develop app, View insights, Test app)',
  },
  { category: 'App', name: 'Consumer', accessLevel: 'Full access' },
  { category: 'App', name: 'PlaybeatLive', accessLevel: 'Full access' },
  { category: 'App', name: 'MyPlaybeat', accessLevel: 'Full access' },
  { category: 'App', name: 'Playbeat Digital', accessLevel: 'Full access' },
  { category: 'App', name: 'PB WA', accessLevel: 'Full access' },
  { category: 'Pixel', name: 'fd', accessLevel: 'Full access' },
  { category: 'Pixel', name: 'improv', accessLevel: 'Full access' },
  {
    category: 'Pixel',
    name: 'WhatsApp Marketing Message Event Sharing',
    accessLevel: 'Full access',
  },
  { category: 'Pixel', name: 'Consumer', accessLevel: 'Full access' },
  { category: 'WhatsApp Account', name: 'Playbeat Digital', accessLevel: 'Full access' },
  { category: 'WhatsApp Account', name: 'unknown', accessLevel: 'Full access' },
  { category: 'Messaging Account', name: 'Playbeatdigital', accessLevel: 'Full access' },
  { category: 'Messaging Account', name: 'Playbeat Digital', accessLevel: 'Full access' },
  { category: 'Messaging Account', name: 'playbeatarena', accessLevel: 'Full access' },
  {
    category: 'Dataset',
    name: 'WhatsApp Marketing Message Event Sharing',
    accessLevel: 'Full access',
  },
  { category: 'Dataset', name: 'Consumer', accessLevel: 'Full access' },
  { category: 'Dataset', name: 'fd', accessLevel: 'Full access' },
  { category: 'Dataset', name: 'improv', accessLevel: 'Full access' },
  { category: 'Creative Folder', name: 'fggg', accessLevel: 'Full access' },
];

export function getMetaEnvConfig(cfWhatsApp?: CloudflareWhatsAppStatus | null) {
  const accessToken = (process.env['META_ACCESS_TOKEN'] || '').trim();
  const systemUserId = (process.env['META_SYSTEM_USER_ID'] || '61594372774705').trim();
  const wabaId = (process.env['META_WABA_ID'] || cfWhatsApp?.wabaId || '').trim();
  const waPhoneNumberId = (
    process.env['META_WA_PHONE_NUMBER_ID'] ||
    cfWhatsApp?.waPhoneNumberId ||
    ''
  ).trim();
  const datasetId = (
    process.env['META_DATASET_ID'] ||
    cfWhatsApp?.datasetId ||
    cfWhatsApp?.metaDatasetId ||
    ''
  ).trim();
  const pixelId = (process.env['META_PIXEL_ID'] || '').trim();
  const pageId = (process.env['META_PAGE_ID'] || '').trim();
  const igAccountId = (process.env['META_IG_ACCOUNT_ID'] || '').trim();
  const catalogId = (process.env['META_CATALOG_ID'] || '').trim();

  const sourceParts: string[] = [];
  if (process.env['META_WABA_ID'] || process.env['META_DATASET_ID'] || process.env['META_WA_PHONE_NUMBER_ID']) {
    sourceParts.push('Server Env Secrets');
  }
  if (cfWhatsApp?.wabaId || cfWhatsApp?.waPhoneNumberId || cfWhatsApp?.datasetId || cfWhatsApp?.metaDatasetId) {
    sourceParts.push('Cloudflare KV (pb:meta:config:v1)');
  }
  if (sourceParts.length === 0) {
    sourceParts.push('Pending Server Env / KV IDs');
  }

  return {
    accessToken,
    systemUserId,
    wabaId,
    waPhoneNumberId,
    datasetId,
    pixelId,
    pageId,
    igAccountId,
    catalogId,
    source: sourceParts.join(' + '),
  };
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase(), 'utf8').digest('hex');
}

function sha256Prefix(value: string): string {
  return `sha256:${crypto.createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 12)}…`;
}

interface MetaGraphErrorPayload {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  fbtrace_id?: string;
}

async function metaGraphFetch<T>(
  path: string,
  accessToken: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<{ ok: boolean; data?: T; error?: MetaGraphDiagnosticError }> {
  try {
    const res = await fetch(`${META_GRAPH_BASE}${path}`, {
      method: options.method || 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });

    const json = (await res.json().catch(() => ({}))) as T & {
      error?: MetaGraphErrorPayload;
    };

    if (!res.ok || json.error) {
      const err = json.error;
      return {
        ok: false,
        error: {
          endpoint: path.split('?')[0],
          message: err?.message || `Meta Graph API HTTP ${res.status}`,
          type: err?.type || 'GraphException',
          code: typeof err?.code === 'number' ? err.code : res.status,
          subcode: typeof err?.error_subcode === 'number' ? err.error_subcode : null,
          ...(err?.fbtrace_id ? { fbtraceId: err.fbtrace_id } : {}),
        },
      };
    }

    return { ok: true, data: json };
  } catch (err: any) {
    return {
      ok: false,
      error: {
        endpoint: path.split('?')[0],
        message: err?.message || 'Unable to reach graph.facebook.com',
        type: 'NetworkError',
        code: null,
        subcode: null,
      },
    };
  }
}

export async function getMetaOverview(cfWhatsApp?: CloudflareWhatsAppStatus | null): Promise<MetaOverview> {
  const cfg = getMetaEnvConfig(cfWhatsApp);

  const declaredAssets: MetaDeclaredAsset[] = SYSTEM_USER_DECLARED_ASSETS.map((item) => ({
    ...item,
    verificationStatus: 'declared_unverified',
  }));

  const overview: MetaOverview = {
    verifiedAt: new Date().toISOString(),
    graphApiVersion: META_GRAPH_VERSION,
    tokenConfigured: Boolean(cfg.accessToken),
    tokenHashPrefix: cfg.accessToken ? sha256Prefix(cfg.accessToken) : null,
    systemUser: {
      id: cfg.systemUserId,
      name: 'Conversions API System User',
      role: 'Employee access',
      verifiedLive: false,
    },
    configuredIds: {
      wabaId: cfg.wabaId,
      waPhoneNumberId: cfg.waPhoneNumberId,
      datasetId: cfg.datasetId,
      pixelId: cfg.pixelId,
      pageId: cfg.pageId,
      igAccountId: cfg.igAccountId,
      catalogId: cfg.catalogId,
      source: cfg.source,
    },
    graphStatus: cfg.accessToken ? 'error' : 'unconfigured',
    graphError: null,
    permissions: [],
    verifiedPages: [],
    verifiedWabas: [],
    verifiedCatalogs: [],
    verifiedDataset: null,
    declaredPortfolioAssets: declaredAssets,
  };

  if (!cfg.accessToken) {
    return overview;
  }

  const meRes = await metaGraphFetch<{ id?: string; name?: string }>(
    '/me?fields=id,name',
    cfg.accessToken
  );

  if (!meRes.ok) {
    const err = meRes.error!;
    overview.graphError = err;
    overview.graphStatus =
      err.code === 200 || err.subcode === 5258005 || /blocked/i.test(err.message)
        ? 'blocked'
        : 'error';
    return overview;
  }

  overview.graphStatus = 'verified';
  overview.systemUser.verifiedLive = true;
  overview.systemUser.liveId = meRes.data?.id;
  overview.systemUser.liveName = meRes.data?.name;

  const [permRes, pagesRes, wabaRes, catalogsRes, datasetRes] = await Promise.all([
    metaGraphFetch<{ data?: Array<{ permission: string; status: string }> }>(
      '/me/permissions',
      cfg.accessToken
    ),
    metaGraphFetch<{
      data?: Array<{
        id: string;
        name: string;
        category?: string;
        fan_count?: number;
        instagram_business_account?: {
          id: string;
          username: string;
          followers_count?: number;
          media_count?: number;
        };
      }>;
    }>(
      '/me/accounts?fields=id,name,category,fan_count,instagram_business_account{id,username,followers_count,media_count}',
      cfg.accessToken
    ),
    metaGraphFetch<{
      data?: Array<{
        id: string;
        name: string;
        currency?: string;
        account_review_status?: string;
        phone_numbers?: {
          data?: Array<{
            id: string;
            display_phone_number: string;
            verified_name: string;
            quality_rating?: string;
            code_verification_status?: string;
          }>;
        };
      }>;
    }>(
      '/me/assigned_whatsapp_business_accounts?fields=id,name,currency,account_review_status,phone_numbers{id,display_phone_number,verified_name,quality_rating,code_verification_status}',
      cfg.accessToken
    ),
    metaGraphFetch<{
      data?: Array<{ id: string; name: string; product_count?: number }>;
    }>('/me/assigned_product_catalogs?fields=id,name,product_count', cfg.accessToken),
    SAFE_META_ID_RE.test(cfg.datasetId)
      ? metaGraphFetch<{ id: string; name?: string; last_fired_time?: string }>(
          `/${cfg.datasetId}?fields=id,name,last_fired_time`,
          cfg.accessToken
        )
      : Promise.resolve(null),
  ]);

  if (permRes.ok && Array.isArray(permRes.data?.data)) {
    overview.permissions = permRes.data.data;
  }

  if (pagesRes.ok && Array.isArray(pagesRes.data?.data)) {
    overview.verifiedPages = pagesRes.data.data.map(
      (p): MetaVerifiedPage => ({
        id: p.id,
        name: p.name,
        category: p.category,
        fanCount: typeof p.fan_count === 'number' ? p.fan_count : undefined,
        instagramAccount: p.instagram_business_account
          ? {
              id: p.instagram_business_account.id,
              username: p.instagram_business_account.username,
              followersCount: p.instagram_business_account.followers_count,
              mediaCount: p.instagram_business_account.media_count,
            }
          : null,
      })
    );
  }

  if (wabaRes.ok && Array.isArray(wabaRes.data?.data)) {
    overview.verifiedWabas = wabaRes.data.data.map(
      (w): MetaVerifiedWaba => ({
        id: w.id,
        name: w.name,
        currency: w.currency,
        reviewStatus: w.account_review_status,
        phoneNumbers: Array.isArray(w.phone_numbers?.data)
          ? w.phone_numbers.data.map((pn) => ({
              id: pn.id,
              displayPhoneNumber: pn.display_phone_number,
              verifiedName: pn.verified_name,
              qualityRating: pn.quality_rating,
              codeVerificationStatus: pn.code_verification_status,
            }))
          : [],
      })
    );

    if (!overview.configuredIds.wabaId && overview.verifiedWabas[0]?.id) {
      overview.configuredIds.wabaId = overview.verifiedWabas[0].id;
    }
    const firstPhone = overview.verifiedWabas.flatMap((w) => w.phoneNumbers)[0];
    if (!overview.configuredIds.waPhoneNumberId && firstPhone?.id) {
      overview.configuredIds.waPhoneNumberId = firstPhone.id;
    }
  }

  if (catalogsRes.ok && Array.isArray(catalogsRes.data?.data)) {
    overview.verifiedCatalogs = catalogsRes.data.data.map(
      (c): MetaVerifiedCatalog => ({
        id: c.id,
        name: c.name,
        productCount: typeof c.product_count === 'number' ? c.product_count : undefined,
      })
    );
  }

  if (datasetRes && datasetRes.ok && datasetRes.data?.id) {
    overview.verifiedDataset = {
      id: datasetRes.data.id,
      name: datasetRes.data.name || datasetRes.data.id,
      lastFiredTime: datasetRes.data.last_fired_time,
    };
  }

  // Upgrade declared assets to verified_live when matched in live Graph API responses
  overview.declaredPortfolioAssets = declaredAssets.map((asset) => {
    const normName = asset.name.toLowerCase();
    if (asset.category === 'Facebook Page') {
      const match = overview.verifiedPages.find((p) => p.name.toLowerCase() === normName);
      if (match) return { ...asset, verificationStatus: 'verified_live', verifiedId: match.id };
    }
    if (asset.category === 'Instagram Account') {
      const match = overview.verifiedPages.find(
        (p) => p.instagramAccount?.username.toLowerCase() === normName
      )?.instagramAccount;
      if (match) return { ...asset, verificationStatus: 'verified_live', verifiedId: match.id };
    }
    if (asset.category === 'WhatsApp Account' || asset.category === 'Messaging Account') {
      const match = overview.verifiedWabas.find((w) => w.name.toLowerCase() === normName);
      if (match) return { ...asset, verificationStatus: 'verified_live', verifiedId: match.id };
    }
    if (asset.category === 'Catalog') {
      const match = overview.verifiedCatalogs.find((c) => normName.includes(c.name.toLowerCase()));
      if (match) return { ...asset, verificationStatus: 'verified_live', verifiedId: match.id };
    }
    if (
      (asset.category === 'Dataset' || asset.category === 'Pixel') &&
      overview.verifiedDataset &&
      overview.verifiedDataset.name.toLowerCase() === normName
    ) {
      return {
        ...asset,
        verificationStatus: 'verified_live',
        verifiedId: overview.verifiedDataset.id,
      };
    }
    return asset;
  });

  return overview;
}

export async function sendMetaConversionsEvent(
  input: {
    datasetId?: string;
    eventName: string;
    value?: number;
    currency?: string;
    email?: string;
    phone?: string;
    externalId?: string;
    eventSourceUrl?: string;
    actionSource?: string;
    testEventCode?: string;
  },
  cfWhatsApp?: CloudflareWhatsAppStatus | null
): Promise<MetaCapiDispatchResult> {
  const cfg = getMetaEnvConfig(cfWhatsApp);
  if (!cfg.accessToken) {
    throw new Error('META_ACCESS_TOKEN is not configured in Settings > Secrets.');
  }

  const datasetId = String(input.datasetId || cfg.datasetId || '').trim();
  if (!SAFE_META_ID_RE.test(datasetId)) {
    throw new Error('Valid numeric Meta Dataset / Pixel ID is required (set META_DATASET_ID or enter Dataset ID).');
  }

  const eventName = String(input.eventName || '').trim();
  if (!ALLOWED_CAPI_EVENTS.has(eventName)) {
    throw new Error(`Unsupported Conversions API event name "${eventName}".`);
  }

  const currency = String(input.currency || 'USD').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error('Currency must be a valid 3-letter ISO code (e.g., USD, PKR).');
  }

  const actionSource = ALLOWED_ACTION_SOURCES.has(String(input.actionSource || 'website'))
    ? String(input.actionSource || 'website')
    : 'website';

  const userData: Record<string, string[]> = {};
  if (input.email && input.email.trim()) {
    userData['em'] = [sha256Hex(input.email)];
  }
  if (input.phone && input.phone.replace(/\D/g, '')) {
    userData['ph'] = [sha256Hex(input.phone.replace(/\D/g, ''))];
  }
  if (input.externalId && input.externalId.trim()) {
    userData['external_id'] = [sha256Hex(input.externalId)];
  }

  const eventId = `pb-capi-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const eventPayload: Record<string, unknown> = {
    event_name: eventName,
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: actionSource,
    event_source_url:
      input.eventSourceUrl && input.eventSourceUrl.startsWith('https://')
        ? input.eventSourceUrl
        : 'https://playbeat.digital',
    user_data: userData,
  };

  const numValue = Number(input.value);
  if (Number.isFinite(numValue) && numValue > 0) {
    eventPayload['custom_data'] = {
      currency,
      value: Number(numValue.toFixed(2)),
    };
  }

  const body: Record<string, unknown> = {
    data: [eventPayload],
    ...(input.testEventCode?.trim() ? { test_event_code: input.testEventCode.trim().slice(0, 40) } : {}),
  };

  const res = await metaGraphFetch<{ events_received?: number; fbtrace_id?: string }>(
    `/${datasetId}/events`,
    cfg.accessToken,
    { method: 'POST', body }
  );

  if (!res.ok) {
    return {
      ok: false,
      datasetId,
      eventName,
      eventId,
      eventsReceived: 0,
      error: res.error,
    };
  }

  return {
    ok: true,
    datasetId,
    eventName,
    eventId,
    eventsReceived: Number(res.data?.events_received || 1),
    fbtraceId: res.data?.fbtrace_id,
  };
}

export async function sendWhatsAppCloudMessage(
  input: {
    phoneNumberId?: string;
    to: string;
    mode?: 'text' | 'template';
    body?: string;
    templateName?: string;
    languageCode?: string;
  },
  cfWhatsApp?: CloudflareWhatsAppStatus | null
): Promise<MetaWhatsAppSendResult> {
  const cfg = getMetaEnvConfig(cfWhatsApp);
  if (!cfg.accessToken) {
    throw new Error('META_ACCESS_TOKEN is not configured in Settings > Secrets.');
  }

  const phoneNumberId = String(input.phoneNumberId || cfg.waPhoneNumberId || '').trim();
  if (!SAFE_META_ID_RE.test(phoneNumberId)) {
    throw new Error('Valid numeric WhatsApp Phone Number ID is required (META_WA_PHONE_NUMBER_ID or Cloudflare KV).');
  }

  const to = String(input.to || '').replace(/\D/g, '');
  if (!SAFE_PHONE_RE.test(to)) {
    throw new Error('Recipient phone number must contain 7–16 digits with country code (E.164 digits).');
  }

  const mode = input.mode === 'template' ? 'template' : 'text';
  let payload: Record<string, unknown>;

  if (mode === 'template') {
    const templateName = String(input.templateName || 'hello_world').trim();
    if (!/^[a-z0-9_]{1,128}$/.test(templateName)) {
      throw new Error('Template name must contain lowercase letters, digits, or underscores.');
    }
    const languageCode = String(input.languageCode || 'en_US').trim();
    payload = {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
      },
    };
  } else {
    const textBody = String(input.body || '').trim();
    if (!textBody || textBody.length > 1024) {
      throw new Error('Message text must be 1–1024 characters.');
    }
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: textBody },
    };
  }

  const res = await metaGraphFetch<{
    contacts?: Array<{ wa_id?: string }>;
    messages?: Array<{ id?: string }>;
  }>(`/${phoneNumberId}/messages`, cfg.accessToken, {
    method: 'POST',
    body: payload,
  });

  if (!res.ok) {
    return {
      ok: false,
      phoneNumberId,
      to,
      error: res.error,
    };
  }

  return {
    ok: true,
    phoneNumberId,
    to,
    messageId: res.data?.messages?.[0]?.id,
    waId: res.data?.contacts?.[0]?.wa_id,
  };
}
