import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  Database,
  Globe,
  HardDriveUpload,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import type { CloudflareOverview } from '../types';

interface CloudflareEdgePanelProps {
  domain: string;
  onNotify: (kind: 'success' | 'error', text: string) => void;
  onRefreshState: () => Promise<void>;
}

export const CloudflareEdgePanel: React.FC<CloudflareEdgePanelProps> = ({
  domain,
  onNotify,
  onRefreshState,
}) => {
  const [overview, setOverview] = useState<CloudflareOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [dnsType, setDnsType] = useState('A');
  const [dnsName, setDnsName] = useState('@');
  const [dnsContent, setDnsContent] = useState('');
  const [dnsProxied, setDnsProxied] = useState(true);

  const [newBucket, setNewBucket] = useState('playbeat-digital-assets');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getCloudflareOverview(domain);
      setOverview(data);
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to inspect Cloudflare status.');
    } finally {
      setLoading(false);
    }
  }, [domain, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleEnsureZone = async () => {
    setBusyAction('zone');
    try {
      const res = await api.ensureCloudflareZone(domain || 'playbeat.digital');
      setOverview(res.overview);
      await onRefreshState();
      onNotify('success', `Cloudflare zone ${res.zone.name} connected (${res.zone.status}).`);
    } catch (err: any) {
      onNotify('error', err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePurgeCache = async () => {
    if (!overview?.zone) return;
    setBusyAction('purge');
    try {
      await api.purgeCloudflareCache(overview.zone.id);
      await onRefreshState();
      onNotify('success', `Purged Cloudflare edge cache for ${overview.zone.name}.`);
    } catch (err: any) {
      onNotify('error', err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddDns = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview?.zone || !dnsContent.trim()) return;
    setBusyAction('dns');
    try {
      await api.createCloudflareDns({
        zoneId: overview.zone.id,
        type: dnsType,
        name: dnsName.trim() || '@',
        content: dnsContent.trim(),
        proxied: dnsProxied,
      });
      setDnsContent('');
      await Promise.all([loadOverview(), onRefreshState()]);
      onNotify('success', `DNS ${dnsType} record created on ${overview.zone.name}.`);
    } catch (err: any) {
      onNotify('error', err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteDns = async (recordId: string) => {
    if (!overview?.zone) return;
    setBusyAction(recordId);
    try {
      await api.deleteCloudflareDns(overview.zone.id, recordId);
      await Promise.all([loadOverview(), onRefreshState()]);
      onNotify('success', 'DNS record removed.');
    } catch (err: any) {
      onNotify('error', err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBucket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBucket.trim()) return;
    setBusyAction('bucket');
    try {
      await api.createR2Bucket(newBucket.trim());
      await Promise.all([loadOverview(), onRefreshState()]);
      onNotify('success', `Provisioned R2 bucket "${newBucket.trim().toLowerCase()}".`);
    } catch (err: any) {
      onNotify('error', err.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSnapshotToR2 = async () => {
    const bucket = overview?.activeBucket || newBucket;
    setBusyAction('snapshot');
    try {
      const res = await api.snapshotToR2(bucket);
      await Promise.all([loadOverview(), onRefreshState()]);
      onNotify('success', `Snapshot archived to r2://${res.bucket}/${res.key}`);
    } catch (err: any) {
      onNotify('error', err.message);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Cloudflare Domain & Edge Header */}
      <div className="pb-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/15 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-base font-bold text-white">
                  Cloudflare Edge &amp; R2 Storage ({overview?.domain || domain})
                </h2>
                {overview?.tokenVerified ? (
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                    Token Active
                  </span>
                ) : (
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300">
                    Awaiting Secrets
                  </span>
                )}
              </div>
              <p className="font-mono-num text-[11px] text-slate-400">
                Account: {overview?.accountIdMasked || 'Not configured'} · R2 Endpoint:{' '}
                {overview?.r2EndpointHost || 'Configure CLOUDFLARE_R2_ENDPOINT in Settings > Secrets'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-[#08132c] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-sky-500/15 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync Edge</span>
            </button>
            <button
              type="button"
              onClick={handleEnsureZone}
              disabled={busyAction !== null || !overview?.apiConfigured}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3.5 py-2 text-xs font-extrabold text-[#1c1002] hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {busyAction === 'zone' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Globe className="h-3.5 w-3.5" />
              )}
              <span>{overview?.zone ? `Refresh ${overview.zone.name}` : `Obtain ${domain}`}</span>
            </button>
            {overview?.zone && (
              <button
                type="button"
                onClick={handlePurgeCache}
                disabled={busyAction !== null}
                className="flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 text-sky-400" />
                <span>Purge Cache</span>
              </button>
            )}
          </div>
        </div>

        {!overview?.apiConfigured && (
          <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-100">
            Configure <code className="font-mono-num text-amber-300">CLOUDFLARE_API_TOKEN</code>,{' '}
            <code className="font-mono-num text-amber-300">CLOUDFLARE_ACCOUNT_ID</code>,{' '}
            <code className="font-mono-num text-amber-300">CLOUDFLARE_R2_ACCESS_KEY_ID</code>,{' '}
            <code className="font-mono-num text-amber-300">CLOUDFLARE_R2_SECRET_ACCESS_KEY</code>, and{' '}
            <code className="font-mono-num text-amber-300">CLOUDFLARE_R2_ENDPOINT</code> in{' '}
            <strong>Settings &gt; Secrets</strong> to activate live Cloudflare DNS provisioning and R2 backups.
          </div>
        )}

        {overview?.error && (
          <div className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            {overview.error}
          </div>
        )}

        {/* Zone Summary Grid */}
        {overview?.zone && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
            <div className="pb-subtile rounded-xl p-3">
              <div className="text-slate-400">Zone Domain</div>
              <div className="mt-1 font-bold text-white">{overview.zone.name}</div>
              <div className="font-mono-num mt-0.5 text-[10.5px] text-sky-300 truncate">
                ID: {overview.zone.id}
              </div>
            </div>
            <div className="pb-subtile rounded-xl p-3">
              <div className="text-slate-400">Zone Status</div>
              <div className="mt-1 font-bold capitalize text-emerald-400">
                {overview.zone.status}
              </div>
              <div className="text-[10.5px] text-slate-400">{overview.zone.planName}</div>
            </div>
            <div className="pb-subtile rounded-xl p-3">
              <div className="text-slate-400">Edge SSL/TLS</div>
              <div className="mt-1 flex items-center gap-1.5 font-bold capitalize text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>{overview.sslMode}</span>
              </div>
              <div className="text-[10.5px] text-slate-400">TLS 1.3 · Edge Proxy</div>
            </div>
            <div className="pb-subtile rounded-xl p-3">
              <div className="text-slate-400">Assigned Nameservers</div>
              <div className="font-mono-num mt-1 space-y-0.5 text-[11px] text-slate-200">
                {overview.zone.nameServers.length > 0 ? (
                  overview.zone.nameServers.map((ns) => <div key={ns}>{ns}</div>)
                ) : (
                  <div>Managed by Cloudflare</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DNS Records + R2 Object Storage */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* DNS Manager */}
        <div className="pb-card rounded-2xl p-4 xl:col-span-7">
          <h3 className="font-heading text-sm font-bold text-white mb-3">
            DNS Records ({overview?.dnsRecords.length || 0})
          </h3>

          {overview?.zone && (
            <form onSubmit={handleAddDns} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-12 text-xs">
              <select
                value={dnsType}
                onChange={(e) => setDnsType(e.target.value)}
                className="sm:col-span-2 rounded-xl border border-sky-400/20 bg-[#08132c] px-2.5 py-2 text-white font-semibold"
              >
                {['A', 'CNAME', 'TXT', 'MX', 'AAAA'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                value={dnsName}
                onChange={(e) => setDnsName(e.target.value)}
                placeholder="Name (@ or sub)"
                className="sm:col-span-3 rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
              />
              <input
                value={dnsContent}
                onChange={(e) => setDnsContent(e.target.value)}
                placeholder="Target IP or hostname"
                className="sm:col-span-4 rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
              />
              <label className="sm:col-span-1 flex items-center justify-center gap-1 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={dnsProxied}
                  onChange={(e) => setDnsProxied(e.target.checked)}
                  className="accent-amber-400"
                />
                <span>CDN</span>
              </label>
              <button
                type="submit"
                disabled={busyAction !== null || !dnsContent.trim()}
                className="sm:col-span-2 flex items-center justify-center gap-1 rounded-xl bg-sky-500 px-3 py-2 font-bold text-[#041024] disabled:opacity-45 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>
          )}

          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sky-400/15 text-slate-400">
                  <th className="py-2">Type</th>
                  <th className="py-2">Name</th>
                  <th className="py-2">Content</th>
                  <th className="py-2">Proxy</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/10">
                {(overview?.dnsRecords || []).map((rec) => (
                  <tr key={rec.id} className="hover:bg-white/5">
                    <td className="font-mono-num py-2 font-bold text-sky-300">{rec.type}</td>
                    <td className="py-2 text-white">{rec.name}</td>
                    <td className="font-mono-num py-2 text-slate-300 truncate max-w-[180px]">
                      {rec.content}
                    </td>
                    <td className="py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          rec.proxied
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-700/60 text-slate-300'
                        }`}
                      >
                        {rec.proxied ? 'Proxied' : 'DNS Only'}
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteDns(rec.id)}
                        disabled={busyAction !== null}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                        aria-label="Delete DNS record"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {(overview?.dnsRecords || []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      {overview?.zone
                        ? 'No DNS records found yet.'
                        : `Click "Obtain ${domain}" above once secrets are configured to inspect DNS records.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* R2 Object Storage Explorer */}
        <div className="pb-card rounded-2xl p-4 xl:col-span-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-amber-300" />
                <h3 className="font-heading text-sm font-bold text-white">Cloudflare R2 Storage</h3>
              </div>
              <button
                type="button"
                onClick={handleSnapshotToR2}
                disabled={busyAction !== null || !overview?.r2Configured}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-3 py-1.5 text-[11px] font-bold text-[#031a0d] disabled:opacity-45 cursor-pointer"
              >
                <HardDriveUpload className="h-3.5 w-3.5" />
                <span>Backup Snapshot to R2</span>
              </button>
            </div>

            <form onSubmit={handleCreateBucket} className="flex gap-2 text-xs mb-3">
              <input
                value={newBucket}
                onChange={(e) => setNewBucket(e.target.value)}
                placeholder="R2 bucket name"
                className="flex-1 rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white font-mono-num"
              />
              <button
                type="submit"
                disabled={busyAction !== null || !overview?.apiConfigured}
                className="rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 py-2 font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 cursor-pointer"
              >
                Create Bucket
              </button>
            </form>

            {overview && overview.r2Buckets.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {overview.r2Buckets.map((b) => (
                  <span
                    key={b.name}
                    className="font-mono-num rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200"
                  >
                    r2://{b.name}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {(overview?.r2Objects || []).map((obj) => (
                <div
                  key={obj.key}
                  className="pb-subtile flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                >
                  <span className="font-mono-num truncate text-white pr-2">{obj.key}</span>
                  <span className="font-mono-num shrink-0 text-[11px] text-slate-400">
                    {(obj.size / 1024).toFixed(1)} KB
                  </span>
                </div>
              ))}
              {(overview?.r2Objects || []).length === 0 && (
                <div className="rounded-xl border border-dashed border-sky-400/15 p-4 text-center text-[11px] text-slate-400">
                  No objects listed in bucket yet. Create bucket and archive a live snapshot.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
