export type NavPage =
  | 'dashboard'
  | 'trade'
  | 'bi'
  | 'leadpulse'
  | 'whatsapp'
  | 'wallet'
  | 'points'
  | 'crm'
  | 'storefront'
  | 'automation'
  | 'analytics'
  | 'security'
  | 'settings'
  | 'help';

export type AssetSymbol = 'BTC' | 'ETH' | 'SOL' | 'XRP' | 'BNB' | 'USDT';
export type TradeAssetSymbol = 'BTC' | 'ETH' | 'SOL' | 'XRP' | 'BNB';

export type LeadStage = 'New' | 'Contacted' | 'Qualified' | 'Proposal' | 'Won' | 'Lost';

export interface MarketAsset {
  symbol: TradeAssetSymbol;
  name: string;
  iconChar: string;
  color: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volumeLabel: string;
  history: number[];
}

export interface Lead {
  id: number;
  externalId?: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  country: string;
  industry: string;
  stage: LeadStage;
  score: number;
  dealValue: number;
  enriched: boolean;
  whatsappVerified: boolean;
  notes: string;
  followUp: string;
  createdAt: string;
  website?: string;
  source?: string;
}

export interface Transaction {
  id: string;
  type: 'deposit' | 'withdraw' | 'transfer' | 'trade' | 'points-convert';
  amount: number;
  asset: string;
  note: string;
  status: 'completed' | 'pending' | 'failed';
  time: string;
}

export interface Campaign {
  id: number;
  name: string;
  industry: string;
  region: string;
  channel: 'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp';
  status: 'Running' | 'Paused' | 'Completed';
  leads: number;
  sent: number;
  replyRate: number;
  roiPct: number;
  createdAt: string;
}

export interface WhatsAppMessage {
  id: string;
  direction: 'in' | 'out';
  text: string;
  time: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface WhatsAppChat {
  id: number;
  from: string;
  company: string;
  phone: string;
  country: string;
  avatarIndex: number;
  unread: number;
  leadId?: number;
  msgs: WhatsAppMessage[];
}

export interface PointsEntry {
  id: string;
  type: 'credit' | 'debit';
  pts: number;
  reason: string;
  time: string;
  status: 'completed';
}

export interface AuditEntry {
  id: string;
  time: string;
  actor: string;
  action: string;
  ip: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface DeviceNode {
  id: string;
  name: string;
  region: string;
  gridX: number;
  gridY: number;
  status: 'online' | 'warning' | 'offline';
  latencyMs: number;
  loadPct: number;
}

export interface SessionRecord {
  id: string;
  device: string;
  location: string;
  ip: string;
  lastActive: string;
  current: boolean;
}

export interface AutomationRule {
  key: string;
  name: string;
  description: string;
  trigger: string;
  enabled: boolean;
  runsToday: number;
}

export interface NotificationItem {
  id: string;
  severity: 'info' | 'warning' | 'success';
  title: string;
  detail: string;
  time: string;
  read: boolean;
}

export interface WorkspaceSettings {
  organization: string;
  domain: string;
  plan: 'Enterprise Global' | 'Growth Scale' | 'Starter';
  baseCurrency: 'USD' | 'EUR' | 'PKR';
  twoFactorRequired: boolean;
  amlAutoScreening: boolean;
  baseLeadCount: number;
  baseVerifiedCount: number;
  baseQualifiedCount: number;
  baseActiveCampaigns: number;
  baseRevenue30d: number;
}

export interface RevenuePoint {
  label: string;
  revenue: number;
  leads: number;
  expenses: number;
}

export interface EcosystemState {
  wallet: {
    usd: number;
    assets: Record<AssetSymbol, number>;
  };
  points: {
    balance: number;
    pending: number;
    redeemed: number;
    ledger: PointsEntry[];
  };
  leads: Lead[];
  txs: Transaction[];
  campaigns: Campaign[];
  chats: WhatsAppChat[];
  activeChat: number;
  waCounters: {
    sent: number;
    delivered: number;
    replies: number;
  };
  automationRules: AutomationRule[];
  audits: AuditEntry[];
  sessions: SessionRecord[];
  devices: DeviceNode[];
  notifications: NotificationItem[];
  settings: WorkspaceSettings;
  revenueSeries: {
    daily: RevenuePoint[];
    weekly: RevenuePoint[];
    monthly: RevenuePoint[];
  };
}

export interface AiInsightReport {
  summary: string;
  leadQualityPct: number;
  campaignRoiPct: number;
  projectedGrowthPct: number;
  recommendations: Array<{
    title: string;
    impact: string;
    module: string;
  }>;
  generatedAt: string;
}

export interface CloudflareZoneSummary {
  id: string;
  name: string;
  status: string;
  nameServers: string[];
  planName: string;
  paused: boolean;
}

export interface CloudflareDnsRecord {
  id: string;
  type: string;
  name: string;
  content: string;
  proxied: boolean;
  ttl: number;
}

export interface CloudflareR2Bucket {
  name: string;
  creationDate: string;
}

export interface CloudflareR2Object {
  key: string;
  size: number;
  lastModified: string;
}

export interface CloudflareOverview {
  apiConfigured: boolean;
  r2Configured: boolean;
  tokenVerified: boolean;
  accountIdMasked: string;
  domain: string;
  r2EndpointHost: string;
  activeBucket: string;
  zone: CloudflareZoneSummary | null;
  dnsRecords: CloudflareDnsRecord[];
  r2Buckets: CloudflareR2Bucket[];
  r2Objects: CloudflareR2Object[];
  sslMode: string;
  error?: string;
}

export interface GoogleAuthStatus {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  alternateRedirectUris?: string[];
  clientId?: string | null;
  projectId?: string;
  grantedScopes?: string[];
  hasCloudScope?: boolean;
  user: {
    email: string;
    name: string;
    picture?: string;
  } | null;
}

export interface GcpOverview {
  verifiedAt: string;
  projectId: string;
  apiKeyConfigured: boolean;
  apiKeyHashPrefix: string | null;
  oauthConfigured: boolean;
  oauthClientId: string | null;
  oauthConnected: boolean;
  hasCloudScope: boolean;
  configuredApisCount: number;
  restrictedApisCatalog: Array<{
    serviceName: string;
    label: string;
    category: 'Data & BigQuery' | 'Observability' | 'Storage & SQL' | 'AI, AdSense & Platform';
  }>;
  enabledServices: Array<{
    name: string;
    title: string;
    state: string;
  }>;
  storageBuckets: Array<{
    id: string;
    name: string;
    location: string;
    storageClass: string;
  }>;
  bigQueryDatasets: Array<{
    id: string;
    datasetId: string;
    location: string;
  }>;
  recentLogs: Array<{
    timestamp: string;
    severity: string;
    logName: string;
    summary: string;
  }>;
  errors: string[];
}

export interface PolarOrganization {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  status: string;
  currency: string;
  createdAt: string;
  detailsSubmittedAt: string | null;
  source: 'api.polar.sh/v1/organizations';
}

export interface PolarProductPrice {
  id: string;
  amountType: string;
  priceAmount: number | null;
  priceCurrency: string;
  recurringInterval: string | null;
}

export interface PolarProduct {
  id: string;
  name: string;
  description: string | null;
  isRecurring: boolean;
  isArchived: boolean;
  organizationId: string;
  createdAt: string;
  prices: PolarProductPrice[];
  source: 'api.polar.sh/v1/products';
}

export interface PolarOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
  productId: string | null;
  customerEmail: string | null;
  createdAt: string;
  source: 'api.polar.sh/v1/orders';
}

export interface PolarOverview {
  configured: boolean;
  verifiedAt: string | null;
  sourceEndpoint: string;
  organizations: PolarOrganization[];
  products: PolarProduct[];
  orders: PolarOrder[];
  error?: string;
}

export interface CloudflareCrmQuote {
  id: string;
  leadId: string;
  sku: string;
  price: number;
  status: string;
  reference: string;
  createdAt: string;
  sentAt: string | null;
  source: string;
}

export interface CloudflareOutreachRecord {
  id: string;
  leadId: string;
  kind: string;
  channel: string;
  subject: string;
  status: string;
  createdAt: string;
  sentAt: string | null;
  source: string;
}

export interface CloudflareWhatsAppStatus {
  configured: boolean;
  wabaId: string;
  waPhoneNumberId: string;
  datasetId: string;
  metaAppConnected: boolean;
  metaAppEmail: string;
  metaDatasetId: string;
  d1ConversationsCount: number;
  d1MessagesCount: number;
  d1PhoneNumbersCount: number;
  d1IntegrationsCount: number;
  recentMetaLogs: Array<{
    id: string;
    timestamp: string;
    channel: string;
    eventName: string;
    status: string;
    detail: string;
  }>;
  source: string;
}

export interface CloudflareWalletRail {
  id: string;
  type: 'tron_trc20' | 'bank_transfer' | 'ewallet';
  label: string;
  addressOrAccount: string;
  networkOrRouting: string;
  currency: string;
  confirmedBalance: number;
  source: string;
}

export interface CloudflareOnChainPayment {
  id: string;
  quoteId: string;
  reference: string;
  txid: string;
  network: string;
  amountExpected: number;
  amountOnchain: number;
  status: string;
  detail: string;
  createdAt: string;
  source: string;
}

export interface CloudflareOrderRecord {
  orderId: string;
  customerEmail: string;
  customerMobile: string;
  paymentRail: string;
  channel: string;
  totalUsd: number;
  status: string;
  createdAt: string;
  source: string;
}

export interface CloudflareEcosystemData {
  configured: boolean;
  verifiedAt: string | null;
  error?: string;
  zones: CloudflareZoneSummary[];
  d1Databases: Array<{ uuid: string; name: string; fileSize: number; createdAt: string }>;
  workers: Array<{ id: string; routesCount: number }>;
  crm: {
    leads: Lead[];
    quotes: CloudflareCrmQuote[];
    outreach: CloudflareOutreachRecord[];
    skippedProbeLeadsCount: number;
  };
  whatsapp: CloudflareWhatsAppStatus;
  wallets: {
    rails: CloudflareWalletRail[];
    payments: CloudflareOnChainPayment[];
    orders: CloudflareOrderRecord[];
    verifiedUsdtBalance: number;
    settledUsdOrders: number;
  };
  audits: AuditEntry[];
}

export interface StorefrontDigitalProduct {
  sku: string;
  publicCode: string;
  name: string;
  category: string;
  platform: string;
  region: string;
  priceUsd: number;
  originalPriceUsd: number;
  pricePkr: number;
  discountPercent: number;
  stockCount: number;
  stockStatus: string;
  deliveryType: string;
  productUrl: string;
  imageUrl: string;
  description: string;
  featured: boolean;
  supplierVerified: boolean;
  source: string;
}

export interface StorefrontBusinessService {
  id: string;
  sku: string;
  category: string;
  name: string;
  shortDescription: string;
  recommendedPkr: number;
  optionalUsd: number;
  packageLevel: string;
  deliveryTime: string;
  deliverables: string[];
  featured: boolean;
  source: string;
}

export interface StorefrontLiveTvChannel {
  id: string;
  name: string;
  category: string;
  country: string;
  language: string;
  quality: string;
  streamType: string;
  streamUrl: string;
  nowPlaying: string;
  tagline: string;
  isLive: boolean;
  source: string;
}

export interface StorefrontOverview {
  verifiedAt: string;
  github: {
    configured: boolean;
    verified: boolean;
    repo: string;
    branch: string;
    defaultBranch: string | null;
    latestCommitSha: string | null;
    latestCommitMessage: string | null;
    pushedAt: string | null;
    error?: string;
  };
  cloudflareKv: {
    configured: boolean;
    verified: boolean;
    namespaceId: string;
    lastPublishedSyncAt: string | null;
  };
  counts: {
    digitalProducts: number;
    businessServices: number;
    liveTvChannels: number;
    categories: string[];
  };
  businessServices: StorefrontBusinessService[];
  liveTvChannels: StorefrontLiveTvChannel[];
  featuredDigitalProducts: StorefrontDigitalProduct[];
}

export interface StorefrontCatalogResponse {
  total: number;
  limit: number;
  offset: number;
  items: StorefrontDigitalProduct[];
  verifiedAt: string;
}

export interface QatomMarketplaceItem {
  id: number;
  name: string;
  description: string;
  price: number;
  provider: string;
  serviceMethod: string;
  commodityId: number | null;
  active: boolean;
  featured: boolean;
  source: 'pay.m.todaq.net/v4/catalog/items';
}

export interface QatomSellerEndpointSpec {
  id: string;
  name: string;
  toolName: string;
  priceUsdTdn: string;
  paid: boolean;
  method: 'GET' | 'POST';
  endpointPath: string;
  fullEndpointUrl: string;
  requiresFulfilmentHeader: boolean;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface QatomOverview {
  verifiedAt: string;
  apiBase: string;
  mcpUrl: string;
  portalUrl: string;
  llmsTxtUrl: string;
  keyConfigured: boolean;
  keyHashPrefix: string | null;
  oauthClientConfigured: boolean;
  oidcReachable: boolean;
  mcpReachable: boolean;
  oidcIssuer: string | null;
  accountInfo: {
    id: string;
    name: string;
    businessName: string | null;
    plan: string | null;
    revenueUsdTdn: number | null;
    twinsCount: number;
  } | null;
  marketplaceItems: QatomMarketplaceItem[];
  sellerBlueprint: QatomSellerEndpointSpec[];
  error?: string;
}

export interface MetaGraphDiagnosticError {
  endpoint: string;
  message: string;
  type: string;
  code: number | null;
  subcode: number | null;
  fbtraceId?: string;
}

export interface MetaDeclaredAsset {
  category:
    | 'Facebook Page'
    | 'Instagram Account'
    | 'Catalog'
    | 'App'
    | 'Pixel'
    | 'Dataset'
    | 'WhatsApp Account'
    | 'Messaging Account'
    | 'Creative Folder';
  name: string;
  accessLevel: string;
  verificationStatus: 'verified_live' | 'declared_unverified';
  verifiedId?: string;
}

export interface MetaVerifiedPage {
  id: string;
  name: string;
  category?: string;
  fanCount?: number;
  instagramAccount?: {
    id: string;
    username: string;
    followersCount?: number;
    mediaCount?: number;
  } | null;
}

export interface MetaVerifiedWaba {
  id: string;
  name: string;
  currency?: string;
  reviewStatus?: string;
  phoneNumbers: Array<{
    id: string;
    displayPhoneNumber: string;
    verifiedName: string;
    qualityRating?: string;
    codeVerificationStatus?: string;
  }>;
}

export interface MetaVerifiedCatalog {
  id: string;
  name: string;
  productCount?: number;
}

export interface MetaOverview {
  verifiedAt: string;
  graphApiVersion: string;
  tokenConfigured: boolean;
  tokenHashPrefix: string | null;
  systemUser: {
    id: string;
    name: string;
    role: string;
    verifiedLive: boolean;
    liveName?: string;
    liveId?: string;
  };
  configuredIds: {
    wabaId: string;
    waPhoneNumberId: string;
    datasetId: string;
    pixelId: string;
    pageId: string;
    igAccountId: string;
    catalogId: string;
    source: string;
  };
  graphStatus: 'verified' | 'blocked' | 'unconfigured' | 'error';
  graphError: MetaGraphDiagnosticError | null;
  permissions: Array<{ permission: string; status: string }>;
  verifiedPages: MetaVerifiedPage[];
  verifiedWabas: MetaVerifiedWaba[];
  verifiedCatalogs: MetaVerifiedCatalog[];
  verifiedDataset: {
    id: string;
    name: string;
    lastFiredTime?: string;
  } | null;
  declaredPortfolioAssets: MetaDeclaredAsset[];
}

export interface MetaCapiDispatchResult {
  ok: boolean;
  datasetId: string;
  eventName: string;
  eventId: string;
  eventsReceived: number;
  fbtraceId?: string;
  error?: MetaGraphDiagnosticError;
}

export interface MetaWhatsAppSendResult {
  ok: boolean;
  phoneNumberId: string;
  to: string;
  messageId?: string;
  waId?: string;
  error?: MetaGraphDiagnosticError;
}


