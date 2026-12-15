import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  PackageCheck,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import type { PolarOverview, PolarProduct } from '../types';

interface PolarGatewayPanelProps {
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefreshState: () => Promise<void>;
}

function formatPolarCents(cents: number | null, currency: string): string {
  if (cents === null || Number.isNaN(cents)) return 'Custom';
  const amount = cents / 100;
  return `${currency} $${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const PolarGatewayPanel: React.FC<PolarGatewayPanelProps> = ({
  onNotify,
  onRefreshState,
}) => {
  const [overview, setOverview] = useState<PolarOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [productName, setProductName] = useState('');
  const [productDesc, setProductDesc] = useState('');
  const [productPriceUsd, setProductPriceUsd] = useState('49.00');
  const [billingInterval, setBillingInterval] = useState<'one_time' | 'month' | 'year'>('month');

  const [checkoutResult, setCheckoutResult] = useState<{
    productId: string;
    productName: string;
    id: string;
    url: string;
    status: string;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getPolarOverview();
      setOverview(data);
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to verify Polar gateway entities.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const orgId = overview?.organizations[0]?.id;
    if (!orgId) {
      onNotify('error', 'No verified Polar organization available.');
      return;
    }
    const priceCents = Math.round(Number(productPriceUsd) * 100);
    if (!Number.isFinite(priceCents) || priceCents < 100) {
      onNotify('error', 'Minimum Polar product price is $1.00 USD.');
      return;
    }

    setBusyAction('create-product');
    try {
      const res = await api.createPolarProduct({
        organizationId: orgId,
        name: productName.trim(),
        description: productDesc.trim() || undefined,
        priceUsdCents: priceCents,
        recurringInterval: billingInterval === 'one_time' ? null : billingInterval,
      });
      setOverview(res.overview);
      setProductName('');
      setProductDesc('');
      setShowCreateForm(false);
      await onRefreshState();
      onNotify('success', `Published & verified "${res.product.name}" via api.polar.sh/v1/products.`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Failed to publish product to Polar.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateCheckout = async (product: PolarProduct) => {
    setBusyAction(`checkout-${product.id}`);
    try {
      const session = await api.createPolarCheckout({ productId: product.id });
      setCheckoutResult({
        productId: product.id,
        productName: product.name,
        id: session.id,
        url: session.url,
        status: session.status,
      });
      await onRefreshState();
      onNotify('success', `Verified Polar checkout created for "${product.name}".`);
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to create Polar checkout.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="pb-card rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-300">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-white">
                Polar.sh Verified API Gateway &amp; Catalog
              </h2>
              {overview?.configured && !overview.error ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  True Source Confirmed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  {overview?.configured ? 'Verification Pending' : 'Secret Required'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Strict True-Source Policy · Only confirmed entities from{' '}
              <span className="font-mono-num text-sky-300">api.polar.sh/v1</span> are listed
              {overview?.verifiedAt ? ` · Verified ${new Date(overview.verifiedAt).toLocaleTimeString()}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview?.configured && overview.organizations.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCreateForm ? 'Close Form' : 'Publish Verified Product'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/40 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-Verify</span>
          </button>
        </div>
      </div>

      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
          <span>Querying api.polar.sh/v1 true source...</span>
        </div>
      ) : !overview?.configured ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-1.5">
          <div className="font-bold text-amber-200">
            POLAR_ACCESS_TOKEN not configured — 0 unconfirmed items listed
          </div>
          <p className="text-[11.5px] leading-relaxed text-amber-100/80">
            Add <span className="font-mono-num font-semibold text-white">POLAR_ACCESS_TOKEN</span> (and optional{' '}
            <span className="font-mono-num font-semibold text-white">POLAR_ORGANIZATION_ID</span>) in{' '}
            <span className="font-semibold text-white">Settings &gt; Secrets</span> to preview live verified Polar
            organizations, products, and orders.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {overview.error && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              Polar verification error: {overview.error}
            </div>
          )}

          {/* Create Verified Product Form */}
          {showCreateForm && overview.organizations[0] && (
            <form
              onSubmit={handlePublishProduct}
              className="pb-subtile rounded-xl p-3.5 space-y-3 border border-sky-400/30"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Create &amp; Verify Product on Polar ({overview.organizations[0].name})
                </span>
                <span className="font-mono-num text-[10.5px] text-sky-300">POST /v1/products</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={100}
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g. PlayBeat Enterprise Intelligence Seat"
                    className="w-full rounded-lg border border-sky-400/20 bg-[#071127] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Price (USD)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={productPriceUsd}
                    onChange={(e) => setProductPriceUsd(e.target.value)}
                    className="font-mono-num w-full rounded-lg border border-sky-400/20 bg-[#071127] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Description (Optional)</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={productDesc}
                    onChange={(e) => setProductDesc(e.target.value)}
                    placeholder="Verified Polar catalog billing entitlement"
                    className="w-full rounded-lg border border-sky-400/20 bg-[#071127] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Billing Interval</label>
                  <select
                    value={billingInterval}
                    onChange={(e) => setBillingInterval(e.target.value as 'one_time' | 'month' | 'year')}
                    className="w-full rounded-lg border border-sky-400/20 bg-[#071127] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                  >
                    <option value="month">Monthly Recurring</option>
                    <option value="year">Annual Recurring</option>
                    <option value="one_time">One-Time Purchase</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="rounded-lg border border-sky-400/20 px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create-product'}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-sky-500 to-cyan-400 px-3.5 py-1.5 text-xs font-bold text-[#041024] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === 'create-product' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Publish &amp; Confirm on Polar</span>
                </button>
              </div>
            </form>
          )}

          {/* Active Verified Checkout Banner */}
          {checkoutResult && checkoutResult.url.startsWith('https://') && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs">
              <div>
                <div className="font-bold text-emerald-200">
                  Verified Checkout Ready: {checkoutResult.productName}
                </div>
                <div className="font-mono-num text-[11px] text-emerald-100/80">
                  Checkout ID: {checkoutResult.id} · Status: {checkoutResult.status}
                </div>
              </div>
              <a
                href={checkoutResult.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-bold text-[#041811] hover:brightness-110"
              >
                <span>Open Polar Checkout</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {/* Verified Organizations */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Building2 className="h-3.5 w-3.5 text-sky-400" />
                <span>Verified Organizations ({overview.organizations.length})</span>
              </div>
              <span className="font-mono-num text-[10.5px] text-slate-400">
                Source: api.polar.sh/v1/organizations
              </span>
            </div>

            {overview.organizations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-400/20 p-4 text-xs text-slate-400">
                0 verified organizations returned by Polar.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {overview.organizations.map((org) => (
                  <div
                    key={org.id}
                    className="pb-subtile rounded-xl p-3.5 space-y-2 border border-emerald-400/25"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-white">{org.name}</div>
                        <div className="font-mono-num text-[11px] text-sky-300">slug: {org.slug}</div>
                      </div>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                        {org.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 pt-1 border-t border-sky-400/10">
                      <div className="truncate">
                        <span className="text-slate-500">Email: </span>
                        {org.email || '—'}
                      </div>
                      <div className="text-right font-mono-num">
                        <span className="text-slate-500">Currency: </span>
                        {org.currency}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                      <span className="font-mono-num truncate pr-2">ID: {org.id}</span>
                      <span className="shrink-0 text-emerald-300/90">Verified Claim</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Verified Products */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <PackageCheck className="h-3.5 w-3.5 text-cyan-400" />
                <span>Verified Products ({overview.products.length})</span>
              </div>
              <span className="font-mono-num text-[10.5px] text-slate-400">
                Source: api.polar.sh/v1/products
              </span>
            </div>

            {overview.products.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-400/25 bg-[#071127]/70 p-4 text-xs space-y-1">
                <div className="font-semibold text-white">
                  0 Verified Products Confirmed on Polar
                </div>
                <p className="text-[11px] text-slate-400">
                  Unconfirmed or local placeholder product items are strictly suppressed. Publish a
                  product above or create one in your Polar organization to preview verified SKUs here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {overview.products.map((product) => {
                  const primaryPrice = product.prices[0];
                  return (
                    <div
                      key={product.id}
                      className="pb-subtile rounded-xl p-3.5 flex flex-col justify-between gap-3 border border-sky-400/25"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-white">{product.name}</span>
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 shrink-0">
                            {product.isRecurring ? 'Recurring' : 'One-Time'}
                          </span>
                        </div>
                        {product.description && (
                          <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                            {product.description}
                          </p>
                        )}
                        <div className="font-mono-num mt-2 text-[10.5px] text-slate-400 truncate">
                          ID: {product.id}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-sky-400/10">
                        <span className="font-mono-num text-xs font-bold text-emerald-400">
                          {primaryPrice
                            ? `${formatPolarCents(primaryPrice.priceAmount, primaryPrice.priceCurrency)}${
                                primaryPrice.recurringInterval ? ` / ${primaryPrice.recurringInterval}` : ''
                              }`
                            : 'Verified'}
                        </span>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleCreateCheckout(product)}
                          className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-sky-500 to-cyan-400 px-3 py-1 text-[11px] font-bold text-[#041024] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                        >
                          {busyAction === `checkout-${product.id}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CreditCard className="h-3 w-3" />
                          )}
                          <span>Create Checkout</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Verified Orders */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Receipt className="h-3.5 w-3.5 text-violet-400" />
                <span>Verified Orders ({overview.orders.length})</span>
              </div>
              <span className="font-mono-num text-[10.5px] text-slate-400">
                Source: api.polar.sh/v1/orders
              </span>
            </div>

            {overview.orders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-400/20 px-4 py-3 text-[11px] text-slate-400">
                0 verified Polar orders confirmed yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-sky-400/15 text-slate-400">
                      <th className="py-1.5">Order ID</th>
                      <th className="py-1.5">Customer</th>
                      <th className="py-1.5">Status</th>
                      <th className="py-1.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/10">
                    {overview.orders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="font-mono-num py-2 text-[11px] text-sky-300">{ord.id}</td>
                        <td className="py-2 text-slate-300">{ord.customerEmail || '—'}</td>
                        <td className="py-2 capitalize text-emerald-300">{ord.status}</td>
                        <td className="font-mono-num py-2 text-right font-bold text-white">
                          {formatPolarCents(ord.amount, ord.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
