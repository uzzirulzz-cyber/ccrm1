import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Award,
  CheckCircle2,
  Cloud,
  Coins,
  Copy,
  Crown,
  Edit3,
  Landmark,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import {
  computePortfolioTotalUsd,
  formatCurrencyPrice,
  formatMoney,
  MEMBERSHIP_TIERS,
  resolveActiveTier,
} from '../../data/markets';
import { PolarGatewayPanel } from '../PolarGatewayPanel';
import type {
  CloudflareEcosystemData,
  EcosystemState,
  Lead,
  LeadStage,
  MarketAsset,
  TradeAssetSymbol,
} from '../../types';

interface WalletPaymentsViewProps {
  state: EcosystemState;
  cfEcosystem: CloudflareEcosystemData | null;
  cfSyncing: boolean;
  onSyncCloudflare: () => void;
  markets: Record<TradeAssetSymbol, MarketAsset>;
  onOpenWalletModal: (kind: 'deposit' | 'withdraw' | 'transfer') => void;
  onOpenConvertPoints: () => void;
  onGoTrade: (sym: TradeAssetSymbol) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefreshState: () => Promise<void>;
}

export const WalletPaymentsView: React.FC<WalletPaymentsViewProps> = ({
  state,
  cfEcosystem,
  cfSyncing,
  onSyncCloudflare,
  markets,
  onOpenWalletModal,
  onOpenConvertPoints,
  onGoTrade,
  onNotify,
  onRefreshState,
}) => {
  const [txFilter, setTxFilter] = useState<'all' | 'deposit' | 'withdraw' | 'transfer' | 'trade' | 'points-convert'>('all');

  const totalPortfolio = computePortfolioTotalUsd(state.wallet.usd, state.wallet.assets, markets);
  const cryptoValue = Math.max(0, totalPortfolio - state.wallet.usd);

  const filteredTxs = useMemo(() => {
    if (txFilter === 'all') return state.txs;
    return state.txs.filter((t) => t.type === txFilter);
  }, [state.txs, txFilter]);

  const assetRows: Array<{ sym: TradeAssetSymbol | 'USDT'; name: string; price: number }> = [
    { sym: 'BTC', name: 'Bitcoin', price: markets.BTC.price },
    { sym: 'ETH', name: 'Ethereum', price: markets.ETH.price },
    { sym: 'USDT', name: 'Tether USD', price: 1.0 },
    { sym: 'SOL', name: 'Solana', price: markets.SOL.price },
    { sym: 'BNB', name: 'BNB Chain', price: markets.BNB.price },
    { sym: 'XRP', name: 'Ripple', price: markets.XRP.price },
  ];

  const rails = cfEcosystem?.wallets.rails || [];
  const onChainPayments = cfEcosystem?.wallets.payments || [];
  const cfOrders = cfEcosystem?.wallets.orders || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">Wallet &amp; Treasury Payments</h1>
          <p className="text-xs text-slate-400">
            Verified Cloudflare settlement rails, TRON TRC-20 treasury custody, and Polar.sh billing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncCloudflare}
            disabled={cfSyncing}
            className="flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${cfSyncing ? 'animate-spin' : ''}`} />
            <span>{cfSyncing ? 'Syncing...' : 'Sync Cloudflare Wallets'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('deposit')}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-3.5 py-2 text-xs font-bold text-[#041024] hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            <span>Deposit</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('withdraw')}
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-[#0f1d3e] px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500/15 cursor-pointer whitespace-nowrap"
          >
            <ArrowUpFromLine className="h-3.5 w-3.5" />
            <span>Withdraw</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenWalletModal('transfer')}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Transfer</span>
          </button>
          <button
            type="button"
            onClick={onOpenConvertPoints}
            className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
          >
            <Coins className="h-3.5 w-3.5" />
            <span>Convert Points</span>
          </button>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="pb-card rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Wallet className="h-4 w-4 text-sky-400" />
            <span>Total Verified Portfolio</span>
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-white">
            ${formatMoney(totalPortfolio)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Combined settled USD orders &amp; on-chain USDT
          </div>
        </div>
        <div className="pb-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">Settled USD Balance</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-emerald-400">
            ${formatMoney(state.wallet.usd)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Cloudflare KV paid orders: ${formatMoney(cfEcosystem?.wallets.settledUsdOrders || 0)}
          </div>
        </div>
        <div className="pb-card rounded-2xl p-4">
          <div className="text-xs text-slate-400">On-Chain &amp; Spot Crypto Custody</div>
          <div className="font-mono-num mt-1.5 text-2xl font-extrabold text-sky-300">
            ${formatMoney(cryptoValue)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            TRON TRC-20 confirmed: {(cfEcosystem?.wallets.verifiedUsdtBalance || 0).toFixed(2)} USDT
          </div>
        </div>
      </div>

      {/* Cloudflare Verified Wallets, Rails & Storefront Orders */}
      <div className="pb-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-cyan-400" />
            <h2 className="font-heading text-sm font-bold text-white">
              Cloudflare Verified Wallets &amp; Settlement Rails
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {cfEcosystem?.configured ? 'True Source Verified' : 'Awaiting Cloudflare Secrets'}
          </span>
        </div>

        {rails.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sky-400/20 p-4 text-xs text-slate-400">
            No Cloudflare wallet rails loaded. Configure CLOUDFLARE_API_TOKEN &amp; CLOUDFLARE_ACCOUNT_ID in Settings &gt; Secrets to load TRON TRC-20, Bank, and E-Wallet settlement rails.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            {rails.map((rail) => (
              <div key={rail.id} className="pb-subtile rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-white">
                    <Landmark className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    {rail.label}
                  </span>
                  <span className="font-mono-num rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                    {rail.currency}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num truncate text-[11px] font-semibold text-emerald-300">
                    {rail.addressOrAccount}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(rail.addressOrAccount);
                      onNotify('success', `Copied ${rail.label} address/account.`);
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
                    title="Copy rail address"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                  <span>{rail.networkOrRouting}</span>
                  {rail.confirmedBalance > 0 && (
                    <span className="font-mono-num font-bold text-emerald-400">
                      {rail.confirmedBalance.toFixed(2)} {rail.currency}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {(onChainPayments.length > 0 || cfOrders.length > 0) && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 pt-2 border-t border-sky-400/10 text-xs">
            <div>
              <h3 className="font-semibold text-slate-200 mb-2">
                D1 On-Chain Payment Verifications ({onChainPayments.length})
              </h3>
              <div className="space-y-2">
                {onChainPayments.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-sky-400/10 bg-[#08132c] px-3 py-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num font-bold text-white">
                        {p.id} · {p.network}
                      </span>
                      <span className="font-mono-num text-emerald-300">
                        {p.amountOnchain} / ${p.amountExpected.toLocaleString()} ({p.status})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      TX: {p.txid} · {p.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-slate-200 mb-2">
                Verified KV Storefront Orders ({cfOrders.length})
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {cfOrders.map((o) => (
                  <div
                    key={o.orderId}
                    className="flex items-center justify-between rounded-xl border border-sky-400/10 bg-[#08132c] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-num font-bold text-white truncate">
                        {o.orderId} · {o.customerEmail}
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {o.channel} · {o.createdAt.slice(0, 10)}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <div className="font-mono-num font-bold text-emerald-300">
                        ${formatMoney(o.totalUsd)}
                      </div>
                      <div className="text-[10px] text-sky-300">{o.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Holdings & Ledger */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="pb-card rounded-2xl p-4 xl:col-span-5">
          <h2 className="font-heading text-sm font-bold text-white mb-3">Asset Custody Breakdown</h2>
          <div className="divide-y divide-sky-400/10 text-xs">
            {assetRows.map((row) => {
              const qty = state.wallet.assets[row.sym] || 0;
              return (
                <div key={row.sym} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-bold text-white">{row.sym}</div>
                    <div className="text-[11px] text-slate-400">{row.name}</div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="font-semibold text-white">{qty.toFixed(4)}</div>
                    <div className="text-[11px] text-slate-400">
                      ${formatMoney(qty * row.price)} ({formatCurrencyPrice(row.price)})
                    </div>
                  </div>
                  {row.sym !== 'USDT' ? (
                    <button
                      type="button"
                      onClick={() => onGoTrade(row.sym as TradeAssetSymbol)}
                      className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                    >
                      Trade
                    </button>
                  ) : (
                    <span className="text-[11px] text-emerald-400 px-2">TRC-20</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="pb-card rounded-2xl p-4 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-heading text-sm font-bold text-white">Settlement Transaction Ledger</h2>
            <div className="flex flex-wrap gap-1">
              {(['all', 'deposit', 'withdraw', 'transfer', 'trade', 'points-convert'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTxFilter(f)}
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold capitalize cursor-pointer ${
                    txFilter === f
                      ? 'bg-sky-500 text-white'
                      : 'border border-sky-400/15 bg-[#08132c] text-slate-300 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sky-400/15 text-slate-400">
                  <th className="py-2">ID</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Description</th>
                  <th className="py-2">Time</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/10">
                {filteredTxs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/5">
                    <td className="font-mono-num py-2.5 text-sky-300 font-semibold">{tx.id}</td>
                    <td className="py-2.5 capitalize text-slate-200">{tx.type}</td>
                    <td className="py-2.5 text-slate-300">{tx.note}</td>
                    <td className="font-mono-num py-2.5 text-[11px] text-slate-400">{tx.time}</td>
                    <td
                      className={`font-mono-num py-2.5 text-right font-bold ${
                        tx.type === 'deposit' || tx.type === 'points-convert'
                          ? 'text-emerald-400'
                          : 'text-white'
                      }`}
                    >
                      {tx.type === 'deposit' || tx.type === 'points-convert' ? '+' : ''}$
                      {formatMoney(tx.amount)}
                    </td>
                  </tr>
                ))}
                {filteredTxs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No transactions recorded for this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Polar.sh Verified Billing Gateway */}
      <PolarGatewayPanel onNotify={onNotify} onRefreshState={onRefreshState} />
    </div>
  );
};

interface PointsRewardsViewProps {
  state: EcosystemState;
  onEarnPoints: (pts: number, reason: string) => Promise<void>;
  onOpenConvertPoints: () => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefreshState: () => Promise<void>;
}

export const PointsRewardsView: React.FC<PointsRewardsViewProps> = ({
  state,
  onEarnPoints,
  onOpenConvertPoints,
  onNotify,
  onRefreshState,
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const progressPct = Math.min(100, Math.round((state.points.balance / 25000) * 100));
  const activeTier = resolveActiveTier(state.points.balance);

  const runEarn = async (key: string, pts: number, reason: string) => {
    setBusyKey(key);
    try {
      await onEarnPoints(pts, reason);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">Points &amp; Loyalty Rewards</h1>
          <p className="text-xs text-slate-400">
            Membership rewards ledger &amp; verified Polar.sh billing integration
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenConvertPoints}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2 text-xs font-extrabold text-[#1c1303] hover:brightness-110 cursor-pointer whitespace-nowrap"
        >
          <Coins className="h-4 w-4" />
          <span>Convert Points to USD</span>
        </button>
      </div>

      {/* Tier Banner + Tiers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="pb-card-gold rounded-2xl p-5 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wider">
                <Crown className="h-4 w-4" />
                Active Tier: {activeTier.name}
              </span>
              <span className="font-mono-num rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                {state.points.balance >= 10000 ? '1.5x+' : state.points.balance >= 5000 ? '1.2x' : '1.0x'}
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono-num text-3xl font-extrabold text-white">
                {state.points.balance.toLocaleString()}
              </span>
              <span className="text-sm font-semibold text-amber-200">pts available</span>
            </div>
            <div className="font-mono-num mt-1 text-xs text-amber-100/80">
              Pending: {state.points.pending.toLocaleString()} pts · Redeemed: {state.points.redeemed.toLocaleString()} pts
            </div>
          </div>

          <div className="mt-5">
            <div className="flex justify-between text-[11px] text-amber-100/90 mb-1.5">
              <span>Progress to Platinum Executive (25,000 pts)</span>
              <span className="font-mono-num font-bold">{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="pb-card rounded-2xl p-4 lg:col-span-7">
          <h2 className="font-heading text-sm font-bold text-white mb-3">Membership Tiers &amp; Actions</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 mb-3">
            {MEMBERSHIP_TIERS.map((tier) => {
              const isCurrent = tier.name === activeTier.name;
              return (
                <div
                  key={tier.name}
                  className={`rounded-xl p-3 text-xs border ${
                    isCurrent
                      ? 'border-amber-400/50 bg-amber-500/10'
                      : 'border-sky-400/15 bg-[#08132c]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{tier.name}</span>
                    <span className="font-mono-num text-[11px] text-amber-300">
                      {tier.minPts.toLocaleString()}+ pts
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{tier.perk}</p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-sky-400/10">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => runEarn('e1', 150, 'Completed Enterprise NPS Survey')}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <Star className="h-3.5 w-3.5 text-amber-300" />
              <span>+150 pts Survey</span>
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => runEarn('e2', 500, 'Partner Referral Verified')}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
              <span>+500 pts Partner Referral</span>
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => runEarn('e3', 25, 'Daily Executive Check-In')}
              className="flex items-center gap-1.5 rounded-xl border border-violet-400/25 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-violet-300" />
              <span>+25 pts Daily Streak</span>
            </button>
          </div>
        </div>
      </div>

      {/* Verified Polar Catalog + Points Ledger */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <PolarGatewayPanel onNotify={onNotify} onRefreshState={onRefreshState} />
        </div>

        <div className="pb-card rounded-2xl p-4 xl:col-span-5">
          <div className="flex items-center gap-2 mb-3">
            <Award className="h-4 w-4 text-sky-400" />
            <h2 className="font-heading text-sm font-bold text-white">Points Activity Ledger</h2>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {state.points.ledger.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-400/15 p-6 text-center text-xs text-slate-400">
                No points ledger transactions recorded yet.
              </div>
            ) : (
              state.points.ledger.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-sky-400/10 bg-[#08132c] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-semibold text-white">{item.reason}</div>
                    <div className="font-mono-num text-[10.5px] text-slate-400">
                      {item.id} · {item.time}
                    </div>
                  </div>
                  <span
                    className={`font-mono-num shrink-0 font-bold ${
                      item.type === 'credit' ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {item.type === 'credit' ? `+${item.pts}` : item.pts} pts
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface CrmCustomersViewProps {
  state: EcosystemState;
  onAddLead: () => void;
  onEditLead: (lead: Lead) => void;
  onStageChange: (id: number, stage: LeadStage) => Promise<void>;
}

const PIPELINE_STAGES: LeadStage[] = ['New', 'Contacted', 'Qualified', 'Proposal', 'Won'];

export const CrmCustomersView: React.FC<CrmCustomersViewProps> = ({
  state,
  onAddLead,
  onEditLead,
  onStageChange,
}) => {
  const openPipelineValue = state.leads
    .filter((l) => l.stage !== 'Lost' && l.stage !== 'Won')
    .reduce((acc, l) => acc + l.dealValue, 0);
  const wonValue = state.leads
    .filter((l) => l.stage === 'Won')
    .reduce((acc, l) => acc + l.dealValue, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">CRM &amp; Customer Pipeline</h1>
          <p className="text-xs text-slate-400">
            Interactive Cloudflare D1 revenue pipeline, deal tracking, and stage transitions
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="pb-subtile rounded-xl px-3 py-2 text-xs font-mono-num">
            Open Pipeline: <span className="font-bold text-sky-300">${openPipelineValue.toLocaleString()}</span>
          </div>
          <div className="pb-subtile rounded-xl px-3 py-2 text-xs font-mono-num">
            Closed Won: <span className="font-bold text-emerald-400">${wonValue.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={onAddLead}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-3.5 py-2 text-xs font-bold text-[#041024] hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Deal</span>
          </button>
        </div>
      </div>

      {/* Kanban Pipeline Columns */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {PIPELINE_STAGES.map((stage) => {
          const cards = state.leads.filter((l) => l.stage === stage);
          const colTotal = cards.reduce((s, c) => s + c.dealValue, 0);
          return (
            <div key={stage} className="pb-card rounded-2xl p-3 flex flex-col gap-2.5 min-h-[380px]">
              <div className="flex items-center justify-between border-b border-sky-400/15 pb-2">
                <div>
                  <div className="font-heading text-xs font-bold text-white">{stage}</div>
                  <div className="font-mono-num text-[10.5px] text-sky-300">
                    ${colTotal.toLocaleString()}
                  </div>
                </div>
                <span className="font-mono-num rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                  {cards.length}
                </span>
              </div>

              <div className="space-y-2 flex-1">
                {cards.map((lead) => (
                  <div
                    key={lead.id}
                    className="pb-subtile rounded-xl p-3 space-y-2 hover:border-sky-400/40 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{lead.name}</div>
                        <div className="truncate text-[11px] text-slate-400">{lead.company}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditLead(lead)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                        aria-label="Edit deal"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono-num font-bold text-emerald-400">
                        ${lead.dealValue.toLocaleString()}
                      </span>
                      <span className="font-mono-num text-sky-300">Score {lead.score}</span>
                    </div>
                    <select
                      value={lead.stage}
                      onChange={(e) => onStageChange(lead.id, e.target.value as LeadStage)}
                      className="w-full rounded-lg border border-sky-400/20 bg-[#071127] px-2 py-1 text-[10.5px] text-slate-200 focus:outline-none"
                    >
                      {(['New', 'Contacted', 'Qualified', 'Proposal', 'Won', 'Lost'] as LeadStage[]).map(
                        (s) => (
                          <option key={s} value={s}>
                            Move to: {s}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                ))}
                {cards.length === 0 && (
                  <div className="rounded-xl border border-dashed border-sky-400/15 p-4 text-center text-[11px] text-slate-500">
                    No deals in {stage}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
