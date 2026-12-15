import React from 'react';
import {
  TrendingUp,
  Users,
  Star,
  Crown,
  Rocket,
  Target,
  Monitor,
  ShieldCheck,
  CheckCircle2,
  Database,
  ArrowRight,
  Search,
  MessageCircle,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowLeftRight,
  Cpu,
  Globe,
  Bot,
  Handshake,
  Sparkles,
  Loader2,
  Cloud,
} from 'lucide-react';
import { AV_CONTACTS } from '../data/avatars';
import {
  computePortfolioTotalUsd,
  formatCurrencyPrice,
  formatMoney,
  resolveActiveTier,
} from '../data/markets';
import type {
  AiInsightReport,
  CloudflareEcosystemData,
  EcosystemState,
  MarketAsset,
  NavPage,
  TradeAssetSymbol,
} from '../types';
import { InteractiveAreaChart, MiniSparkline, WorldActivityMap } from './Charts';

interface DashboardViewProps {
  state: EcosystemState;
  cfEcosystem: CloudflareEcosystemData | null;
  markets: Record<TradeAssetSymbol, MarketAsset>;
  selectedSymbol: TradeAssetSymbol;
  onSelectSymbol: (sym: TradeAssetSymbol) => void;
  onNavigate: (page: NavPage) => void;
  onOpenTrade: (side: 'buy' | 'sell', symbol: TradeAssetSymbol) => void;
  onOpenWalletModal: (kind: 'deposit' | 'withdraw' | 'transfer') => void;
  onOpenCampaignModal: () => void;
  onOpenEcosystemModal: () => void;
  onSelectChat: (chatId: number) => void;
  aiReport: AiInsightReport | null;
  aiLoading: boolean;
  onRunAiBrief: () => void;
}

const SYMBOLS: TradeAssetSymbol[] = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  cfEcosystem,
  markets,
  selectedSymbol,
  onSelectSymbol,
  onNavigate,
  onOpenTrade,
  onOpenWalletModal,
  onOpenCampaignModal,
  onOpenEcosystemModal,
  onSelectChat,
  aiReport,
  aiLoading,
  onRunAiBrief,
}) => {
  const totalBalance = computePortfolioTotalUsd(state.wallet.usd, state.wallet.assets, markets);
  const activeTier = resolveActiveTier(state.points.balance);

  const totalLeads = state.leads.length;
  const verifiedLeads = state.leads.filter((l) => l.enriched || l.whatsappVerified).length;
  const qualifiedLeads = state.leads.filter(
    (l) => l.stage === 'Qualified' || l.stage === 'Proposal' || l.stage === 'Won'
  ).length;

  const runningCampaignsCount = state.campaigns.filter((c) => c.status === 'Running').length;
  const activeCampaignsTotal = state.campaigns.length;
  const cfOutreachCount = cfEcosystem?.crm.outreach.length || 0;
  const cfQuotesCount = cfEcosystem?.crm.quotes.length || 0;

  const market = markets[selectedSymbol];
  const onlineDevices = state.devices.filter((d) => d.status === 'online').length;
  const isUp = market.change24h >= 0;

  const revenueSpark = state.revenueSeries.daily.map((d) => d.revenue);
  const leadSpark = state.leads.slice(0, 14).map((l) => l.score).reverse();

  const avgLeadScore =
    state.leads.length > 0
      ? Math.round(state.leads.reduce((s, l) => s + l.score, 0) / state.leads.length)
      : 0;
  const pipelineUsd = state.leads.reduce((s, l) => s + l.dealValue, 0);

  const leadQualityPct = aiReport ? Math.round(aiReport.leadQualityPct) : avgLeadScore;
  const campaignRoiPct = aiReport
    ? Math.round(aiReport.campaignRoiPct)
    : state.campaigns.length > 0
    ? Math.round(state.campaigns.reduce((s, c) => s + c.roiPct, 0) / state.campaigns.length)
    : 0;
  const growthTrendPct = aiReport ? Math.round(aiReport.projectedGrowthPct) : 0;

  const cfConnected = Boolean(cfEcosystem?.configured);
  const tronRail = cfEcosystem?.wallets.rails.find((r) => r.type === 'tron_trc20');

  return (
    <div className="space-y-4">
      {/* Row 0: 5 Financial & Operational KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* Total Balance */}
        <div
          onClick={() => onNavigate('wallet')}
          className="pb-card pb-card-hover cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 ring-1 ring-sky-400/30">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-300">Total Treasury</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono-num text-[22px] font-bold tracking-tight text-white">
                  ${formatMoney(totalBalance)}
                </span>
              </div>
              <div className="font-mono-num mt-1.5 truncate text-[11px] text-slate-400">
                USD ${formatMoney(state.wallet.usd)} · {(state.wallet.assets.USDT || 0).toFixed(2)} USDT
              </div>
            </div>
          </div>
        </div>

        {/* Total Leads */}
        <div
          onClick={() => onNavigate('leadpulse')}
          className="pb-card pb-card-hover cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400 ring-1 ring-cyan-400/30">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-300">Verified CRM Leads</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono-num text-[22px] font-bold tracking-tight text-white">
                  {totalLeads.toLocaleString()}
                </span>
                <span className="text-[10.5px] font-semibold text-sky-300">
                  {cfConnected ? 'Cloudflare D1' : 'Local'}
                </span>
              </div>
              <div className="font-mono-num mt-1.5 text-[11px] text-slate-300">
                Enriched: <span className="text-white font-semibold">{verifiedLeads.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Points Balance (Gold Card) */}
        <div className="pb-card-gold pb-card-hover rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40 shadow-[0_0_16px_rgba(251,191,36,0.25)]">
              <Star className="h-5 w-5 fill-amber-400 text-amber-300" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-amber-100/90">Points Balance</div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono-num text-[22px] font-bold tracking-tight text-white">
                  {state.points.balance.toLocaleString()}
                </span>
                <span className="text-xs font-semibold text-amber-200">pts</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-medium text-amber-300 whitespace-nowrap truncate">
                  <Crown className="h-3 w-3 shrink-0" />
                  {activeTier.name}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('points')}
                  className="rounded-lg bg-gradient-to-r from-amber-400 to-yellow-300 px-2 py-0.5 text-[10.5px] font-bold text-[#1c1303] hover:brightness-110 transition whitespace-nowrap cursor-pointer"
                >
                  Billing &amp; Perks →
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Campaigns & Outreach */}
        <div
          onClick={() => onNavigate('automation')}
          className="pb-card pb-card-hover cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
              <Rocket className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-300">Campaigns &amp; Outreach</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono-num text-[22px] font-bold tracking-tight text-white">
                  {activeCampaignsTotal}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-sky-300">
                  {cfOutreachCount} CF outreach
                </span>
              </div>
              <div className="font-mono-num mt-1.5 text-[11px] text-slate-300">
                Running: <span className="text-white font-semibold">{runningCampaignsCount}</span> · Quotes:{' '}
                <span className="text-white font-semibold">{cfQuotesCount}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Verified Settled Value */}
        <div
          onClick={() => onNavigate('analytics')}
          className="pb-card-violet pb-card-hover cursor-pointer rounded-2xl p-4 sm:col-span-2 lg:col-span-1"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-400/30">
              <Target className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-violet-100/90">Verified Settlements</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono-num text-[22px] font-bold tracking-tight text-white">
                  ${formatMoney(state.settings.baseRevenue30d)}
                </span>
              </div>
              <div className="mt-1">
                {revenueSpark.length > 0 ? (
                  <MiniSparkline data={revenueSpark} color="#38bdf8" height={24} />
                ) : (
                  <div className="font-mono-num text-[11px] text-violet-200/80">
                    Pipeline: ${pipelineUsd.toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Row 1: Exchange | Business Operations | LeadPulse21 */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Digital Asset Exchange */}
        <section className="pb-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-heading text-[15px] font-bold text-white truncate">
                  Digital Asset Exchange
                </h2>
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30 whitespace-nowrap">
                  Coinbase Spot
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('trade')}
                className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition whitespace-nowrap cursor-pointer"
              >
                View Markets →
              </button>
            </div>

            {/* Asset Selector Tabs */}
            <div className="mt-3 flex items-center gap-1.5 border-b border-sky-400/10 pb-2.5 overflow-x-auto">
              {SYMBOLS.map((sym) => {
                const active = selectedSymbol === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => onSelectSymbol(sym)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.45)]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>

            {/* Quote & Telemetry */}
            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl font-black text-white shadow-lg"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, ${market.color}, rgba(15,23,42,0.9))`,
                    boxShadow: `0 0 18px ${market.color}44`,
                  }}
                >
                  {market.iconChar}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-400">
                    {market.symbol} / USD
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-num text-[22px] font-extrabold text-white">
                      {formatCurrencyPrice(market.price)}
                    </span>
                    {market.price > 0 && market.history.length > 1 && (
                      <span
                        className={`font-mono-num text-xs font-bold ${
                          isUp ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isUp ? '↑' : '↓'} {isUp ? '+' : ''}
                        {market.change24h.toFixed(2)}%
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-right text-[11px] shrink-0 space-y-0.5">
                <div className="text-slate-400">
                  Session High{' '}
                  <span className="font-mono-num ml-1 font-semibold text-white">
                    {formatCurrencyPrice(market.high24h)}
                  </span>
                </div>
                <div className="text-slate-400">
                  Session Low{' '}
                  <span className="font-mono-num ml-1 font-semibold text-white">
                    {formatCurrencyPrice(market.low24h)}
                  </span>
                </div>
                <div className="text-slate-400">
                  Feed{' '}
                  <span className="font-mono-num ml-1 font-semibold text-sky-300">
                    {market.volumeLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-2">
              {market.history.length > 0 ? (
                <InteractiveAreaChart
                  data={market.history}
                  color={isUp ? '#22c55e' : '#f43f5e'}
                  gradientId="dashExchangeArea"
                  height={118}
                  formatValue={(v) => formatCurrencyPrice(v)}
                />
              ) : (
                <div className="flex h-[118px] items-center justify-center rounded-xl border border-dashed border-sky-400/15 text-xs text-slate-400">
                  Fetching live Coinbase spot feed...
                </div>
              )}
            </div>
          </div>

          {/* Order Quick Actions */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onOpenTrade('buy', selectedSymbol)}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 py-2 text-xs font-bold text-[#031a0d] shadow-[0_4px_14px_rgba(16,185,129,0.3)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => onOpenTrade('sell', selectedSymbol)}
              className="rounded-xl border border-sky-400/25 bg-[#0f1d3e] py-2 text-xs font-bold text-slate-100 hover:bg-sky-500/15 transition cursor-pointer whitespace-nowrap"
            >
              Sell
            </button>
            <button
              type="button"
              onClick={() => onNavigate('trade')}
              className="rounded-xl border border-sky-400/35 bg-gradient-to-r from-sky-600/35 to-blue-700/35 py-2 text-xs font-bold text-sky-100 hover:from-sky-500/45 hover:to-blue-600/45 transition cursor-pointer whitespace-nowrap"
            >
              Trade Now →
            </button>
          </div>
        </section>

        {/* Business Operations & Cloudflare Edge */}
        <section className="pb-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                  <Cloud className="h-4 w-4" />
                </div>
                <h2 className="font-heading text-[15px] font-bold text-white">
                  Cloudflare &amp; Operations
                </h2>
                <span
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${
                    cfConnected
                      ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/30'
                      : 'bg-amber-500/20 text-amber-200 ring-amber-400/30'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      cfConnected ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  {cfConnected ? 'Synced' : 'Unconfigured'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('bi')}
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
              >
                Inspect Edge →
              </button>
            </div>

            {/* 4 Ops Tiles */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              <div
                onClick={() => onNavigate('bi')}
                className="pb-subtile cursor-pointer rounded-xl p-2.5 text-center hover:border-sky-400/40 transition"
              >
                <Globe className="mx-auto h-5 w-5 text-sky-400" />
                <div className="font-mono-num mt-1.5 text-base font-bold text-white">
                  {cfEcosystem?.zones.length || 0}
                </div>
                <div className="text-[10px] text-slate-400 leading-tight">CF Zones</div>
              </div>
              <div
                onClick={() => onNavigate('bi')}
                className="pb-subtile cursor-pointer rounded-xl p-2.5 text-center hover:border-sky-400/40 transition"
              >
                <Database className="mx-auto h-5 w-5 text-violet-400" />
                <div className="font-mono-num mt-1.5 text-base font-bold text-white">
                  {cfEcosystem?.d1Databases.length || 0}
                </div>
                <div className="text-[10px] text-slate-400 leading-tight">D1 DBs</div>
              </div>
              <div
                onClick={() => onNavigate('security')}
                className="pb-subtile cursor-pointer rounded-xl p-2.5 text-center hover:border-emerald-400/40 transition"
              >
                <CheckCircle2 className="mx-auto h-5 w-5 text-emerald-400" />
                <div className="mt-1.5 text-xs font-bold text-emerald-300">
                  {state.settings.amlAutoScreening ? 'AML Clear' : 'Manual'}
                </div>
                <div className="text-[10px] text-slate-400 leading-tight">Compliance</div>
              </div>
              <div
                onClick={() => onNavigate('bi')}
                className="pb-subtile cursor-pointer rounded-xl p-2.5 text-center hover:border-amber-400/40 transition"
              >
                <Monitor className="mx-auto h-5 w-5 text-amber-400" />
                <div className="font-mono-num mt-1.5 text-base font-bold text-amber-300">
                  {cfEcosystem?.workers.length || onlineDevices}
                </div>
                <div className="text-[10px] text-slate-400 leading-tight">Workers</div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Active Edge Topology ({state.devices.length} nodes)
              </span>
              <div className="flex items-center gap-3 text-[10.5px] text-slate-300">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Online ({onlineDevices})
                </span>
              </div>
            </div>

            <div className="mt-1">
              <WorldActivityMap
                devices={state.devices}
                compact
                onSelectDevice={() => onNavigate('bi')}
              />
            </div>
          </div>
        </section>

        {/* LeadPulse21 – Global Lead Intelligence */}
        <section className="pb-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
                  <Users className="h-4 w-4" />
                </div>
                <h2 className="font-heading text-[14.5px] font-bold text-white truncate">
                  LeadPulse21 – CRM Intelligence
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('leadpulse')}
                className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition whitespace-nowrap cursor-pointer"
              >
                View All →
              </button>
            </div>

            {/* 3 Lead KPIs */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="pb-subtile rounded-xl p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-sky-400 font-semibold">
                  <Search className="h-3.5 w-3.5" />
                  <span>D1 CRM</span>
                </div>
                <div className="font-mono-num mt-1 text-lg font-bold text-white">
                  {totalLeads.toLocaleString()}
                </div>
                <div className="text-[10.5px] text-slate-400">Real Leads</div>
              </div>
              <div className="pb-subtile rounded-xl p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Verified</span>
                </div>
                <div className="font-mono-num mt-1 text-lg font-bold text-white">
                  {verifiedLeads.toLocaleString()}
                </div>
                <div className="text-[10.5px] text-slate-400">Enriched</div>
              </div>
              <div className="pb-subtile rounded-xl p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-violet-400 font-semibold">
                  <Star className="h-3.5 w-3.5" />
                  <span>Active</span>
                </div>
                <div className="font-mono-num mt-1 text-lg font-bold text-white">
                  {qualifiedLeads.toLocaleString()}
                </div>
                <div className="text-[10.5px] text-slate-400">Qualified+</div>
              </div>
            </div>

            {/* Real Lead Score Distribution Sparkline */}
            <div className="mt-3 relative rounded-xl border border-sky-400/10 bg-[#071127]/75 p-2.5">
              {leadSpark.length > 0 && (
                <span className="font-mono-num absolute right-2.5 top-2 rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10.5px] font-bold text-sky-300 ring-1 ring-sky-400/30">
                  Avg {avgLeadScore}/100
                </span>
              )}
              <MiniSparkline data={leadSpark} color="#38bdf8" height={58} showDots />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2
                className={`h-5 w-5 shrink-0 ${cfConnected ? 'text-emerald-400' : 'text-amber-400'}`}
              />
              <div className="leading-tight min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {cfConnected ? 'Cloudflare D1 Synced' : 'Cloudflare Secrets Required'}
                </div>
                <div className="font-mono-num text-[11px] text-sky-300 truncate">
                  {cfConnected
                    ? `${cfQuotesCount} Quotes · ${cfOutreachCount} Outreach`
                    : 'Add CLOUDFLARE_API_TOKEN in Secrets'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCampaignModal}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-3.5 py-2 text-xs font-bold text-[#031a0d] shadow-[0_4px_16px_rgba(16,185,129,0.3)] hover:brightness-110 transition whitespace-nowrap cursor-pointer"
            >
              Launch Campaign →
            </button>
          </div>
        </section>
      </div>

      {/* Main Row 2: WhatsApp Hub | Wallet & Payments | AI Analytics */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* WhatsApp Communication Hub */}
        <section className="pb-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                  <MessageCircle className="h-4 w-4" />
                </div>
                <h2 className="font-heading text-[14.5px] font-bold text-white truncate">
                  WhatsApp Communication Hub
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${
                    cfEcosystem?.whatsapp.configured
                      ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/30'
                      : 'bg-amber-500/20 text-amber-200 ring-amber-400/30'
                  }`}
                >
                  {cfEcosystem?.whatsapp.configured ? 'WABA Live' : 'WABA Unset'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('whatsapp')}
                className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition whitespace-nowrap cursor-pointer"
              >
                View Hub →
              </button>
            </div>

            <div className="mt-3 grid grid-cols-12 gap-2.5 items-center">
              <div className="col-span-8 grid grid-cols-3 gap-2">
                <div className="pb-subtile rounded-xl p-2 text-center">
                  <div className="font-mono-num text-sm font-bold text-white">
                    {state.waCounters.sent.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                    Outreach Sent
                  </div>
                </div>
                <div className="pb-subtile rounded-xl p-2 text-center">
                  <div className="font-mono-num text-sm font-bold text-white">
                    {state.waCounters.delivered.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                    D1 Messages
                  </div>
                </div>
                <div className="pb-subtile rounded-xl p-2 text-center">
                  <div className="font-mono-num text-sm font-bold text-white">
                    {state.waCounters.replies.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                    D1 Threads
                  </div>
                </div>
              </div>

              <div className="col-span-4 flex flex-col items-center justify-center">
                <button
                  type="button"
                  onClick={() => onNavigate('whatsapp')}
                  className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-[0_0_24px_rgba(34,197,94,0.45)] ring-2 ring-emerald-300/40 hover:scale-105 transition cursor-pointer"
                  aria-label="Open WhatsApp Hub"
                >
                  <MessageCircle className="h-9 w-9" />
                </button>
                <span className="mt-1.5 text-[10px] font-medium text-slate-300 text-center">
                  {cfEcosystem?.whatsapp.metaAppConnected ? 'Meta App Linked' : 'Inspect Gateway'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-sky-400/10">
            {state.chats.length > 0 ? (
              <>
                <div className="flex items-center -space-x-2">
                  {state.chats.slice(0, 5).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        onSelectChat(ch.id);
                        onNavigate('whatsapp');
                      }}
                      title={`${ch.from} (${ch.company})`}
                      className="relative rounded-full ring-2 ring-[#071128] hover:z-10 hover:scale-110 transition cursor-pointer"
                    >
                      <img
                        src={AV_CONTACTS[ch.avatarIndex % AV_CONTACTS.length]}
                        alt={ch.from}
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 rounded-full object-cover"
                      />
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-emerald-300 font-medium">
                  {state.chats.reduce((a, c) => a + c.unread, 0)} unread
                </span>
              </>
            ) : (
              <div className="flex w-full items-center justify-between text-[11px] text-slate-400">
                <span>
                  {cfEcosystem?.whatsapp.metaAppConnected
                    ? `Meta Dataset: ${cfEcosystem.whatsapp.metaDatasetId || 'Connected'}`
                    : '0 D1 conversations recorded'}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('whatsapp')}
                  className="font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  Open Gateway →
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Wallet & Payments */}
        <section className="pb-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                  <Wallet className="h-4 w-4" />
                </div>
                <h2 className="font-heading text-[15px] font-bold text-white">
                  Wallet &amp; Payments
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition whitespace-nowrap cursor-pointer"
              >
                View Wallet →
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-[#041024] shadow-[0_0_20px_rgba(56,189,248,0.35)]">
                <Wallet className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="font-mono-num text-[24px] font-extrabold tracking-tight text-white leading-none">
                  ${formatMoney(totalBalance)}
                </div>
                <div className="mt-1 text-xs text-slate-400 truncate">
                  {tronRail
                    ? `TRC-20: ${tronRail.addressOrAccount.slice(0, 8)}…${tronRail.addressOrAccount.slice(-6)}`
                    : `Available USD Cash: $${formatMoney(state.wallet.usd)}`}
                </div>
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onOpenWalletModal('deposit')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 py-2 text-xs font-bold text-[#041024] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                <span>Deposit</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWalletModal('withdraw')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/25 bg-[#0f1d3e] py-2 text-xs font-bold text-slate-100 hover:bg-sky-500/15 transition cursor-pointer whitespace-nowrap"
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                <span>Withdraw</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWalletModal('transfer')}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-2 text-xs font-bold text-white hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span>Transfer</span>
              </button>
            </div>
          </div>

          <div className="mt-3 divide-y divide-sky-400/10 text-xs">
            {[
              {
                sym: 'BTC',
                icon: '₿',
                color: '#F7931A',
                price: formatCurrencyPrice(markets.BTC.price),
                qty: `${(state.wallet.assets.BTC || 0).toFixed(4)} BTC`,
              },
              {
                sym: 'USDT',
                icon: '₮',
                color: '#26A17B',
                price: '$1.00',
                qty: `${(state.wallet.assets.USDT || 0).toFixed(2)} USDT`,
              },
              {
                sym: 'ETH',
                icon: 'Ξ',
                color: '#627EEA',
                price: formatCurrencyPrice(markets.ETH.price),
                qty: `${(state.wallet.assets.ETH || 0).toFixed(4)} ETH`,
              },
            ].map((row) => (
              <div
                key={row.sym}
                onClick={() => onNavigate('wallet')}
                className="flex items-center justify-between py-2 cursor-pointer hover:bg-white/5 px-1 rounded transition"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: row.color }}
                  >
                    {row.icon}
                  </span>
                  <span className="font-semibold text-white">{row.sym}</span>
                </div>
                <span className="font-mono-num font-semibold text-slate-200">{row.price}</span>
                <span className="font-mono-num text-[11px] font-semibold text-sky-300">{row.qty}</span>
              </div>
            ))}
          </div>
        </section>

        {/* AI Analytics & Insights */}
        <section className="pb-card rounded-2xl p-4 xl:col-span-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                  <Bot className="h-4 w-4" />
                </div>
                <h2 className="font-heading text-[15px] font-bold text-white truncate">
                  AI Analytics &amp; Insights
                </h2>
                <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-sky-300 ring-1 ring-sky-400/30">
                  Gemini
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition whitespace-nowrap cursor-pointer"
              >
                View Report →
              </button>
            </div>

            <div className="mt-3 grid grid-cols-12 gap-3 items-center">
              <div className="col-span-5 flex items-center justify-center">
                <button
                  type="button"
                  onClick={onRunAiBrief}
                  disabled={aiLoading}
                  title="Click to generate live AI intelligence brief"
                  className="group relative flex h-28 w-28 items-center justify-center rounded-2xl border border-sky-400/35 bg-[#071433] shadow-[0_0_32px_rgba(56,189,248,0.28)] hover:border-sky-300/60 transition cursor-pointer"
                >
                  <div className="ai-orbit-ring absolute inset-2 rounded-xl border border-dashed border-sky-400/40" />
                  <div className="flex h-14 w-14 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 text-white shadow-[0_0_24px_rgba(56,189,248,0.65)]">
                    {aiLoading ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <span className="font-heading text-lg font-black tracking-wide">AI</span>
                    )}
                  </div>
                </button>
              </div>

              <div className="col-span-7 space-y-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="text-slate-300">Avg Lead Score:</span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    {leadQualityPct > 0 ? `${leadQualityPct}%` : '—'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="text-slate-300">Pipeline Value:</span>
                  <span className="font-mono-num font-bold text-sky-300">
                    ${pipelineUsd.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="text-slate-300">
                    {aiReport ? 'Growth Proj:' : 'Campaign ROI:'}
                  </span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    {aiReport
                      ? `+${growthTrendPct}%`
                      : campaignRoiPct > 0
                      ? `${campaignRoiPct}%`
                      : 'Run AI'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onRunAiBrief}
            disabled={aiLoading}
            className="mt-3 flex w-full items-center gap-3 rounded-xl border border-indigo-400/30 bg-gradient-to-r from-[#161e4e]/90 to-[#11264f]/90 px-3.5 py-2.5 text-left hover:border-sky-400/50 transition cursor-pointer"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/30 text-sky-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {aiReport
                  ? aiReport.summary
                  : 'Run Gemini analysis across live Cloudflare CRM & Wallet data'}
              </div>
              <div className="text-[10.5px] text-sky-300">
                {aiLoading ? 'Synthesizing live telemetry...' : 'Click to run live AI executive analysis →'}
              </div>
            </div>
          </button>
        </section>
      </div>

      {/* Enterprise Trust & Security Footer Banner */}
      <footer className="pb-card rounded-2xl px-4 py-3.5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-1 lg:items-center lg:justify-between lg:gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-400/25">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Enterprise Security</div>
                <div className="text-[11px] text-slate-400">OAuth 2.0 &amp; Audit Logging</div>
              </div>
            </div>

            <div className="hidden lg:block h-8 w-px bg-sky-400/15" />

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/25">
                <Globe className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Cloudflare Edge</div>
                <div className="text-[11px] text-slate-400">{state.settings.domain} · D1 &amp; KV</div>
              </div>
            </div>

            <div className="hidden lg:block h-8 w-px bg-sky-400/15" />

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-400/25">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">AI-Powered Intelligence</div>
                <div className="text-[11px] text-slate-400">Gemini Executive Scoring</div>
              </div>
            </div>

            <div className="hidden lg:block h-8 w-px bg-sky-400/15" />

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25">
                <Handshake className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Verified Billing</div>
                <div className="text-[11px] text-slate-400">Polar.sh &amp; TRON TRC-20</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenEcosystemModal}
            className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 px-4 py-2.5 text-xs font-extrabold text-[#041024] shadow-[0_0_24px_rgba(56,189,248,0.4)] hover:brightness-110 transition whitespace-nowrap cursor-pointer shrink-0"
          >
            <Rocket className="h-4 w-4" />
            <span>Explore the Full Ecosystem</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
