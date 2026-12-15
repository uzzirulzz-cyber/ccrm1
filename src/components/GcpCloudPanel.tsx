import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cloud,
  Database,
  HardDrive,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { api } from '../lib/api';
import type { GcpOverview, GoogleAuthStatus } from '../types';

interface GcpCloudPanelProps {
  googleAuth: GoogleAuthStatus | null;
  authBusy: boolean;
  onConnectGoogle: (scopeMode?: 'identity' | 'gcp') => void;
  onNotify?: (kind: 'success' | 'error', text: string) => void;
}

export const GcpCloudPanel: React.FC<GcpCloudPanelProps> = ({
  googleAuth,
  authBusy,
  onConnectGoogle,
  onNotify,
}) => {
  const [overview, setOverview] = useState<GcpOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const loadGcp = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getGcpOverview();
      setOverview(data);
    } catch (err: any) {
      onNotify?.('error', err?.message || 'Unable to query Google Cloud telemetry.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadGcp();
  }, [loadGcp, googleAuth?.connected, googleAuth?.hasCloudScope]);

  const categories = ['ALL', 'Data & BigQuery', 'Observability', 'Storage & SQL', 'AI, AdSense & Platform'];
  const visibleApis = (overview?.restrictedApisCatalog || []).filter(
    (a) => categoryFilter === 'ALL' || a.category === categoryFilter
  );

  return (
    <div className="pb-card rounded-2xl p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/15 text-sky-300">
            <Cloud className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-white">
                Google Cloud Platform &amp; OAuth 2.0 Integration
              </h2>
              <span className="font-mono-num rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-sky-200">
                Project: {overview?.projectId || googleAuth?.projectId || 'eternal-concept-516821-r3'}
              </span>
              {overview?.apiKeyConfigured ? (
                <span className="font-mono-num inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  GCP Key Loaded ({overview.apiKeyHashPrefix})
                </span>
              ) : (
                <span className="rounded-md border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                  GOOGLE_CLOUD_API_KEY Pending
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Restricted to {overview?.configuredApisCount || 31} GCP APIs (AdSense Platform, BigQuery, Cloud Storage, Monitoring, Logging, Gemini)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!googleAuth?.hasCloudScope && (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => onConnectGoogle('gcp')}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-3 py-1.5 text-xs font-extrabold text-[#041024] hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
              <span>Authorize GCP Cloud Telemetry</span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadGcp()}
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/40 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh GCP</span>
          </button>
        </div>
      </div>

      {/* Credential & Callback Matrix */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
        <div className="pb-subtile rounded-xl p-3 space-y-1">
          <div className="text-slate-400">OAuth 2.0 Web Client ID</div>
          <div className="font-mono-num text-[11px] font-bold text-white truncate">
            {overview?.oauthClientId || googleAuth?.clientId || 'Set GOOGLE_CLIENT_ID in Secrets'}
          </div>
          <div className="text-[10.5px] text-emerald-300">
            {overview?.oauthConfigured ? 'Client Credentials Loaded' : 'Add GOOGLE_CLIENT_ID & SECRET'}
          </div>
        </div>

        <div className="pb-subtile rounded-xl p-3 space-y-1">
          <div className="text-slate-400">Authorized Callback Endpoints</div>
          <div className="font-mono-num text-[10.5px] text-sky-300 truncate">
            {googleAuth?.redirectUri || '/auth/callback'}
          </div>
          <div className="font-mono-num text-[10px] text-slate-400 truncate">
            Production alias: https://playbeat.digital/api/callbacl
          </div>
        </div>

        <div className="pb-subtile rounded-xl p-3 space-y-1">
          <div className="text-slate-400">Live Telemetry Authorization</div>
          <div className="font-bold text-white">
            {overview?.hasCloudScope ? (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Cloud Read-Only Authorized
              </span>
            ) : (
              <span className="text-amber-300">OAuth Cloud Scope Not Granted Yet</span>
            )}
          </div>
          <div className="text-[10.5px] text-slate-400">
            {overview?.hasCloudScope
              ? 'Querying Service Usage, GCS, BigQuery & Cloud Logging'
              : 'Authorize Cloud Telemetry above to inspect live GCP resources'}
          </div>
        </div>
      </div>

      {overview?.errors && overview.errors.length > 0 && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] text-amber-100 space-y-1">
          {overview.errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      {/* Live GCP Resource Panels (when Cloud OAuth is connected) */}
      {overview?.hasCloudScope && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
          <div className="pb-subtile rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-bold text-white">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                Enabled GCP Services ({overview.enabledServices.length})
              </span>
              <span className="font-mono-num text-[10px] text-slate-400">serviceusage.googleapis.com</span>
            </div>
            {overview.enabledServices.length === 0 ? (
              <div className="text-[11px] text-slate-400">0 enabled services returned for this project.</div>
            ) : (
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {overview.enabledServices.map((svc) => (
                  <div
                    key={svc.name}
                    className="flex items-center justify-between rounded-lg bg-[#071127] px-2.5 py-1.5"
                  >
                    <span className="truncate font-semibold text-slate-200">{svc.title}</span>
                    <span className="font-mono-num text-[10px] text-emerald-300 shrink-0 ml-2">
                      {svc.name}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pb-subtile rounded-xl p-3.5 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1.5 font-bold text-white">
                  <HardDrive className="h-3.5 w-3.5 text-sky-400" />
                  Cloud Storage Buckets ({overview.storageBuckets.length})
                </span>
                <span className="font-mono-num text-[10px] text-slate-400">storage.googleapis.com</span>
              </div>
              {overview.storageBuckets.length === 0 ? (
                <div className="text-[11px] text-slate-400">0 GCS buckets found in project.</div>
              ) : (
                <div className="space-y-1">
                  {overview.storageBuckets.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-lg bg-[#071127] px-2.5 py-1.5"
                    >
                      <span className="font-mono-num text-white">{b.name}</span>
                      <span className="text-[10px] text-sky-300">
                        {b.location} · {b.storageClass}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1.5 font-bold text-white">
                  <Database className="h-3.5 w-3.5 text-violet-400" />
                  BigQuery Datasets ({overview.bigQueryDatasets.length})
                </span>
                <span className="font-mono-num text-[10px] text-slate-400">bigquery.googleapis.com</span>
              </div>
              {overview.bigQueryDatasets.length === 0 ? (
                <div className="text-[11px] text-slate-400">0 BigQuery datasets found in project.</div>
              ) : (
                <div className="space-y-1">
                  {overview.bigQueryDatasets.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-lg bg-[#071127] px-2.5 py-1.5"
                    >
                      <span className="font-mono-num text-white">{d.datasetId}</span>
                      <span className="text-[10px] text-violet-300">{d.location}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {overview.recentLogs.length > 0 && (
            <div className="pb-subtile rounded-xl p-3.5 space-y-2 lg:col-span-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-white">
                  <Terminal className="h-3.5 w-3.5 text-amber-300" />
                  Cloud Logging Stream ({overview.recentLogs.length})
                </span>
                <span className="font-mono-num text-[10px] text-slate-400">logging.googleapis.com</span>
              </div>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {overview.recentLogs.map((l, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#071127] px-2.5 py-1.5"
                  >
                    <span className="truncate text-slate-200">{l.summary}</span>
                    <span className="font-mono-num shrink-0 text-[10px] text-sky-300">
                      {l.severity} · {l.timestamp.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Restricted API Scope Inventory */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span>Configured GCP Restricted APIs Matrix ({visibleApis.length})</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-sky-500 text-[#041024]'
                    : 'border border-sky-400/15 bg-[#08132c] text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4 max-h-48 overflow-y-auto pr-1">
          {visibleApis.map((apiItem) => (
            <div
              key={apiItem.serviceName}
              className="rounded-lg border border-sky-400/15 bg-[#08132c] px-2.5 py-2 text-[11px]"
            >
              <div className="font-semibold text-white truncate">{apiItem.label}</div>
              <div className="font-mono-num text-[10px] text-sky-300 truncate">{apiItem.serviceName}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
