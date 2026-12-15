import type {
  StorefrontBusinessService,
  StorefrontCatalogResponse,
  StorefrontDigitalProduct,
  StorefrontLiveTvChannel,
  StorefrontOverview,
} from '../src/types.ts';

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';
const DEFAULT_KV_NAMESPACE_ID = 'bcc870e4a4b24a08b7b110a1c86a7b3e';
const DEFAULT_STORE_REPO = 'uzzirulzz-cyber/storefulhistorylnew';
const DEFAULT_STORE_BRANCH = 'feat/playbeat-full-supplier-catalogue';

interface RawKvCatalog {
  digitalProducts?: Array<Record<string, any>>;
  businessServices?: Array<Record<string, any>>;
  liveTvChannels?: Array<Record<string, any>>;
  liveTvPlans?: Array<Record<string, any>>;
  lastPublishedSyncAt?: string;
}

interface StorefrontCacheEntry {
  fetchedAt: number;
  repoInfo: StorefrontOverview['github'];
  kvStats: StorefrontOverview['cloudflareKv'];
  digitalProducts: StorefrontDigitalProduct[];
  businessServices: StorefrontBusinessService[];
  liveTvChannels: StorefrontLiveTvChannel[];
  lastPublishedSyncAt: string | null;
}

let cachedCatalog: StorefrontCacheEntry | null = null;

function getStoreEnv() {
  return {
    cfToken: (process.env['CLOUDFLARE_API_TOKEN'] || '').trim(),
    cfAccountId: (process.env['CLOUDFLARE_ACCOUNT_ID'] || '').trim(),
    cfKvId: (process.env['CLOUDFLARE_KV_NAMESPACE_ID'] || DEFAULT_KV_NAMESPACE_ID).trim(),
    githubToken: (process.env['GITHUB_TOKEN'] || '').trim(),
    repo: (process.env['PLAYBEAT_STORE_REPO'] || DEFAULT_STORE_REPO).trim(),
    branch: (process.env['PLAYBEAT_STORE_BRANCH'] || DEFAULT_STORE_BRANCH).trim(),
  };
}

async function fetchCfKvCatalog(accountId: string, namespaceId: string, token: string): Promise<RawKvCatalog | null> {
  if (!accountId || !namespaceId || !token) return null;
  try {
    const res = await fetch(
      `${CF_API_BASE}/accounts/${accountId}/storage/kv/namespaces/${namespaceId}/values/${encodeURIComponent('pb:catalog:v1')}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!res.ok) return null;
    const text = await res.text();
    const parsed = JSON.parse(text) as RawKvCatalog;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchGithubRepoMeta(
  repo: string,
  branch: string,
  token: string
): Promise<StorefrontOverview['github']> {
  const base: StorefrontOverview['github'] = {
    configured: Boolean(token),
    verified: false,
    repo,
    branch,
    defaultBranch: null,
    latestCommitSha: null,
    latestCommitMessage: null,
    pushedAt: null,
  };

  if (!token) return base;

  try {
    const [repoRes, commitRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'PlayBeat-Global-Ecosystem',
        },
      }),
      fetch(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'PlayBeat-Global-Ecosystem',
        },
      }),
    ]);

    if (!repoRes.ok) {
      base.error = `GitHub repository verification failed (${repoRes.status}).`;
      return base;
    }

    const repoJson = (await repoRes.json()) as Record<string, any>;
    base.verified = true;
    base.defaultBranch = repoJson.default_branch ? String(repoJson.default_branch) : null;
    base.pushedAt = repoJson.pushed_at ? String(repoJson.pushed_at) : null;

    if (commitRes.ok) {
      const commitJson = (await commitRes.json()) as Record<string, any>;
      base.latestCommitSha = commitJson.sha ? String(commitJson.sha).slice(0, 7) : null;
      base.latestCommitMessage = commitJson.commit?.message
        ? String(commitJson.commit.message).split('\n')[0].slice(0, 120)
        : null;
    }

    return base;
  } catch (err: any) {
    base.error = err?.message || 'GitHub repository verification failed.';
    return base;
  }
}

async function fetchGithubCatalogJson(
  repo: string,
  branch: string,
  token: string
): Promise<RawKvCatalog | null> {
  if (!token) return null;
  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/contents/deploy/catalog-seed.json?ref=${encodeURIComponent(branch)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.raw+json',
          'User-Agent': 'PlayBeat-Global-Ecosystem',
        },
      }
    );
    if (!res.ok) return null;
    const parsed = (await res.json()) as RawKvCatalog;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeDigitalProduct(
  raw: Record<string, any>,
  sourceLabel: string
): StorefrontDigitalProduct | null {
  const sku = String(raw.sku || '').trim();
  const name = String(raw.name || '').trim();
  if (!sku || !name) return null;
  if (raw.published === false) return null;
  if (raw.supplierVerified === false) return null;

  return {
    sku,
    publicCode: String(raw.publicCode || sku),
    name,
    category: String(raw.category || 'Digital'),
    platform: String(raw.platform || 'Digital'),
    region: String(raw.region || 'Worldwide'),
    priceUsd: Number(raw.priceUsd || 0),
    originalPriceUsd: Number(raw.originalPriceUsd || raw.priceUsd || 0),
    pricePkr: Number(raw.pricePkr || 0),
    discountPercent: Number(raw.discountPercent || 0),
    stockCount: Number(raw.stockCount || 0),
    stockStatus: String(raw.stockStatus || 'In Stock'),
    deliveryType: String(raw.deliveryType || 'Instant Digital Key'),
    productUrl: String(raw.productUrl || ''),
    imageUrl: String(raw.imageUrl || ''),
    description: String(raw.description || ''),
    featured: Boolean(raw.featured),
    supplierVerified: Boolean(raw.supplierVerified ?? true),
    source: sourceLabel,
  };
}

function normalizeBusinessService(
  raw: Record<string, any>,
  sourceLabel: string
): StorefrontBusinessService | null {
  const sku = String(raw.sku || raw.id || '').trim();
  const name = String(raw.name || '').trim();
  if (!sku || !name) return null;
  if (raw.published === false) return null;

  return {
    id: String(raw.id || sku),
    sku,
    category: String(raw.category || 'Business Services'),
    name,
    shortDescription: String(raw.shortDescription || ''),
    recommendedPkr: Number(raw.recommendedPkr || 0),
    optionalUsd: Number(raw.optionalUsd || 0),
    packageLevel: String(raw.packageLevel || 'Enterprise'),
    deliveryTime: String(raw.deliveryTime || 'Custom'),
    deliverables: Array.isArray(raw.deliverables)
      ? raw.deliverables.map((d: unknown) => String(d))
      : [],
    featured: Boolean(raw.featured),
    source: sourceLabel,
  };
}

function normalizeLiveTvChannel(
  raw: Record<string, any>,
  sourceLabel: string
): StorefrontLiveTvChannel | null {
  const id = String(raw.id || '').trim();
  const name = String(raw.name || '').trim();
  if (!id || !name) return null;
  if (raw.published === false) return null;

  return {
    id,
    name,
    category: String(raw.category || 'News'),
    country: String(raw.country || 'Global'),
    language: String(raw.language || 'English'),
    quality: String(raw.quality || '1080p HD'),
    streamType: String(raw.streamType || 'HLS Live'),
    streamUrl: String(raw.streamUrl || ''),
    nowPlaying: String(raw.nowPlaying || name),
    tagline: String(raw.tagline || ''),
    isLive: Boolean(raw.isLive ?? true),
    source: sourceLabel,
  };
}

export async function loadVerifiedStorefrontCatalog(force = false): Promise<StorefrontCacheEntry> {
  if (!force && cachedCatalog && Date.now() - cachedCatalog.fetchedAt < 60_000) {
    return cachedCatalog;
  }

  const env = getStoreEnv();
  const [githubMeta, kvCatalog] = await Promise.all([
    fetchGithubRepoMeta(env.repo, env.branch, env.githubToken),
    fetchCfKvCatalog(env.cfAccountId, env.cfKvId, env.cfToken),
  ]);

  let activeRaw = kvCatalog;
  let sourceLabel = `Cloudflare KV · playbeat-digital-kv (${env.cfKvId.slice(0, 8)}…)`;
  let kvVerified = Boolean(kvCatalog);

  if (!activeRaw && env.githubToken) {
    const ghCatalog = await fetchGithubCatalogJson(env.repo, env.branch, env.githubToken);
    if (ghCatalog) {
      activeRaw = ghCatalog;
      sourceLabel = `github.com/${env.repo} (${env.branch})`;
    }
  }

  const digitalProducts = (activeRaw?.digitalProducts || [])
    .map((item) => normalizeDigitalProduct(item, sourceLabel))
    .filter((item): item is StorefrontDigitalProduct => item !== null);

  const businessServices = (activeRaw?.businessServices || [])
    .map((item) => normalizeBusinessService(item, sourceLabel))
    .filter((item): item is StorefrontBusinessService => item !== null);

  const liveTvChannels = (activeRaw?.liveTvChannels || [])
    .map((item) => normalizeLiveTvChannel(item, sourceLabel))
    .filter((item): item is StorefrontLiveTvChannel => item !== null);

  const entry: StorefrontCacheEntry = {
    fetchedAt: Date.now(),
    repoInfo: githubMeta,
    kvStats: {
      configured: Boolean(env.cfToken && env.cfAccountId),
      verified: kvVerified,
      namespaceId: env.cfKvId,
      lastPublishedSyncAt: activeRaw?.lastPublishedSyncAt ? String(activeRaw.lastPublishedSyncAt) : null,
    },
    digitalProducts,
    businessServices,
    liveTvChannels,
    lastPublishedSyncAt: activeRaw?.lastPublishedSyncAt ? String(activeRaw.lastPublishedSyncAt) : null,
  };

  cachedCatalog = entry;
  return entry;
}

export async function getVerifiedStorefrontOverview(force = false): Promise<StorefrontOverview> {
  const entry = await loadVerifiedStorefrontCatalog(force);
  const categoriesSet = new Set<string>();
  entry.digitalProducts.forEach((p) => categoriesSet.add(p.category));

  return {
    verifiedAt: new Date(entry.fetchedAt).toISOString(),
    github: entry.repoInfo,
    cloudflareKv: entry.kvStats,
    counts: {
      digitalProducts: entry.digitalProducts.length,
      businessServices: entry.businessServices.length,
      liveTvChannels: entry.liveTvChannels.length,
      categories: Array.from(categoriesSet).sort(),
    },
    businessServices: entry.businessServices,
    liveTvChannels: entry.liveTvChannels,
    featuredDigitalProducts: entry.digitalProducts.slice(0, 12),
  };
}

export async function queryVerifiedStorefrontProducts(params: {
  q?: string;
  category?: string;
  maxPriceUsd?: number;
  limit?: number;
  offset?: number;
}): Promise<StorefrontCatalogResponse> {
  const entry = await loadVerifiedStorefrontCatalog(false);
  const query = (params.q || '').trim().toLowerCase();
  const category = (params.category || '').trim().toLowerCase();
  const maxPrice = typeof params.maxPriceUsd === 'number' && Number.isFinite(params.maxPriceUsd) && params.maxPriceUsd > 0
    ? params.maxPriceUsd
    : null;

  const filtered = entry.digitalProducts.filter((item) => {
    if (category && category !== 'all' && item.category.toLowerCase() !== category) {
      return false;
    }
    if (maxPrice !== null && item.priceUsd > maxPrice) {
      return false;
    }
    if (query) {
      const hay = `${item.name} ${item.sku} ${item.publicCode} ${item.platform} ${item.category} ${item.description}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const limit = Math.min(Math.max(Number(params.limit) || 24, 1), 100);
  const offset = Math.max(Number(params.offset) || 0, 0);

  return {
    total: filtered.length,
    limit,
    offset,
    items: filtered.slice(offset, offset + limit),
    verifiedAt: new Date(entry.fetchedAt).toISOString(),
  };
}
