import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Loader2,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Workflow,
  Globe,
  LogOut,
} from 'lucide-react';
import type {
  AiInsightReport,
  EcosystemState,
  GoogleAuthStatus,
  NavPage,
  WorkspaceSettings,
} from '../../types';
import { RevenueComparisonChart } from '../Charts';
import { GcpCloudPanel } from '../GcpCloudPanel';

interface AutomationViewProps {
  state: EcosystemState;
  onToggleCampaign: (id: number) => Promise<void>;
  onToggleRule: (key: string) => Promise<void>;
  onLaunchCampaign: () => void;
}

export const AutomationView: React.FC<AutomationViewProps> = ({
  state,
  onToggleCampaign,
  onToggleRule,
  onLaunchCampaign,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">
            Automation &amp; Campaign Orchestration
          </h1>
          <p className="text-xs text-slate-400">
            Control active omnichannel campaigns and real-time PlayBeat AI workflow triggers
          </p>
        </div>
        <button
          type="button"
          onClick={onLaunchCampaign}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-4 py-2 text-xs font-bold text-[#031a0d] hover:brightness-110 cursor-pointer whitespace-nowrap"
        >
          <Rocket className="h-3.5 w-3.5" />
          <span>Launch New Campaign</span>
        </button>
      </div>

      {/* Campaigns Table */}
      <div className="pb-card rounded-2xl p-4">
        <h2 className="font-heading text-sm font-bold text-white mb-3">Active &amp; Scheduled Campaigns</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sky-400/15 text-slate-400">
                <th className="py-2">Campaign Name</th>
                <th className="py-2">Sector / Region</th>
                <th className="py-2">Channel</th>
                <th className="py-2 text-right">Leads</th>
                <th className="py-2 text-right">Reply Rate</th>
                <th className="py-2 text-right">ROI</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-400/10">
              {state.campaigns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No active campaigns scheduled yet. Click Launch New Campaign above to create one.
                  </td>
                </tr>
              ) : (
                state.campaigns.map((c) => {
                  const running = c.status === 'Running';
                  return (
                    <tr key={c.id} className="hover:bg-white/5">
                      <td className="py-3 font-semibold text-white">{c.name}</td>
                      <td className="py-3 text-slate-300">
                        {c.industry} · {c.region}
                      </td>
                      <td className="py-3 text-sky-300">{c.channel}</td>
                      <td className="font-mono-num py-3 text-right text-slate-200">
                        {c.leads.toLocaleString()}
                      </td>
                      <td className="font-mono-num py-3 text-right text-emerald-400">{c.replyRate}%</td>
                      <td className="font-mono-num py-3 text-right font-bold text-emerald-300">
                        {c.roiPct}%
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                            running
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onToggleCampaign(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/25 bg-[#08132c] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-sky-500/20 cursor-pointer"
                        >
                          {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                          <span>{running ? 'Pause' : 'Resume'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Automation Rules */}
      <div className="pb-card rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Workflow className="h-4 w-4 text-sky-400" />
          <h2 className="font-heading text-sm font-bold text-white">Event-Driven AI Workflow Rules</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {state.automationRules.map((rule) => (
            <div
              key={rule.key}
              className="pb-subtile rounded-xl p-4 flex items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">{rule.name}</span>
                  <span className="font-mono-num rounded bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-300">
                    {rule.runsToday} runs today
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{rule.description}</p>
                <div className="mt-2 font-mono-num text-[11px] text-slate-400">
                  Trigger: {rule.trigger}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onToggleRule(rule.key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  rule.enabled
                    ? 'bg-emerald-500 text-[#031a0d] shadow-[0_0_12px_rgba(16,185,129,0.35)]'
                    : 'border border-slate-600 bg-slate-800 text-slate-300'
                }`}
              >
                {rule.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface AnalyticsReportsViewProps {
  state: EcosystemState;
  aiReport: AiInsightReport | null;
  aiLoading: boolean;
  onRunAiBrief: () => Promise<void>;
  onNavigate: (page: NavPage) => void;
}

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({
  state,
  aiReport,
  aiLoading,
  onRunAiBrief,
  onNavigate,
}) => {
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const points = state.revenueSeries[timeframe];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-white">
            Analytics &amp; AI Executive Reports
          </h1>
          <p className="text-xs text-slate-400">
            Financial performance, lead velocity, and live Gemini executive intelligence
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-sky-400/20 bg-[#08132c] p-1 text-xs">
            {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`rounded-lg px-3 py-1.5 font-semibold capitalize cursor-pointer ${
                  timeframe === tf ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onRunAiBrief}
            disabled={aiLoading}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-4 py-2 text-xs font-bold text-white hover:brightness-110 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>{aiLoading ? 'Analyzing...' : 'Generate Live AI Report'}</span>
          </button>
        </div>
      </div>

      {/* Live AI Executive Intelligence Panel */}
      <div className="pb-card-violet rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-sky-300" />
            <h2 className="font-heading text-base font-bold text-white">
              PlayBeat AI Executive Intelligence
            </h2>
          </div>
          {aiReport && (
            <span className="font-mono-num text-[11px] text-sky-300">
              Synthesized {new Date(aiReport.generatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        {aiReport ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-100">{aiReport.summary}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-xs text-slate-400">AI Lead Quality Index</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-emerald-400">
                  {Math.round(aiReport.leadQualityPct)}%
                </div>
              </div>
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-xs text-slate-400">Blended Campaign ROI</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-sky-300">
                  {Math.round(aiReport.campaignRoiPct)}%
                </div>
              </div>
              <div className="pb-subtile rounded-xl p-3">
                <div className="text-xs text-slate-400">Projected Quarterly Growth</div>
                <div className="font-mono-num mt-1 text-xl font-bold text-violet-300">
                  +{Math.round(aiReport.projectedGrowthPct)}%
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {aiReport.recommendations.map((rec, idx) => (
                <div key={idx} className="pb-subtile rounded-xl p-3.5 flex flex-col justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">{rec.title}</div>
                    <p className="mt-1 text-[11px] text-slate-300">{rec.impact}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const m = rec.module.toLowerCase();
                      if (m.includes('whatsapp')) onNavigate('whatsapp');
                      else if (m.includes('wallet')) onNavigate('wallet');
                      else if (m.includes('trade')) onNavigate('trade');
                      else if (m.includes('crm')) onNavigate('crm');
                      else if (m.includes('auto')) onNavigate('automation');
                      else onNavigate('leadpulse');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    <span>Open {rec.module}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-sky-400/20 bg-[#08132d]/70 p-4">
            <div className="text-xs text-slate-300">
              Click <strong className="text-white">Generate Live AI Report</strong> to evaluate current
              treasury balances, campaign reply rates, CRM deal velocity, and infrastructure SLA.
            </div>
            <button
              type="button"
              onClick={onRunAiBrief}
              disabled={aiLoading}
              className="shrink-0 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-[#041024] hover:brightness-110 cursor-pointer"
            >
              Run Analysis Now
            </button>
          </div>
        )}
      </div>

      {/* Revenue vs Ops Chart */}
      <div className="pb-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-heading text-sm font-bold text-white capitalize">
            {timeframe} Revenue vs Operating Spend
          </h2>
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" /> Revenue
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-violet-400" /> Operations Cost
            </span>
          </div>
        </div>
        <RevenueComparisonChart points={points} />
      </div>
    </div>
  );
};

interface SecurityAccessViewProps {
  state: EcosystemState;
  googleAuth: GoogleAuthStatus | null;
  authBusy: boolean;
  onConnectGoogle: (scopeMode?: 'identity' | 'gcp') => void;
  onDisconnectGoogle: () => Promise<void>;
  onRevokeSession: (id: string) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export const SecurityAccessView: React.FC<SecurityAccessViewProps> = ({
  state,
  googleAuth,
  authBusy,
  onConnectGoogle,
  onDisconnectGoogle,
  onRevokeSession,
  onNotify,
}) => {
  const callbackPreview =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-xl font-bold text-white">Security, RBAC &amp; Access Control</h1>
        <p className="text-xs text-slate-400">
          Google OAuth 2.0 SSO, Google Cloud Platform telemetry, active session governance, RBAC &amp; audit log
        </p>
      </div>

      {/* Google OAuth 2.0 Enterprise SSO Card */}
      <div className="pb-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-sm font-bold text-white">Google OAuth 2.0 Identity</h2>
              {googleAuth?.connected ? (
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                  Verified: {googleAuth.user?.email || 'Connected'}
                </span>
              ) : (
                <span className="rounded-md bg-slate-700/70 px-2 py-0.5 text-[10.5px] font-semibold text-slate-300">
                  Not Connected
                </span>
              )}
            </div>
            <p className="mt-1 font-mono-num text-[11px] text-slate-400">
              Authorized Redirect URI: <span className="text-sky-300">{callbackPreview}</span> · Alt: https://playbeat.digital/api/callbacl
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {googleAuth?.connected ? (
            <button
              type="button"
              onClick={() => void onDisconnectGoogle()}
              disabled={authBusy}
              className="flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Disconnect Google SSO</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onConnectGoogle('identity')}
              disabled={authBusy}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-2 text-xs font-extrabold text-[#041024] hover:brightness-110 cursor-pointer disabled:opacity-50"
            >
              {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
              <span>{authBusy ? 'Connecting...' : 'Connect with Google'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Google Cloud Platform Panel */}
      <GcpCloudPanel
        googleAuth={googleAuth}
        authBusy={authBusy}
        onConnectGoogle={onConnectGoogle}
        onNotify={onNotify}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Active Sessions */}
        <div className="pb-card rounded-2xl p-4 xl:col-span-6">
          <div className="flex items-center gap-2 mb-3">
            <KeyRound className="h-4 w-4 text-sky-400" />
            <h2 className="font-heading text-sm font-bold text-white">Active Executive Sessions</h2>
          </div>
          <div className="space-y-2.5">
            {state.sessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sky-400/15 p-4 text-center text-xs text-slate-400">
                No extra remote sessions stored. Connect with Google OAuth 2.0 above to manage identity sessions.
              </div>
            ) : (
              state.sessions.map((ses) => (
                <div
                  key={ses.id}
                  className="pb-subtile rounded-xl p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-white flex items-center gap-2">
                      <span>{ses.device}</span>
                      {ses.current && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="font-mono-num mt-1 text-[11px] text-slate-400">
                      {ses.location} · IP {ses.ip} · {ses.lastActive}
                    </div>
                  </div>
                  {!ses.current && (
                    <button
                      type="button"
                      onClick={() => onRevokeSession(ses.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/25 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* RBAC Matrix */}
        <div className="pb-card rounded-2xl p-4 xl:col-span-6">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h2 className="font-heading text-sm font-bold text-white">Enterprise Role Permissions (RBAC)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sky-400/15 text-slate-400">
                  <th className="py-2">Role</th>
                  <th className="py-2">Treasury &amp; Exchange</th>
                  <th className="py-2">LeadPulse &amp; CRM</th>
                  <th className="py-2">Security</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-400/10">
                <tr>
                  <td className="py-2.5 font-bold text-white">Super Admin</td>
                  <td className="py-2.5 text-emerald-300">Full Execution</td>
                  <td className="py-2.5 text-emerald-300">Full CRUD</td>
                  <td className="py-2.5 text-emerald-300">Owner / Audit</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-semibold text-slate-200">Finance Manager</td>
                  <td className="py-2.5 text-sky-300">Approve &amp; Reconcile</td>
                  <td className="py-2.5 text-slate-400">Read Only</td>
                  <td className="py-2.5 text-slate-400">AML Reports</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-semibold text-slate-200">Growth Operator</td>
                  <td className="py-2.5 text-slate-400">None</td>
                  <td className="py-2.5 text-emerald-300">Campaigns &amp; WA</td>
                  <td className="py-2.5 text-slate-400">Standard 2FA</td>
                </tr>
                <tr>
                  <td className="py-2.5 font-semibold text-slate-200">Compliance Auditor</td>
                  <td className="py-2.5 text-slate-300">Ledger Read Only</td>
                  <td className="py-2.5 text-slate-300">Export Logs</td>
                  <td className="py-2.5 text-sky-300">Full Audit Trail</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="pb-card rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-amber-300" />
          <h2 className="font-heading text-sm font-bold text-white">Live Security &amp; Operations Audit Trail</h2>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sky-400/15 text-slate-400">
                <th className="py-2">Event ID</th>
                <th className="py-2">Timestamp</th>
                <th className="py-2">Actor</th>
                <th className="py-2">Action</th>
                <th className="py-2">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-400/10">
              {state.audits.map((a) => (
                <tr key={a.id} className="hover:bg-white/5">
                  <td className="font-mono-num py-2.5 font-semibold text-sky-300">{a.id}</td>
                  <td className="font-mono-num py-2.5 text-slate-400">{a.time}</td>
                  <td className="py-2.5 font-semibold text-white">{a.actor}</td>
                  <td className="py-2.5 text-slate-200">{a.action}</td>
                  <td className="font-mono-num py-2.5 text-slate-400">{a.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface SettingsViewProps {
  state: EcosystemState;
  onSaveSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  onRequestReset: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onSaveSettings,
  onRequestReset,
}) => {
  const [organization, setOrganization] = useState(state.settings.organization);
  const [domain, setDomain] = useState(state.settings.domain);
  const [baseCurrency, setBaseCurrency] = useState(state.settings.baseCurrency);
  const [twoFactorRequired, setTwoFactorRequired] = useState(state.settings.twoFactorRequired);
  const [amlAutoScreening, setAmlAutoScreening] = useState(state.settings.amlAutoScreening);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        organization,
        domain,
        baseCurrency,
        twoFactorRequired,
        amlAutoScreening,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="font-heading text-xl font-bold text-white">Workspace &amp; Platform Settings</h1>
        <p className="text-xs text-slate-400">
          Organization identity, currency configuration, and compliance guardrails
        </p>
      </div>

      <form onSubmit={handleSave} className="pb-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-sky-400/15 pb-3">
          <SettingsIcon className="h-4 w-4 text-sky-400" />
          <h2 className="font-heading text-sm font-bold text-white">Organization Profile</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Legal Entity Name</label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3.5 py-2.5 text-white focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Primary Workspace Domain</label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3.5 py-2.5 text-white focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Reporting Base Currency</label>
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value as WorkspaceSettings['baseCurrency'])}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3.5 py-2.5 text-white focus:border-sky-400 focus:outline-none"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="PKR">PKR (₨)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
          <label className="pb-subtile flex items-center justify-between rounded-xl p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-white">Hardware 2FA Enforcement</div>
              <div className="text-[11px] text-slate-400">Require MFA for all Treasury withdrawals</div>
            </div>
            <input
              type="checkbox"
              checked={twoFactorRequired}
              onChange={(e) => setTwoFactorRequired(e.target.checked)}
              className="h-4 w-4 accent-sky-400"
            />
          </label>
          <label className="pb-subtile flex items-center justify-between rounded-xl p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-white">Automated AML Screening</div>
              <div className="text-[11px] text-slate-400">Continuous counterparty sanctions check</div>
            </div>
            <input
              type="checkbox"
              checked={amlAutoScreening}
              onChange={(e) => setAmlAutoScreening(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-sky-400/15">
          <button
            type="button"
            onClick={onRequestReset}
            className="flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Local Cache &amp; Re-Sync Cloudflare</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 text-xs font-extrabold text-[#041024] hover:brightness-110 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

const HELP_ARTICLES = [
  {
    q: 'How are CRM leads, quotes, and outreach synced from Cloudflare?',
    a: 'LeadPulse21 and CRM query your Cloudflare D1 databases (playbeat-sales-agent and playbeat-crm) live via Cloudflare API v4 and filter out automated probe/test records.',
    tag: 'Cloudflare CRM',
  },
  {
    q: 'How are Treasury & Wallet balances verified?',
    a: 'Wallet & Payments reads your official TRON TRC-20 address, D1 on-chain payment checks, bank/e-wallet instructions, and verified KV storefront orders, paired with Coinbase spot quotes and Polar.sh checkout.',
    tag: 'Finance',
  },
  {
    q: 'How does WhatsApp Business Hub track gateway status?',
    a: 'WhatsApp Hub inspects Conversation, Message, PhoneNumber, and Integration tables in playbeat-crm D1 alongside pb:meta:config:v1 and pb:admin:channels:v1 in playbeat-digital-kv.',
    tag: 'WhatsApp',
  },
  {
    q: 'What does PlayBeat AI analyze in Executive Reports?',
    a: 'PlayBeat AI evaluates live synced Cloudflare CRM leads, quote values, Treasury liquidity, and campaign metrics to generate actionable executive recommendations.',
    tag: 'AI Engine',
  },
];

export const HelpSupportView: React.FC = () => {
  const [filter, setFilter] = useState('');
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return HELP_ARTICLES;
    return HELP_ARTICLES.filter(
      (item) =>
        item.q.toLowerCase().includes(q) ||
        item.a.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q)
    );
  }, [filter]);

  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h1 className="font-heading text-xl font-bold text-white">Help &amp; Enterprise Support</h1>
        <p className="text-xs text-slate-400">
          PLAYBEAT DIGITAL (PRIVATE) LIMITED · Architecture guides &amp; 24/7 global SLA documentation
        </p>
      </div>

      <div className="pb-card rounded-2xl p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search platform guides, exchange settlements, or LeadPulse docs..."
            className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filtered.map((art, i) => (
          <div key={i} className="pb-card rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                <BookOpen className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                {art.q}
              </span>
              <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 shrink-0">
                {art.tag}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">{art.a}</p>
          </div>
        ))}
      </div>

      <div className="pb-card rounded-2xl p-4 flex items-center gap-3 text-xs text-slate-300">
        <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0" />
        <span>
          Enterprise Operations Desk: PLAYBEAT DIGITAL (PRIVATE) LIMITED · Cloudflare Edge (playbeat.digital), Polar.sh Billing &amp; Google Cloud AI.
        </span>
      </div>
    </div>
  );
};
