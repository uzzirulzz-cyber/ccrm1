import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Cloud,
  ExternalLink,
  GitBranch,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Store,
  Tv,
} from 'lucide-react';
import { api } from '../../lib/api';
import type {
  PolarOverview,
  StorefrontBusinessService,
  StorefrontDigitalProduct,
  StorefrontOverview,
} from '../../types';
import { PolarGatewayPanel } from '../PolarGatewayPanel';
import { QatomGatewayPanel } from '../QatomGatewayPanel';

interface StorefrontCommerceViewProps {
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefreshState: () => Promise<void>;
}

export const StorefrontCommerceView: React.FC<StorefrontCommerceViewProps> = ({
  onNotify,
  onRefreshState,
}) => {
  const [overview, setOverview] = useState<StorefrontOverview | null>(null);
  const [polar, setPolar] = useState<PolarOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [activeTab, setActiveTab] = useState<'digital' | 'services' | 'livetv'>('digital');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [products, setProducts] = useState<StorefrontDigitalProduct[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [searching, setSearching] = useState(false);
  const [publishingSku, setPublishingSku] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sf, pl, cat] = await Promise.all([
        api.getStorefrontOverview(),
        api.getPolarOverview().catch(() => null),
        api.queryStorefrontCatalog({ limit: 18, offset: 0 }),
      ]);
      setOverview(sf);
      if (pl) setPolar(pl);
      setProducts(cat.items);
      setTotalMatches(cat.total);
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to load verified storefront catalog.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSearchCatalog = async (nextQ = query, nextCat = category) => {
    setSearching(true);
    try {
      const res = await api.queryStorefrontCatalog({
        q: nextQ.trim(),
        category: nextCat,
        limit: 18,
        offset: 0,
      });
      setProducts(res.items);
      setTotalMatches(res.total);
    } catch (err: any) {
      onNotify('error', err?.message || 'Catalog search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      const sf = await api.syncStorefrontCatalog();
      setOverview(sf);
      await handleSearchCatalog(query, category);
      await onRefreshState();
      onNotify(
        'success',
        `Verified ${sf.counts.digitalProducts.toLocaleString()} digital SKUs and ${sf.counts.businessServices} services from true sources.`
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'Storefront sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handlePublishItemToPolar = async (
    sku: string,
    name: string,
    description: string,
    usdAmount: number
  ) => {
    const orgId = polar?.organizations[0]?.id;
    if (!orgId) {
      onNotify('error', 'Configure POLAR_ACCESS_TOKEN for PLAYBEAT DIGITAL PRIVATE LIMITED first.');
      return;
    }
    const priceCents = Math.round(usdAmount * 100);
    if (priceCents < 100) {
      onNotify('error', 'Polar checkout requires at least $1.00 USD minimum price.');
      return;
    }

    setPublishingSku(sku);
    try {
      const res = await api.createPolarProduct({
        organizationId: orgId,
        name: name.slice(0, 96),
        description: `[${sku}] ${description}`.slice(0, 240),
        priceUsdCents: priceCents,
        recurringInterval: null,
      });
      setPolar(res.overview);
      await onRefreshState();
      onNotify('success', `Published confirmed SKU ${sku} to Polar (${polar.organizations[0].name}).`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to publish item to Polar.');
    } finally {
      setPublishingSku(null);
    }
  };

  const filteredServices: StorefrontBusinessService[] = (overview?.businessServices || []).filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.sku.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.shortDescription.toLowerCase().includes(q)
    );
  });

  const filteredChannels = (overview?.liveTvChannels || []).filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">
            Storefront, Polar &amp; Qatom Agentic Commerce
          </h1>
          <p className="text-xs text-slate-400">
            Verified catalog synced from Cloudflare KV (playbeat-digital-kv) &amp; GitHub store repository, wired to Polar.sh and Qatom MCP
          </p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleForceSync()}
          className="flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing True Sources...' : 'Sync Storefront Catalog'}</span>
        </button>
      </div>

      {/* Verified Source Status Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="pb-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <Cloud className="h-4 w-4 text-sky-400" />
              Cloudflare KV Storefront
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                overview?.cloudflareKv.verified
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {overview?.cloudflareKv.verified ? 'Verified KV Live' : 'Pending CF Secret'}
            </span>
          </div>
          <div className="font-mono-num text-[11px] text-slate-300">
            Namespace: {overview?.cloudflareKv.namespaceId || 'bcc870e4a4b24a08b7b110a1c86a7b3e'}
          </div>
          <div className="text-[11px] text-slate-400">
            {overview
              ? `${overview.counts.digitalProducts.toLocaleString()} SKUs · ${overview.counts.businessServices} Services · ${overview.counts.liveTvChannels} TV Channels`
              : 'Loading catalog counts...'}
          </div>
        </div>

        <div className="pb-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <GitBranch className="h-4 w-4 text-violet-400" />
              GitHub Source Repo
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                overview?.github.verified
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-slate-700/70 text-slate-300'
              }`}
            >
              {overview?.github.verified ? `SHA ${overview.github.latestCommitSha || 'Verified'}` : 'GITHUB_TOKEN Needed'}
            </span>
          </div>
          <div className="font-mono-num text-[11px] text-sky-300 truncate">
            {overview?.github.repo || 'uzzirulzz-cyber/storefulhistorylnew'}
          </div>
          <div className="text-[11px] text-slate-400 truncate">
            {overview?.github.verified
              ? `${overview.github.branch} · ${overview.github.latestCommitMessage || 'Synced'}`
              : 'Add GITHUB_TOKEN in Settings > Secrets for live repo commit verification'}
          </div>
        </div>

        <div className="pb-card rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Polar Merchant Org
            </span>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                polar?.configured && !polar.error
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {polar?.configured && !polar.error ? 'Confirmed' : 'Secret Needed'}
            </span>
          </div>
          <div className="text-xs font-bold text-white truncate">
            {polar?.organizations[0]?.name || 'PLAYBEAT DIGITAL PRIVATE LIMITED'}
          </div>
          <div className="font-mono-num text-[11px] text-slate-400 truncate">
            {polar?.organizations[0]
              ? `${polar.organizations[0].slug} · ${polar.products.length} published products`
              : 'Configure POLAR_ACCESS_TOKEN in Settings > Secrets'}
          </div>
        </div>
      </div>

      {/* Confirmed Storefront Catalog Explorer */}
      <div className="pb-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('digital')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeTab === 'digital'
                  ? 'bg-sky-500 text-[#041024]'
                  : 'border border-sky-400/20 bg-[#08132c] text-slate-300 hover:text-white'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              <span>Digital Products ({overview?.counts.digitalProducts.toLocaleString() || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('services')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeTab === 'services'
                  ? 'bg-sky-500 text-[#041024]'
                  : 'border border-sky-400/20 bg-[#08132c] text-slate-300 hover:text-white'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Business Services ({overview?.counts.businessServices || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('livetv')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeTab === 'livetv'
                  ? 'bg-sky-500 text-[#041024]'
                  : 'border border-sky-400/20 bg-[#08132c] text-slate-300 hover:text-white'
              }`}
            >
              <Tv className="h-3.5 w-3.5" />
              <span>LIVE TV Channels ({overview?.counts.liveTvChannels || 0})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'digital' && overview && overview.counts.categories.length > 0 && (
              <select
                value={category}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategory(val);
                  void handleSearchCatalog(query, val);
                }}
                className="rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="all">All Categories</option>
                {overview.counts.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (activeTab === 'digital') {
                  void handleSearchCatalog(query, category);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search SKU, title, platform..."
                  className="w-52 rounded-xl border border-sky-400/20 bg-[#08132c] py-1.5 pl-8 pr-3 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </div>
              {activeTab === 'digital' && (
                <button
                  type="submit"
                  disabled={searching}
                  className="rounded-xl bg-sky-500/20 border border-sky-400/30 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                >
                  {searching ? '...' : 'Filter'}
                </button>
              )}
            </form>
          </div>
        </div>

        {loading && !overview ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            <span>Loading verified storefront catalog...</span>
          </div>
        ) : activeTab === 'digital' ? (
          products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sky-400/20 p-6 text-center text-xs text-slate-400">
              <Store className="mx-auto mb-2 h-7 w-7 text-slate-500" />
              No confirmed digital SKUs returned. Ensure CLOUDFLARE_API_TOKEN or GITHUB_TOKEN is configured in Settings &gt; Secrets.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] text-slate-400">
                Showing {products.length} of {totalMatches.toLocaleString()} confirmed supplier-verified items
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {products.map((item) => {
                  const canPolar = item.priceUsd >= 1;
                  return (
                    <div
                      key={item.sku}
                      className="pb-subtile rounded-xl p-3.5 flex flex-col justify-between gap-2.5 border border-sky-400/15"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono-num text-[10px] font-bold text-sky-300">
                            {item.publicCode} · {item.platform}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Verified
                          </span>
                        </div>
                        <div className="text-xs font-bold text-white line-clamp-1">{item.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.category} · {item.region} · {item.stockStatus} ({item.stockCount})
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-sky-400/10">
                        <div>
                          <span className="font-mono-num text-sm font-extrabold text-emerald-400">
                            ${item.priceUsd.toFixed(2)}
                          </span>
                          <span className="font-mono-num ml-1.5 text-[10.5px] text-slate-400">
                            PKR {item.pricePkr.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {item.productUrl && (
                            <a
                              href={item.productUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-sky-400/20 p-1.5 text-slate-300 hover:text-white"
                              title="Supplier Reference"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={!canPolar || publishingSku !== null}
                            onClick={() =>
                              void handlePublishItemToPolar(
                                item.publicCode,
                                item.name,
                                `${item.platform} ${item.category} (${item.region})`,
                                item.priceUsd
                              )
                            }
                            title={
                              canPolar
                                ? 'Publish verified SKU to Polar (PLAYBEAT DIGITAL PRIVATE LIMITED)'
                                : 'Polar minimum price is $1.00 USD'
                            }
                            className="flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer"
                          >
                            {publishingSku === item.publicCode ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Send className="h-3 w-3" />
                            )}
                            <span>{canPolar ? 'Push to Polar' : '<$1.00'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : activeTab === 'services' ? (
          filteredServices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sky-400/20 p-6 text-center text-xs text-slate-400">
              No confirmed business services match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredServices.map((svc) => (
                <div
                  key={svc.sku}
                  className="pb-subtile rounded-xl p-3.5 flex flex-col justify-between gap-2.5 border border-sky-400/20"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[10px] font-bold text-violet-300">
                        {svc.sku} · {svc.category}
                      </span>
                      <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        {svc.packageLevel}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white">{svc.name}</div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{svc.shortDescription}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-sky-400/10">
                    <div>
                      <span className="font-mono-num text-sm font-extrabold text-emerald-400">
                        ${svc.optionalUsd.toLocaleString()} USD
                      </span>
                      <span className="font-mono-num ml-1.5 text-[10.5px] text-slate-400">
                        {svc.deliveryTime}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={publishingSku !== null || svc.optionalUsd < 1}
                      onClick={() =>
                        void handlePublishItemToPolar(
                          svc.sku,
                          svc.name,
                          svc.shortDescription,
                          svc.optionalUsd
                        )
                      }
                      className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-sky-500 to-cyan-400 px-2.5 py-1 text-[10.5px] font-bold text-[#041024] hover:brightness-110 disabled:opacity-45 cursor-pointer"
                    >
                      {publishingSku === svc.sku ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      <span>Publish Polar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredChannels.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sky-400/20 p-6 text-center text-xs text-slate-400">
            No confirmed LIVE TV channels match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {filteredChannels.map((ch) => (
              <div
                key={ch.id}
                className="pb-subtile rounded-xl p-3.5 space-y-1.5 border border-sky-400/15"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">{ch.name}</span>
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                    {ch.quality}
                  </span>
                </div>
                <div className="text-[11px] text-sky-300">
                  {ch.category} · {ch.country}
                </div>
                <div className="text-[11px] text-slate-400 line-clamp-1">{ch.nowPlaying}</div>
                <div className="font-mono-num text-[10px] text-slate-500 truncate">{ch.streamUrl}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Qatom Agentic Commerce & MCP Console */}
      <QatomGatewayPanel onNotify={onNotify} onRefreshState={onRefreshState} />

      {/* Polar.sh Verified Billing Gateway */}
      <PolarGatewayPanel onNotify={onNotify} onRefreshState={onRefreshState} />
    </div>
  );
};
