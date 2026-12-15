import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Globe,
  Layers,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  MetaCapiDispatchResult,
  MetaOverview,
  MetaWhatsAppSendResult,
} from '../types';

interface MetaBusinessPanelProps {
  onNotify?: (kind: 'success' | 'error', text: string) => void;
  onRefreshState?: () => Promise<void>;
}

type AssetFilter = 'ALL' | 'CHANNELS' | 'DATA' | 'APPS';

export const MetaBusinessPanel: React.FC<MetaBusinessPanelProps> = ({
  onNotify,
  onRefreshState,
}) => {
  const [overview, setOverview] = useState<MetaOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [assetFilter, setAssetFilter] = useState<AssetFilter>('ALL');

  // Conversions API Dispatcher state
  const [datasetId, setDatasetId] = useState('');
  const [eventName, setEventName] = useState('Purchase');
  const [eventValue, setEventValue] = useState('49.00');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [actionSource, setActionSource] = useState('website');
  const [testEventCode, setTestEventCode] = useState('');
  const [capiSending, setCapiSending] = useState(false);
  const [capiResult, setCapiResult] = useState<MetaCapiDispatchResult | null>(null);

  // WhatsApp Cloud API Dispatcher state
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [waTo, setWaTo] = useState('');
  const [waMode, setWaMode] = useState<'text' | 'template'>('template');
  const [waBody, setWaBody] = useState('');
  const [waTemplateName, setWaTemplateName] = useState('hello_world');
  const [waSending, setWaSending] = useState(false);
  const [waResult, setWaResult] = useState<MetaWhatsAppSendResult | null>(null);

  const applyDefaultsFromOverview = (data: MetaOverview) => {
    if (data.configuredIds.datasetId && !datasetId) {
      setDatasetId(data.configuredIds.datasetId);
    }
    if (data.configuredIds.waPhoneNumberId && !phoneNumberId) {
      setPhoneNumberId(data.configuredIds.waPhoneNumberId);
    }
  };

  const loadMeta = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getMetaOverview();
      setOverview(data);
      applyDefaultsFromOverview(data);
    } catch (err: any) {
      onNotify?.('error', err?.message || 'Unable to query Meta Business gateway.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await api.syncMetaAssets();
      setOverview(res.overview);
      applyDefaultsFromOverview(res.overview);
      await onRefreshState?.();
      if (res.overview.graphStatus === 'verified') {
        onNotify?.(
          'success',
          `Verified Meta System User ${res.overview.systemUser.id} via Graph ${res.overview.graphApiVersion}.`
        );
      } else {
        onNotify?.(
          'error',
          res.overview.graphError?.message
            ? `Meta Graph API returned: ${res.overview.graphError.message} (code ${res.overview.graphError.code ?? '—'})`
            : 'Configure META_ACCESS_TOKEN in Settings > Secrets to verify live Meta assets.'
        );
      }
    } catch (err: any) {
      onNotify?.('error', err?.message || 'Meta Graph sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDispatchCapi = async (e: React.FormEvent) => {
    e.preventDefault();
    setCapiSending(true);
    setCapiResult(null);
    try {
      const res = await api.sendMetaCapiEvent({
        datasetId: datasetId.trim(),
        eventName,
        value: Number(eventValue) || 0,
        currency: 'USD',
        email: customerEmail.trim() || undefined,
        phone: customerPhone.trim() || undefined,
        actionSource,
        testEventCode: testEventCode.trim() || undefined,
      });
      setCapiResult(res);
      await onRefreshState?.();
      if (res.ok) {
        onNotify?.('success', `Conversions API event ${res.eventName} accepted (${res.eventsReceived} received).`);
      }
    } catch (err: any) {
      onNotify?.('error', err?.message || 'Conversions API dispatch failed.');
    } finally {
      setCapiSending(false);
    }
  };

  const handleSendWhatsAppCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaSending(true);
    setWaResult(null);
    try {
      const res = await api.sendMetaWhatsAppMessage({
        phoneNumberId: phoneNumberId.trim(),
        to: waTo.trim(),
        mode: waMode,
        body: waMode === 'text' ? waBody.trim() : undefined,
        templateName: waMode === 'template' ? waTemplateName.trim() : undefined,
        languageCode: 'en_US',
      });
      setWaResult(res);
      await onRefreshState?.();
      if (res.ok) {
        onNotify?.('success', `WhatsApp Cloud API message queued (${res.messageId || 'accepted'}).`);
      }
    } catch (err: any) {
      onNotify?.('error', err?.message || 'WhatsApp Cloud API send failed.');
    } finally {
      setWaSending(false);
    }
  };

  const filteredDeclaredAssets = (overview?.declaredPortfolioAssets || []).filter((item) => {
    if (assetFilter === 'ALL') return true;
    if (assetFilter === 'CHANNELS') {
      return (
        item.category === 'Facebook Page' ||
        item.category === 'Instagram Account' ||
        item.category === 'WhatsApp Account' ||
        item.category === 'Messaging Account'
      );
    }
    if (assetFilter === 'DATA') {
      return item.category === 'Dataset' || item.category === 'Pixel' || item.category === 'Catalog';
    }
    return item.category === 'App' || item.category === 'Creative Folder';
  });

  const statusBadge = () => {
    if (!overview) return null;
    if (overview.graphStatus === 'verified') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          Graph {overview.graphApiVersion} Verified Live
        </span>
      );
    }
    if (overview.graphStatus === 'blocked') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-bold text-rose-200">
          <AlertTriangle className="h-3 w-3" />
          Graph API Blocked (code {overview.graphError?.code ?? 200}
          {overview.graphError?.subcode ? ` / ${overview.graphError.subcode}` : ''})
        </span>
      );
    }
    if (overview.graphStatus === 'unconfigured') {
      return (
        <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold text-amber-200">
          META_ACCESS_TOKEN Pending in Secrets
        </span>
      );
    }
    return (
      <span className="rounded-md border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-bold text-rose-200">
        Graph Diagnostic Error
      </span>
    );
  };

  return (
    <div className="pb-card rounded-2xl p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/15 text-sky-300">
            <Globe className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-white">
                Meta Business Portfolio, Conversions API &amp; WhatsApp Cloud Gateway
              </h2>
              {statusBadge()}
            </div>
            <p className="font-mono-num text-[11px] text-slate-400">
              System User: {overview?.systemUser.name || 'Conversions API System User'} · ID{' '}
              {overview?.systemUser.id || '61594372774705'} ({overview?.systemUser.role || 'Employee access'})
              {overview?.tokenHashPrefix ? ` · Token ${overview.tokenHashPrefix}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing || loading}
          className="flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing || loading ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Verifying Graph API...' : 'Verify Meta Graph API'}</span>
        </button>
      </div>

      {/* Live Meta Error / Remediation Banner */}
      {overview && overview.graphStatus !== 'verified' && (
        <div
          className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
            overview.graphStatus === 'blocked' || overview.graphStatus === 'error'
              ? 'border-rose-400/35 bg-rose-500/10 text-rose-100'
              : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {overview.graphStatus === 'unconfigured'
                ? 'Server-Side META_ACCESS_TOKEN Not Set'
                : `Meta Graph API ${overview.graphApiVersion} Error: ${overview.graphError?.message || 'Access denied'}`}
            </span>
          </div>
          {overview.graphError && (
            <div className="font-mono-num text-[11px] text-rose-200/90">
              Endpoint: {overview.graphError.endpoint} · Type: {overview.graphError.type} · Code:{' '}
              {overview.graphError.code ?? '—'} · Subcode: {overview.graphError.subcode ?? '—'}
              {overview.graphError.fbtraceId ? ` · Trace: ${overview.graphError.fbtraceId}` : ''}
            </div>
          )}
          <p className="text-[11px] leading-relaxed opacity-90">
            {overview.graphStatus === 'blocked'
              ? 'Meta rejected this System User token with API access blocked (subcode 5258005). In Meta Business Manager, complete Business Verification / switch the assigned Meta App (e.g. Playbeat Digital or PB WA) to Live Mode with full WhatsApp, Catalog, Pages, and Ads permissions, generate a fresh System User token, and save it as META_ACCESS_TOKEN in Settings > Secrets.'
              : 'Add META_ACCESS_TOKEN (and optional META_WABA_ID, META_WA_PHONE_NUMBER_ID, META_DATASET_ID) in AI Studio Settings > Secrets so the PlayBeat server can authenticate against graph.facebook.com.'}
          </p>
        </div>
      )}

      {/* Resolved Server / KV Endpoint Configuration */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="pb-subtile rounded-xl p-3">
          <div className="text-slate-400">Resolved WABA ID</div>
          <div className="font-mono-num mt-1 font-bold text-white truncate">
            {overview?.configuredIds.wabaId || 'Not returned / Pending'}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400 truncate">
            Source: {overview?.configuredIds.source || '—'}
          </div>
        </div>
        <div className="pb-subtile rounded-xl p-3">
          <div className="text-slate-400">Resolved WA Phone Number ID</div>
          <div className="font-mono-num mt-1 font-bold text-white truncate">
            {overview?.configuredIds.waPhoneNumberId || 'Not returned / Pending'}
          </div>
          <div className="mt-0.5 text-[10px] text-emerald-300">
            {overview?.verifiedWabas.reduce((acc, w) => acc + w.phoneNumbers.length, 0) || 0} Graph-verified numbers
          </div>
        </div>
        <div className="pb-subtile rounded-xl p-3">
          <div className="text-slate-400">Conversions Dataset / Pixel ID</div>
          <div className="font-mono-num mt-1 font-bold text-white truncate">
            {overview?.configuredIds.datasetId || overview?.configuredIds.pixelId || 'Not returned / Pending'}
          </div>
          <div className="mt-0.5 text-[10px] text-sky-300 truncate">
            {overview?.verifiedDataset ? `Live: ${overview.verifiedDataset.name}` : 'SHA-256 PII Hashing Ready'}
          </div>
        </div>
        <div className="pb-subtile rounded-xl p-3">
          <div className="text-slate-400">Graph Verified Entities</div>
          <div className="font-mono-num mt-1 font-bold text-white">
            {overview?.verifiedPages.length || 0} Pages · {overview?.verifiedWabas.length || 0} WABAs ·{' '}
            {overview?.verifiedCatalogs.length || 0} Catalogs
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400">
            {overview?.permissions.filter((p) => p.status === 'granted').length || 0} granted Graph permissions
          </div>
        </div>
      </div>

      {/* Live Verified Graph Results (Only Shown When Graph API Returns True Entities) */}
      {overview &&
        (overview.verifiedPages.length > 0 ||
          overview.verifiedWabas.length > 0 ||
          overview.verifiedCatalogs.length > 0) && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 text-xs">
            <div className="pb-subtile rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Verified Pages &amp; Instagram ({overview.verifiedPages.length})</span>
              </div>
              {overview.verifiedPages.map((pg) => (
                <div key={pg.id} className="rounded-lg bg-[#071127] px-2.5 py-2 space-y-0.5">
                  <div className="font-semibold text-white">{pg.name}</div>
                  <div className="font-mono-num text-[10px] text-sky-300">Page ID: {pg.id}</div>
                  {pg.instagramAccount && (
                    <div className="font-mono-num text-[10px] text-violet-300">
                      IG @{pg.instagramAccount.username} · {pg.instagramAccount.id}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="pb-subtile rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
                <span>Verified WhatsApp WABAs ({overview.verifiedWabas.length})</span>
              </div>
              {overview.verifiedWabas.map((waba) => (
                <div key={waba.id} className="rounded-lg bg-[#071127] px-2.5 py-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{waba.name}</span>
                    <span className="font-mono-num text-[10px] text-emerald-300">{waba.id}</span>
                  </div>
                  {waba.phoneNumbers.map((pn) => (
                    <div key={pn.id} className="font-mono-num text-[10px] text-slate-300">
                      {pn.displayPhoneNumber} ({pn.verifiedName}) · {pn.id}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <div className="pb-subtile rounded-xl p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <ShoppingBag className="h-3.5 w-3.5 text-sky-400" />
                <span>Verified Product Catalogs ({overview.verifiedCatalogs.length})</span>
              </div>
              {overview.verifiedCatalogs.map((cat) => (
                <div key={cat.id} className="rounded-lg bg-[#071127] px-2.5 py-2">
                  <div className="font-semibold text-white">{cat.name}</div>
                  <div className="font-mono-num text-[10px] text-sky-300">
                    ID {cat.id}
                    {typeof cat.productCount === 'number' ? ` · ${cat.productCount} products` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* System User Assigned Asset Scope Matrix (24 Declared Assets) */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span>
              System User 61594372774705 Portfolio Asset Scope ({filteredDeclaredAssets.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['ALL', 'All Assets'],
                ['CHANNELS', 'Pages, IG & WhatsApp'],
                ['DATA', 'Datasets, Pixels & Catalogs'],
                ['APPS', 'Apps & Creative'],
              ] as Array<[AssetFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAssetFilter(key)}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                  assetFilter === key
                    ? 'bg-sky-500 text-[#041024]'
                    : 'border border-sky-400/15 bg-[#08132c] text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4 max-h-52 overflow-y-auto pr-1">
          {filteredDeclaredAssets.map((asset, idx) => (
            <div
              key={`${asset.category}-${asset.name}-${idx}`}
              className="rounded-lg border border-sky-400/15 bg-[#08132c] px-2.5 py-2 text-[11px] flex flex-col justify-between gap-1"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-semibold text-sky-300 truncate">{asset.category}</span>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                    asset.verificationStatus === 'verified_live'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {asset.verificationStatus === 'verified_live' ? 'Verified Live' : 'Pending Graph Auth'}
                </span>
              </div>
              <div className="font-semibold text-white truncate">{asset.name}</div>
              <div className="font-mono-num text-[10px] text-slate-400 truncate">
                {asset.verifiedId ? `ID ${asset.verifiedId} · ${asset.accessLevel}` : asset.accessLevel}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Dispatchers: Meta Conversions API & WhatsApp Cloud API */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 pt-1">
        {/* Conversions API Event Dispatcher */}
        <form
          onSubmit={handleDispatchCapi}
          className="pb-subtile rounded-xl p-3.5 space-y-2.5 border border-sky-400/15 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <Database className="h-3.5 w-3.5 text-violet-400" />
              Conversions API (CAPI) Event Dispatcher
            </span>
            <span className="font-mono-num text-[10px] text-slate-400">SHA-256 PII + v23.0</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              placeholder="Dataset / Pixel ID (numeric)"
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <select
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              <option value="Purchase">Purchase</option>
              <option value="Lead">Lead</option>
              <option value="InitiateCheckout">InitiateCheckout</option>
              <option value="ViewContent">ViewContent</option>
              <option value="CompleteRegistration">CompleteRegistration</option>
              <option value="Contact">Contact</option>
            </select>
            <input
              type="number"
              step="0.01"
              min="0"
              value={eventValue}
              onChange={(e) => setEventValue(e.target.value)}
              placeholder="USD Value"
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <select
              value={actionSource}
              onChange={(e) => setActionSource(e.target.value)}
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
            >
              <option value="website">website</option>
              <option value="business_messaging">business_messaging</option>
              <option value="system_generated">system_generated</option>
              <option value="app">app</option>
            </select>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="Customer Email (hashed server-side)"
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <input
              type="text"
              value={testEventCode}
              onChange={(e) => setTestEventCode(e.target.value)}
              placeholder="Optional Test Code (e.g. TEST12345)"
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10.5px] text-slate-400">
              PII normalized &amp; SHA-256 hashed on PlayBeat server before Meta transmission.
            </span>
            <button
              type="submit"
              disabled={capiSending || !datasetId.trim() || !overview?.tokenConfigured}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-sky-500 px-3 py-1.5 text-[11px] font-bold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer shrink-0"
            >
              {capiSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              <span>Dispatch CAPI Event</span>
            </button>
          </div>

          {capiResult && (
            <div
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-mono-num ${
                capiResult.ok
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
              }`}
            >
              {capiResult.ok
                ? `Accepted ${capiResult.eventsReceived} event(s) · ID ${capiResult.eventId} · Trace ${capiResult.fbtraceId || '—'}`
                : `Meta Blocked (${capiResult.error?.code ?? '—'}/${capiResult.error?.subcode ?? '—'}): ${capiResult.error?.message}`}
            </div>
          )}
        </form>

        {/* WhatsApp Cloud API Live Dispatcher */}
        <form
          onSubmit={handleSendWhatsAppCloud}
          className="pb-subtile rounded-xl p-3.5 space-y-2.5 border border-sky-400/15 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-white">
              <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
              WhatsApp Cloud API Live Sender
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setWaMode('template')}
                className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                  waMode === 'template' ? 'bg-emerald-500 text-[#031a0d]' : 'bg-[#071127] text-slate-300'
                }`}
              >
                Template
              </button>
              <button
                type="button"
                onClick={() => setWaMode('text')}
                className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                  waMode === 'text' ? 'bg-emerald-500 text-[#031a0d]' : 'bg-[#071127] text-slate-300'
                }`}
              >
                Text
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="WA Phone Number ID (numeric)"
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <input
              type="text"
              value={waTo}
              onChange={(e) => setWaTo(e.target.value)}
              placeholder="Recipient Phone (E.164 e.g. 923001234567)"
              className="rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {waMode === 'template' ? (
            <input
              type="text"
              value={waTemplateName}
              onChange={(e) => setWaTemplateName(e.target.value)}
              placeholder="Approved Template Name (e.g. hello_world)"
              className="w-full rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          ) : (
            <input
              type="text"
              value={waBody}
              onChange={(e) => setWaBody(e.target.value)}
              placeholder="WhatsApp Business message body (24h customer window)"
              className="w-full rounded-lg border border-sky-400/20 bg-[#071127] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10.5px] text-slate-400">
              Sends directly through graph.facebook.com/{overview?.graphApiVersion || 'v23.0'}.
            </span>
            <button
              type="submit"
              disabled={
                waSending ||
                !phoneNumberId.trim() ||
                !waTo.trim() ||
                !overview?.tokenConfigured ||
                (waMode === 'text' ? !waBody.trim() : !waTemplateName.trim())
              }
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-green-500 px-3 py-1.5 text-[11px] font-bold text-[#031a0d] hover:brightness-110 disabled:opacity-45 cursor-pointer shrink-0"
            >
              {waSending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>Send via Cloud API</span>
            </button>
          </div>

          {waResult && (
            <div
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-mono-num ${
                waResult.ok
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
              }`}
            >
              {waResult.ok
                ? `Sent · Message ID ${waResult.messageId || '—'} · WA ID ${waResult.waId || waResult.to}`
                : `Meta Blocked (${waResult.error?.code ?? '—'}/${waResult.error?.subcode ?? '—'}): ${waResult.error?.message}`}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
