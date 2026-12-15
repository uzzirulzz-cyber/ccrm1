import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { api } from '../lib/api';
import type { QatomOverview } from '../types';

interface QatomGatewayPanelProps {
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefreshState: () => Promise<void>;
}

export const QatomGatewayPanel: React.FC<QatomGatewayPanelProps> = ({
  onNotify,
  onRefreshState,
}) => {
  const [overview, setOverview] = useState<QatomOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [testQuery, setTestQuery] = useState('Steam');
  const [testKind, setTestKind] = useState<'digital' | 'services' | 'livetv'>('digital');
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [marketSearch, setMarketSearch] = useState('');

  const loadQatom = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getQatomOverview();
      setOverview(data);
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to verify Qatom AI gateway.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadQatom();
  }, [loadQatom]);

  const handleRunTestSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    try {
      const res = await api.testQatomCatalogSearch({
        query: testQuery.trim(),
        kind: testKind,
        limit: 5,
      });
      setTestOutput(JSON.stringify(res, null, 2));
      onNotify('success', res.summary);
    } catch (err: any) {
      onNotify('error', err?.message || 'Qatom seller test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (feedbackMsg.trim().length < 3) return;
    setSubmittingFeedback(true);
    try {
      const res = await api.submitQatomFeedback({ message: feedbackMsg.trim(), rating: 5 });
      setFeedbackMsg('');
      await onRefreshState();
      onNotify('success', res.summary);
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to submit Qatom feedback.');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const copyValue = (label: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    onNotify('success', `Copied ${label}.`);
  };

  const filteredMarketplace = (overview?.marketplaceItems || []).filter((item) => {
    const q = marketSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.provider.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  return (
    <div className="pb-card rounded-2xl p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#33BAA6]/40 bg-[#33BAA6]/15 text-[#79D2C5]">
            <Bot className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-white">
                Qatom.ai Agentic Storefront &amp; MCP Commerce
              </h2>
              {overview?.oidcReachable && overview.mcpReachable ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#33BAA6]/40 bg-[#33BAA6]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#79D2C5]">
                  <CheckCircle2 className="h-3 w-3" />
                  MCP &amp; OIDC Online
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-sky-300">
                  Verifying Qatom Edge
                </span>
              )}
              {overview?.keyConfigured && (
                <span className="font-mono-num inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  Key Hash Verified ({overview.keyHashPrefix})
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              MCP Host: <span className="font-mono-num text-[#79D2C5]">{overview?.mcpUrl || 'https://mcp.m.todaq.net'}</span>
              {' · '}Pay API: <span className="font-mono-num text-sky-300">{overview?.apiBase || 'https://pay.m.todaq.net'}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-xl border border-[#33BAA6]/35 bg-[#33BAA6]/10 px-3 py-1.5 text-xs font-semibold text-[#79D2C5] hover:bg-[#33BAA6]/20"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Open /llms.txt</span>
          </a>
          <a
            href="https://dashboard.m.todaq.net/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/20"
          >
            <span>Qatom Builder</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadQatom()}
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/40 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Qatom</span>
          </button>
        </div>
      </div>

      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#33BAA6]" />
          <span>Verifying Qatom MCP &amp; pay.m.todaq.net catalog...</span>
        </div>
      ) : (
        overview && (
          <div className="space-y-4">
            {/* Qatom Account / Key Digest Summary */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4 text-xs">
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-slate-400">Master MCP Server</div>
                <div className="font-mono-num mt-1 font-bold text-[#79D2C5] truncate">
                  {overview.mcpUrl}
                </div>
                <div className="mt-1 text-[10.5px] text-emerald-300">
                  {overview.mcpReachable ? 'OAuth Resource Ready' : 'Offline / Unreachable'}
                </div>
              </div>
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-slate-400">OIDC Authority</div>
                <div className="font-mono-num mt-1 font-bold text-white truncate">
                  {overview.oidcIssuer || overview.apiBase}
                </div>
                <div className="mt-1 text-[10.5px] text-sky-300">
                  {overview.oidcReachable ? 'PKCE + Twin Scope Active' : 'Checking OIDC'}
                </div>
              </div>
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-slate-400">Manager Fulfilment Digest</div>
                <div className="font-mono-num mt-1 font-bold text-white truncate">
                  {overview.keyConfigured ? overview.keyHashPrefix : 'Secret Pending'}
                </div>
                <div className="mt-1 text-[10.5px] text-slate-400">
                  {overview.keyConfigured
                    ? 'QATOM_API_KEY SHA-256 loaded'
                    : 'Set QATOM_API_KEY in Settings > Secrets'}
                </div>
              </div>
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-slate-400">Live Agent Read-Me</div>
                <div className="font-mono-num mt-1 font-bold text-sky-300 truncate">
                  {overview.llmsTxtUrl}
                </div>
                <button
                  type="button"
                  onClick={() => copyValue('llms.txt URL', overview.llmsTxtUrl)}
                  className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#79D2C5] hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy URL for Qatom</span>
                </button>
              </div>
            </div>

            {overview.accountInfo && (
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-emerald-200">
                    Connected Qatom Seller Account: {overview.accountInfo.businessName || overview.accountInfo.name}
                  </span>
                  <span className="font-mono-num ml-2 text-emerald-100/80">
                    Plan: {overview.accountInfo.plan || 'Active'} · Twins: {overview.accountInfo.twinsCount}
                  </span>
                </div>
                {overview.accountInfo.revenueUsdTdn !== null && (
                  <span className="font-mono-num font-bold text-emerald-300">
                    Revenue: {overview.accountInfo.revenueUsdTdn.toFixed(3)} USD-TDN
                  </span>
                )}
              </div>
            )}

            {/* Seller Blueprint Endpoints (ready to register in Qatom Dashboard) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Server className="h-3.5 w-3.5 text-[#33BAA6]" />
                  <span>PlayBeat Qatom Seller Endpoints ({overview.sellerBlueprint.length})</span>
                </div>
                <span className="text-[10.5px] text-slate-400">
                  Register on dashboard.m.todaq.net (+ New item) with Authorization Sensitive Header
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {overview.sellerBlueprint.map((spec) => (
                  <div
                    key={spec.id}
                    className="pb-subtile rounded-xl p-3.5 space-y-2 border border-[#33BAA6]/25"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-white">{spec.name}</div>
                        <div className="font-mono-num text-[10.5px] text-[#79D2C5]">
                          {spec.method} {spec.endpointPath}
                        </div>
                      </div>
                      <span
                        className={`font-mono-num rounded px-2 py-0.5 text-[10.5px] font-bold shrink-0 ${
                          spec.paid
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {spec.paid ? `${spec.priceUsdTdn} USD-TDN` : 'FREE'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{spec.description}</p>
                    <div className="flex items-center justify-between pt-1.5 border-t border-sky-400/10 text-[10.5px]">
                      <span className="text-slate-400">
                        {spec.requiresFulfilmentHeader
                          ? 'Requires Bearer QATOM_API_KEY'
                          : 'Public Discovery / Feedback'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyValue(`${spec.name} endpoint`, spec.fullEndpointUrl)}
                          className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            copyValue(`${spec.name} JSON Schema`, JSON.stringify(spec.inputSchema, null, 2))
                          }
                          className="inline-flex items-center gap-1 text-[#79D2C5] hover:text-white cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Schema</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Qatom Endpoint Test Console & Feedback */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <form
                onSubmit={handleRunTestSearch}
                className="pb-subtile rounded-xl p-3.5 space-y-2.5 border border-sky-400/20"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Terminal className="h-3.5 w-3.5 text-sky-400" />
                    <span>Test Live Qatom Discovery Tool</span>
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-400">
                    POST /api/qatom/catalog-search
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={testQuery}
                    onChange={(e) => setTestQuery(e.target.value)}
                    placeholder="Search query (e.g. Steam, Website, News)"
                    className="flex-1 min-w-[140px] rounded-lg border border-sky-400/20 bg-[#071127] px-3 py-1.5 text-xs text-white focus:border-[#33BAA6] focus:outline-none"
                  />
                  <select
                    value={testKind}
                    onChange={(e) => setTestKind(e.target.value as 'digital' | 'services' | 'livetv')}
                    className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white focus:outline-none"
                  >
                    <option value="digital">Digital SKUs</option>
                    <option value="services">Business Services</option>
                    <option value="livetv">LIVE TV</option>
                  </select>
                  <button
                    type="submit"
                    disabled={testing}
                    className="flex items-center gap-1.5 rounded-lg bg-[#33BAA6] px-3 py-1.5 text-xs font-bold text-[#051b18] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {testing && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>Run Agent Call</span>
                  </button>
                </div>
                {testOutput && (
                  <pre className="font-mono-num max-h-44 overflow-auto rounded-lg border border-sky-400/15 bg-[#040a18] p-2.5 text-[10.5px] text-emerald-200">
                    {testOutput}
                  </pre>
                )}
              </form>

              <form
                onSubmit={handleSendFeedback}
                className="pb-subtile rounded-xl p-3.5 space-y-2.5 border border-sky-400/20 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <MessageSquarePlus className="h-3.5 w-3.5 text-[#79D2C5]" />
                      <span>Test Qatom Mandatory Feedback Tool</span>
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      POST /api/qatom/feedback
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Every Qatom seller storefront exposes a free feedback endpoint logged directly to the operational audit trail.
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={feedbackMsg}
                    onChange={(e) => setFeedbackMsg(e.target.value)}
                    placeholder="Record verified agent feedback note..."
                    className="flex-1 rounded-lg border border-sky-400/20 bg-[#071127] px-3 py-1.5 text-xs text-white focus:border-[#33BAA6] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingFeedback || feedbackMsg.trim().length < 3}
                    className="rounded-lg border border-[#33BAA6]/40 bg-[#33BAA6]/15 px-3 py-1.5 text-xs font-bold text-[#79D2C5] hover:bg-[#33BAA6]/25 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingFeedback ? 'Sending...' : 'Log Feedback'}
                  </button>
                </div>
              </form>
            </div>

            {/* Live Qatom Marketplace Feed (pay.m.todaq.net/v4/catalog/items) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="text-xs font-bold text-white">
                  Qatom Public Marketplace Discovery ({filteredMarketplace.length} / {overview.marketplaceItems.length})
                </div>
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={marketSearch}
                    onChange={(e) => setMarketSearch(e.target.value)}
                    placeholder="Filter Qatom catalog..."
                    className="w-full rounded-lg border border-sky-400/20 bg-[#071127] py-1 pl-8 pr-2.5 text-[11px] text-white focus:border-[#33BAA6] focus:outline-none"
                  />
                </div>
              </div>

              {filteredMarketplace.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sky-400/20 p-4 text-xs text-slate-400">
                  No matching live listings returned from pay.m.todaq.net/v4/catalog/items.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3 max-h-64 overflow-y-auto pr-1">
                  {filteredMarketplace.slice(0, 12).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-sky-400/15 bg-[#08132c] p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-white line-clamp-1">{item.name}</span>
                        <span className="font-mono-num shrink-0 rounded bg-[#33BAA6]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#79D2C5]">
                          {item.price > 0 ? `$${item.price}` : 'Free'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2">{item.description || 'Verified Qatom catalog item'}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                        <span className="truncate">Provider: {item.provider}</span>
                        <span className="font-mono-num shrink-0">#{item.id} · {item.serviceMethod}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
};
