import type {
  AiInsightReport,
  CloudflareDnsRecord,
  CloudflareEcosystemData,
  CloudflareOverview,
  CloudflareR2Object,
  CloudflareZoneSummary,
  EcosystemState,
  GcpOverview,
  GoogleAuthStatus,
  Lead,
  MetaCapiDispatchResult,
  MetaOverview,
  MetaWhatsAppSendResult,
  PolarOverview,
  PolarProduct,
  QatomOverview,
  StorefrontCatalogResponse,
  StorefrontOverview,
  TradeAssetSymbol,
} from '../types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ ok: boolean; timestamp: string; dbReady: boolean }>('/api/health'),
  getState: () => request<EcosystemState>('/api/state'),
  getLiveMarkets: () =>
    request<{ quotes: Record<TradeAssetSymbol, number>; source: string }>('/api/markets'),

  walletTransaction: (payload: {
    kind: 'deposit' | 'withdraw' | 'transfer';
    amount: number;
    destination: string;
  }) =>
    request<EcosystemState>('/api/wallet/transaction', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  executeTrade: (payload: {
    side: 'buy' | 'sell';
    symbol: TradeAssetSymbol;
    quantity: number;
    unitPrice: number;
  }) =>
    request<EcosystemState>('/api/trade', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createLead: (payload: Partial<Lead>) =>
    request<{ state: EcosystemState; lead: Lead }>('/api/leads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLead: (id: number, patch: Partial<Lead>) =>
    request<EcosystemState>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteLead: (id: number) =>
    request<EcosystemState>(`/api/leads/${id}`, {
      method: 'DELETE',
    }),

  enrichAllLeads: () =>
    request<{ state: EcosystemState; updatedCount: number }>('/api/leads/enrich-all', {
      method: 'POST',
    }),

  createCampaign: (payload: {
    name: string;
    industry: string;
    region: string;
    channel?: 'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp';
  }) =>
    request<EcosystemState>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleCampaign: (id: number) =>
    request<EcosystemState>(`/api/campaigns/${id}/toggle`, {
      method: 'POST',
    }),

  sendWhatsApp: (chatId: number, text: string) =>
    request<EcosystemState>('/api/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify({ chatId, text }),
    }),

  setActiveChat: (chatId: number) =>
    request<EcosystemState>('/api/whatsapp/active', {
      method: 'PATCH',
      body: JSON.stringify({ chatId }),
    }),

  pointsAction: (payload: {
    action: 'earn' | 'redeem' | 'convert';
    points?: number;
    reason?: string;
    rewardName?: string;
    creditWallet?: boolean;
  }) =>
    request<EcosystemState>('/api/points/action', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleAutomation: (key: string) =>
    request<EcosystemState>(`/api/automation/${key}/toggle`, {
      method: 'POST',
    }),

  markAllNotificationsRead: () =>
    request<EcosystemState>('/api/notifications/read-all', {
      method: 'POST',
    }),

  revokeSession: (id: string) =>
    request<EcosystemState>(`/api/security/sessions/${id}`, {
      method: 'DELETE',
    }),

  updateSettings: (patch: Partial<EcosystemState['settings']>) =>
    request<EcosystemState>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  resetDemo: () =>
    request<EcosystemState>('/api/reset', {
      method: 'POST',
    }),

  generateAiInsights: () =>
    request<{ report: AiInsightReport; state: EcosystemState }>('/api/ai/insights', {
      method: 'POST',
    }),

  scoreLeadWithAi: (id: number) =>
    request<{
      state: EcosystemState;
      rationale: string;
      nextAction: string;
      score: number;
    }>(`/api/ai/score-lead/${id}`, {
      method: 'POST',
    }),

  draftWhatsAppReply: (chatId: number) =>
    request<{ reply: string }>('/api/ai/draft-reply', {
      method: 'POST',
      body: JSON.stringify({ chatId }),
    }),

  // Google OAuth 2.0 & Google Cloud Platform
  getGoogleAuthStatus: () => request<GoogleAuthStatus>('/api/auth/status'),
  getGoogleAuthUrl: (scopeMode: 'identity' | 'gcp' = 'identity') =>
    request<{ url: string; redirectUri: string; scope: string }>(
      `/api/auth/url?scopeMode=${encodeURIComponent(scopeMode)}`
    ),
  logoutGoogleAuth: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),
  getGcpOverview: () => request<GcpOverview>('/api/gcp/overview'),

  // Cloudflare Zone, DNS, R2 & Ecosystem (CRM, WhatsApp, Wallets)
  getCloudflareOverview: (domain?: string) =>
    request<CloudflareOverview>(
      `/api/cloudflare/overview${domain ? `?domain=${encodeURIComponent(domain)}` : ''}`
    ),

  getCloudflareEcosystem: () => request<CloudflareEcosystemData>('/api/cloudflare/ecosystem'),

  syncCloudflareEcosystem: () =>
    request<{ ecosystem: CloudflareEcosystemData; state: EcosystemState }>('/api/cloudflare/sync', {
      method: 'POST',
    }),

  ensureCloudflareZone: (domain: string) =>
    request<{ zone: CloudflareZoneSummary; overview: CloudflareOverview }>(
      '/api/cloudflare/zone/ensure',
      {
        method: 'POST',
        body: JSON.stringify({ domain }),
      }
    ),

  createCloudflareDns: (payload: {
    zoneId: string;
    type: string;
    name: string;
    content: string;
    proxied: boolean;
  }) =>
    request<{ record: CloudflareDnsRecord }>('/api/cloudflare/dns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteCloudflareDns: (zoneId: string, recordId: string) =>
    request<{ ok: boolean }>(`/api/cloudflare/dns/${zoneId}/${recordId}`, {
      method: 'DELETE',
    }),

  purgeCloudflareCache: (zoneId: string) =>
    request<{ ok: boolean }>('/api/cloudflare/cache/purge', {
      method: 'POST',
      body: JSON.stringify({ zoneId }),
    }),

  createR2Bucket: (name: string) =>
    request<{ ok: boolean }>('/api/cloudflare/r2/buckets', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  listR2Objects: (bucket: string) =>
    request<{ bucket: string; objects: CloudflareR2Object[] }>(
      `/api/cloudflare/r2/objects?bucket=${encodeURIComponent(bucket)}`
    ),

  snapshotToR2: (bucket: string) =>
    request<{ ok: boolean; key: string; bucket: string }>('/api/cloudflare/r2/snapshot', {
      method: 'POST',
      body: JSON.stringify({ bucket }),
    }),

  // Polar.sh Verified Billing Gateway
  getPolarOverview: () => request<PolarOverview>('/api/polar/overview'),

  createPolarProduct: (payload: {
    organizationId: string;
    name: string;
    description?: string;
    priceUsdCents: number;
    recurringInterval?: 'month' | 'year' | null;
  }) =>
    request<{ product: PolarProduct; overview: PolarOverview }>('/api/polar/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createPolarCheckout: (payload: { productId: string; customerEmail?: string }) =>
    request<{ id: string; url: string; status: string }>('/api/polar/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Verified Storefront Catalog (Cloudflare KV + GitHub storefulhistorylnew)
  getStorefrontOverview: () => request<StorefrontOverview>('/api/storefront/overview'),

  syncStorefrontCatalog: () =>
    request<StorefrontOverview>('/api/storefront/sync', { method: 'POST' }),

  queryStorefrontCatalog: (params: {
    q?: string;
    category?: string;
    maxPriceUsd?: number;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.maxPriceUsd && params.maxPriceUsd > 0) qs.set('maxPriceUsd', String(params.maxPriceUsd));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset !== undefined) qs.set('offset', String(params.offset));
    return request<StorefrontCatalogResponse>(`/api/storefront/catalog?${qs.toString()}`);
  },

  // Qatom Agentic Commerce & MCP Integration
  getQatomOverview: () => request<QatomOverview>('/api/qatom/overview'),

  testQatomCatalogSearch: (payload: { query?: string; kind?: 'digital' | 'services' | 'livetv'; limit?: number }) =>
    request<{ result: any; summary: string }>('/api/qatom/catalog-search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitQatomFeedback: (payload: { message: string; rating?: number }) =>
    request<{ result: any; summary: string }>('/api/qatom/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Meta Business Portfolio, Conversions API & WhatsApp Cloud API
  getMetaOverview: () => request<MetaOverview>('/api/meta/overview'),

  syncMetaAssets: () =>
    request<{ overview: MetaOverview; state: EcosystemState }>('/api/meta/sync', {
      method: 'POST',
    }),

  sendMetaCapiEvent: (payload: {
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
  }) =>
    request<MetaCapiDispatchResult>('/api/meta/capi/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendMetaWhatsAppMessage: (payload: {
    phoneNumberId?: string;
    to: string;
    mode?: 'text' | 'template';
    body?: string;
    templateName?: string;
    languageCode?: string;
  }) =>
    request<MetaWhatsAppSendResult>('/api/meta/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

