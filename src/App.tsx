import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import {
  CampaignModal,
  ConfirmModal,
  ConvertPointsModal,
  EcosystemModal,
  LeadFormModal,
  TradeModal,
  WalletTxModal,
} from './components/Modals';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import {
  AnalyticsReportsView,
  AutomationView,
  HelpSupportView,
  SecurityAccessView,
  SettingsView,
} from './components/views/AutomationAnalyticsSecurityViews';
import { BusinessIntelligenceView, TradeExchangeView } from './components/views/ExchangeAndBiViews';
import { LeadPulseView, WhatsAppHubView } from './components/views/LeadAndWhatsAppViews';
import {
  CrmCustomersView,
  PointsRewardsView,
  WalletPaymentsView,
} from './components/views/WalletRewardsCrmViews';
import { StorefrontCommerceView } from './components/views/StorefrontCommerceView';
import { INITIAL_MARKETS } from './data/markets';
import { api } from './lib/api';
import type {
  AiInsightReport,
  CloudflareEcosystemData,
  EcosystemState,
  GoogleAuthStatus,
  Lead,
  LeadStage,
  MarketAsset,
  NavPage,
  TradeAssetSymbol,
  WorkspaceSettings,
} from './types';

interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export default function App() {
  const [state, setState] = useState<EcosystemState | null>(null);
  const [cfEcosystem, setCfEcosystem] = useState<CloudflareEcosystemData | null>(null);
  const [cfSyncing, setCfSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [systemOnline, setSystemOnline] = useState(true);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [markets, setMarkets] = useState<Record<TradeAssetSymbol, MarketAsset>>(INITIAL_MARKETS);
  const [selectedSymbol, setSelectedSymbol] = useState<TradeAssetSymbol>('BTC');

  const [aiReport, setAiReport] = useState<AiInsightReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [scoringLeadId, setScoringLeadId] = useState<number | null>(null);
  const [googleAuth, setGoogleAuth] = useState<GoogleAuthStatus | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Modal states
  const [tradeModal, setTradeModal] = useState<{ side: 'buy' | 'sell'; symbol: TradeAssetSymbol } | null>(null);
  const [walletModal, setWalletModal] = useState<'deposit' | 'withdraw' | 'transfer' | null>(null);
  const [leadModal, setLeadModal] = useState<{ open: boolean; editing: Lead | null }>({
    open: false,
    editing: null,
  });
  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [ecosystemModalOpen, setEcosystemModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const applyLiveQuotes = useCallback((quotes: Record<TradeAssetSymbol, number> | undefined) => {
    if (!quotes) return;
    setMarkets((prev) => {
      const next = { ...prev };
      (Object.keys(next) as TradeAssetSymbol[]).forEach((sym) => {
        const livePrice = quotes[sym];
        if (!Number.isFinite(livePrice) || livePrice <= 0) return;
        const item = next[sym];
        const prevHist = item.history;
        const nextHist =
          prevHist.length > 0 && prevHist[prevHist.length - 1] === livePrice
            ? prevHist
            : [...prevHist.slice(-19), livePrice];
        const basePrice = nextHist[0] || livePrice;
        const pct = basePrice > 0 ? Number((((livePrice - basePrice) / basePrice) * 100).toFixed(2)) : 0;
        next[sym] = {
          ...item,
          price: livePrice,
          change24h: pct,
          high24h: item.high24h > 0 ? Math.max(item.high24h, livePrice) : livePrice,
          low24h: item.low24h > 0 ? Math.min(item.low24h, livePrice) : livePrice,
          history: nextHist,
        };
      });
      return next;
    });
  }, []);

  const refreshAllState = useCallback(async () => {
    const [data, auth, eco] = await Promise.all([
      api.getState(),
      api.getGoogleAuthStatus().catch(() => null),
      api.getCloudflareEcosystem().catch(() => null),
    ]);
    setState(data);
    if (auth) setGoogleAuth(auth);
    if (eco) setCfEcosystem(eco);
  }, []);

  const handleSyncCloudflare = useCallback(async () => {
    setCfSyncing(true);
    try {
      const res = await api.syncCloudflareEcosystem();
      setState(res.state);
      setCfEcosystem(res.ecosystem);
      notify(
        res.ecosystem.configured ? 'success' : 'error',
        res.ecosystem.configured
          ? `Synced ${res.ecosystem.crm.leads.length} leads, ${res.ecosystem.wallets.rails.length} wallet rails, and ${res.ecosystem.zones.length} zones from Cloudflare.`
          : 'Configure CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in Settings > Secrets to sync live Cloudflare D1 & KV.'
      );
    } catch (err: any) {
      notify('error', err?.message || 'Cloudflare sync failed.');
    } finally {
      setCfSyncing(false);
    }
  }, [notify]);

  // Load persisted backend state + Cloudflare D1/KV + Coinbase spot prices
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [data, health, auth, eco, liveMarkets] = await Promise.all([
          api.getState(),
          api.getHealth(),
          api.getGoogleAuthStatus().catch(() => null),
          api.getCloudflareEcosystem().catch(() => null),
          api.getLiveMarkets().catch(() => null),
        ]);
        if (mounted) {
          setState(data);
          setSystemOnline(health.ok);
          if (auth) setGoogleAuth(auth);
          if (eco) setCfEcosystem(eco);
          if (liveMarkets?.quotes) applyLiveQuotes(liveMarkets.quotes);
        }
      } catch (err: any) {
        if (mounted) {
          setSystemOnline(false);
          notify('error', err?.message || 'Unable to connect to PlayBeat backend.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [notify, applyLiveQuotes]);

  // Listen for OAuth popup same-origin completion
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        popupRef.current = null;
        setAuthBusy(false);
        await refreshAllState();
        notify('success', 'Google OAuth identity verified and connected.');
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        popupRef.current = null;
        setAuthBusy(false);
        notify('error', event.data?.error || 'Google OAuth sign-in failed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [notify, refreshAllState]);

  const handleConnectGoogle = async (scopeMode: 'identity' | 'gcp' = 'identity') => {
    setAuthBusy(true);
    try {
      const { url } = await api.getGoogleAuthUrl(scopeMode);
      const win = window.open(url, 'oauth_popup', 'width=600,height=700');
      if (!win) {
        setAuthBusy(false);
        notify('error', 'Popup was blocked by browser. Please allow popups for PlayBeat.');
        return;
      }
      popupRef.current = win;
      const poll = setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          clearInterval(poll);
          popupRef.current = null;
          setAuthBusy(false);
          void refreshAllState();
        }
      }, 600);
    } catch (err: any) {
      setAuthBusy(false);
      notify('error', err?.message || 'Unable to initiate Google OAuth.');
    }
  };

  const handleDisconnectGoogle = async () => {
    setAuthBusy(true);
    try {
      await api.logoutGoogleAuth();
      await refreshAllState();
      notify('success', 'Disconnected Google OAuth session.');
    } catch (err: any) {
      notify('error', err?.message || 'Unable to disconnect Google session.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Poll verified Coinbase spot market feed (no Math.random simulation)
  useEffect(() => {
    const timer = setInterval(() => {
      void api
        .getLiveMarkets()
        .then((res) => {
          if (res?.quotes) applyLiveQuotes(res.quotes);
        })
        .catch(() => {});
    }, 30_000);
    return () => clearInterval(timer);
  }, [applyLiveQuotes]);

  // Action handlers
  const handleWalletTx = async (
    kind: 'deposit' | 'withdraw' | 'transfer',
    amount: number,
    destination: string
  ) => {
    try {
      const updated = await api.walletTransaction({ kind, amount, destination });
      setState(updated);
      notify('success', `${kind.toUpperCase()} of $${amount.toLocaleString()} USD settled.`);
    } catch (err: any) {
      notify('error', err.message);
      throw err;
    }
  };

  const handleTrade = async (
    side: 'buy' | 'sell',
    symbol: TradeAssetSymbol,
    quantity: number,
    unitPrice: number
  ) => {
    try {
      const updated = await api.executeTrade({ side, symbol, quantity, unitPrice });
      setState(updated);
      notify('success', `${side.toUpperCase()} ${quantity.toFixed(4)} ${symbol} executed.`);
    } catch (err: any) {
      notify('error', err.message);
      throw err;
    }
  };

  const handleSaveLead = async (payload: Partial<Lead>, existingId?: number) => {
    try {
      if (existingId) {
        const updated = await api.updateLead(existingId, payload);
        setState(updated);
        notify('success', `Updated lead ${payload.name}.`);
      } else {
        const res = await api.createLead(payload);
        setState(res.state);
        notify('success', `Added ${res.lead.name} to LeadPulse21 & CRM.`);
      }
    } catch (err: any) {
      notify('error', err.message);
      throw err;
    }
  };

  const handleStageChange = async (id: number, stage: LeadStage) => {
    try {
      const updated = await api.updateLead(id, { stage });
      setState(updated);
      notify('success', `Moved lead to ${stage}.`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteLead = (lead: Lead) => {
    setConfirmState({
      title: 'Delete Lead Record',
      message: `Remove ${lead.name} (${lead.company}) from LeadPulse21 and CRM pipeline?`,
      confirmLabel: 'Delete Lead',
      onConfirm: async () => {
        const updated = await api.deleteLead(lead.id);
        setState(updated);
        notify('success', `Removed ${lead.name}.`);
      },
    });
  };

  const handleEnrichAll = async () => {
    try {
      const res = await api.enrichAllLeads();
      setState(res.state);
      notify(
        'success',
        res.updatedCount > 0
          ? `Waterfall enriched ${res.updatedCount} lead records.`
          : 'All leads are already 100% enriched.'
      );
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleAiScoreLead = async (id: number) => {
    setScoringLeadId(id);
    try {
      const res = await api.scoreLeadWithAi(id);
      setState(res.state);
      notify('success', `AI Score updated to ${res.score}/100: ${res.rationale}`);
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setScoringLeadId(null);
    }
  };

  const handleLaunchCampaign = async (payload: {
    name: string;
    industry: string;
    region: string;
    channel: 'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp';
  }) => {
    try {
      const updated = await api.createCampaign(payload);
      setState(updated);
      notify('success', `Campaign "${payload.name}" is now live in ${payload.region}.`);
    } catch (err: any) {
      notify('error', err.message);
      throw err;
    }
  };

  const handleToggleCampaign = async (id: number) => {
    try {
      const updated = await api.toggleCampaign(id);
      setState(updated);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSelectChat = async (chatId: number) => {
    try {
      const updated = await api.setActiveChat(chatId);
      setState(updated);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSendWhatsApp = async (chatId: number, text: string) => {
    try {
      const updated = await api.sendWhatsApp(chatId, text);
      setState(updated);
    } catch (err: any) {
      notify('error', err.message);
      throw err;
    }
  };

  const handleDraftAiReply = async (chatId: number) => {
    try {
      const res = await api.draftWhatsAppReply(chatId);
      notify('success', 'Drafted WhatsApp reply with PlayBeat AI.');
      return res.reply;
    } catch (err: any) {
      notify('error', err.message);
      return '';
    }
  };

  const handleEarnPoints = async (points: number, reason: string) => {
    try {
      const updated = await api.pointsAction({ action: 'earn', points, reason });
      setState(updated);
      notify('success', `Credited +${points} points: ${reason}`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleConvertPoints = async (pts: number) => {
    try {
      const updated = await api.pointsAction({ action: 'convert', points: pts });
      setState(updated);
      notify('success', `Converted ${pts.toLocaleString()} pts into $${(pts / 100).toFixed(2)} USD.`);
    } catch (err: any) {
      notify('error', err.message);
      throw err;
    }
  };

  const handleToggleRule = async (key: string) => {
    try {
      const updated = await api.toggleAutomation(key);
      setState(updated);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleRevokeSession = (id: string) => {
    setConfirmState({
      title: 'Revoke Executive Session',
      message: 'Immediately terminate this remote session token and log the revocation in the audit trail?',
      confirmLabel: 'Revoke Session',
      onConfirm: async () => {
        const updated = await api.revokeSession(id);
        setState(updated);
        notify('success', 'Remote session revoked.');
      },
    });
  };

  const handleSaveSettings = async (patch: Partial<WorkspaceSettings>) => {
    try {
      const updated = await api.updateSettings(patch);
      setState(updated);
      notify('success', 'Workspace settings saved.');
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleRequestReset = () => {
    setConfirmState({
      title: 'Reset Local Cache & Re-Sync Cloudflare',
      message:
        'Clear locally cached workspace overrides and re-hydrate CRM, WhatsApp, Wallets, and Infrastructure directly from Cloudflare D1/KV?',
      confirmLabel: 'Reset & Re-Sync',
      onConfirm: async () => {
        const updated = await api.resetDemo();
        setState(updated);
        const eco = await api.getCloudflareEcosystem().catch(() => null);
        if (eco) setCfEcosystem(eco);
        setAiReport(null);
        notify('success', 'Local cache cleared and re-synced from Cloudflare.');
      },
    });
  };

  const handleRunAiBrief = async () => {
    setAiLoading(true);
    try {
      const res = await api.generateAiInsights();
      setAiReport(res.report);
      setState(res.state);
      notify('success', 'PlayBeat AI executive report updated.');
    } catch (err: any) {
      notify('error', err.message);
    } finally {
      setAiLoading(false);
    }
  };

  if (loading || !state) {
    return (
      <div className="pb-bg-mesh flex min-h-screen items-center justify-center text-white">
        <div className="pb-card flex items-center gap-3 rounded-2xl px-6 py-4">
          <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
          <span className="font-heading text-sm font-semibold">
            Initializing PLAYBEAT GLOBAL ECOSYSTEM...
          </span>
        </div>
      </div>
    );
  }

  const unreadChats = state.chats.reduce((sum, c) => sum + c.unread, 0);

  return (
    <div className="pb-bg-mesh flex min-h-screen text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        unreadChats={unreadChats}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          state={state}
          markets={markets}
          googleAuth={googleAuth}
          systemOnline={systemOnline}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onNavigate={setActivePage}
          onSelectSymbol={setSelectedSymbol}
          onSelectChat={(chatId) => {
            void handleSelectChat(chatId);
          }}
          onMarkAllNotificationsRead={async () => {
            const updated = await api.markAllNotificationsRead();
            setState(updated);
          }}
          onQuickAction={(action) => {
            if (action === 'deposit') setWalletModal('deposit');
            if (action === 'trade') setTradeModal({ side: 'buy', symbol: selectedSymbol });
            if (action === 'lead') setLeadModal({ open: true, editing: null });
            if (action === 'campaign') setCampaignModalOpen(true);
            if (action === 'ai') {
              setActivePage('analytics');
              void handleRunAiBrief();
            }
          }}
        />

        <main className="flex-1 px-4 py-4 sm:px-6">
          {activePage === 'dashboard' && (
            <DashboardView
              state={state}
              cfEcosystem={cfEcosystem}
              markets={markets}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              onNavigate={setActivePage}
              onOpenTrade={(side, symbol) => setTradeModal({ side, symbol })}
              onOpenWalletModal={(kind) => setWalletModal(kind)}
              onOpenCampaignModal={() => setCampaignModalOpen(true)}
              onOpenEcosystemModal={() => setEcosystemModalOpen(true)}
              onSelectChat={(chatId) => {
                void handleSelectChat(chatId);
              }}
              aiReport={aiReport}
              aiLoading={aiLoading}
              onRunAiBrief={() => void handleRunAiBrief()}
            />
          )}

          {activePage === 'trade' && (
            <TradeExchangeView
              state={state}
              markets={markets}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              onSubmitTrade={handleTrade}
            />
          )}

          {activePage === 'bi' && (
            <BusinessIntelligenceView
              state={state}
              cfEcosystem={cfEcosystem}
              cfSyncing={cfSyncing}
              onSyncCloudflare={() => void handleSyncCloudflare()}
              onNotify={notify}
              onRefreshState={refreshAllState}
              googleAuth={googleAuth}
              authBusy={authBusy}
              onConnectGoogle={(mode) => void handleConnectGoogle(mode)}
            />
          )}

          {activePage === 'leadpulse' && (
            <LeadPulseView
              state={state}
              cfEcosystem={cfEcosystem}
              cfSyncing={cfSyncing}
              onSyncCloudflare={() => void handleSyncCloudflare()}
              onAddLead={() => setLeadModal({ open: true, editing: null })}
              onEditLead={(lead) => setLeadModal({ open: true, editing: lead })}
              onDeleteLead={handleDeleteLead}
              onStageChange={handleStageChange}
              onEnrichAll={handleEnrichAll}
              onAiScoreLead={handleAiScoreLead}
              onLaunchCampaign={() => setCampaignModalOpen(true)}
              scoringLeadId={scoringLeadId}
            />
          )}

          {activePage === 'whatsapp' && (
            <WhatsAppHubView
              state={state}
              cfEcosystem={cfEcosystem}
              cfSyncing={cfSyncing}
              onSyncCloudflare={() => void handleSyncCloudflare()}
              onSelectChat={(id) => void handleSelectChat(id)}
              onSendMessage={handleSendWhatsApp}
              onDraftAiReply={handleDraftAiReply}
              onNotify={notify}
              onRefreshState={refreshAllState}
            />
          )}

          {activePage === 'wallet' && (
            <WalletPaymentsView
              state={state}
              cfEcosystem={cfEcosystem}
              cfSyncing={cfSyncing}
              onSyncCloudflare={() => void handleSyncCloudflare()}
              markets={markets}
              onOpenWalletModal={(kind) => setWalletModal(kind)}
              onOpenConvertPoints={() => setConvertModalOpen(true)}
              onGoTrade={(sym) => {
                setSelectedSymbol(sym);
                setActivePage('trade');
              }}
              onNotify={notify}
              onRefreshState={refreshAllState}
            />
          )}

          {activePage === 'points' && (
            <PointsRewardsView
              state={state}
              onEarnPoints={handleEarnPoints}
              onOpenConvertPoints={() => setConvertModalOpen(true)}
              onNotify={notify}
              onRefreshState={refreshAllState}
            />
          )}

          {activePage === 'crm' && (
            <CrmCustomersView
              state={state}
              onAddLead={() => setLeadModal({ open: true, editing: null })}
              onEditLead={(lead) => setLeadModal({ open: true, editing: lead })}
              onStageChange={handleStageChange}
            />
          )}

          {activePage === 'storefront' && (
            <StorefrontCommerceView
              onNotify={notify}
              onRefreshState={refreshAllState}
            />
          )}

          {activePage === 'automation' && (
            <AutomationView
              state={state}
              onToggleCampaign={handleToggleCampaign}
              onToggleRule={handleToggleRule}
              onLaunchCampaign={() => setCampaignModalOpen(true)}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsReportsView
              state={state}
              aiReport={aiReport}
              aiLoading={aiLoading}
              onRunAiBrief={handleRunAiBrief}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'security' && (
            <SecurityAccessView
              state={state}
              googleAuth={googleAuth}
              authBusy={authBusy}
              onConnectGoogle={(mode) => void handleConnectGoogle(mode)}
              onDisconnectGoogle={handleDisconnectGoogle}
              onRevokeSession={handleRevokeSession}
              onNotify={notify}
            />
          )}

          {activePage === 'settings' && (
            <SettingsView
              state={state}
              onSaveSettings={handleSaveSettings}
              onRequestReset={handleRequestReset}
            />
          )}

          {activePage === 'help' && <HelpSupportView />}
        </main>
      </div>

      {/* Modals */}
      {tradeModal && (
        <TradeModal
          initialSide={tradeModal.side}
          symbol={tradeModal.symbol}
          markets={markets}
          usdBalance={state.wallet.usd}
          holdingQty={state.wallet.assets[tradeModal.symbol] || 0}
          onClose={() => setTradeModal(null)}
          onConfirm={handleTrade}
        />
      )}

      {walletModal && (
        <WalletTxModal
          kind={walletModal}
          usdBalance={state.wallet.usd}
          onClose={() => setWalletModal(null)}
          onConfirm={handleWalletTx}
        />
      )}

      {leadModal.open && (
        <LeadFormModal
          editing={leadModal.editing}
          onClose={() => setLeadModal({ open: false, editing: null })}
          onSave={handleSaveLead}
        />
      )}

      {campaignModalOpen && (
        <CampaignModal
          onClose={() => setCampaignModalOpen(false)}
          onLaunch={handleLaunchCampaign}
        />
      )}

      {convertModalOpen && (
        <ConvertPointsModal
          pointsBalance={state.points.balance}
          onClose={() => setConvertModalOpen(false)}
          onConvert={handleConvertPoints}
        />
      )}

      {ecosystemModalOpen && (
        <EcosystemModal
          onClose={() => setEcosystemModalOpen(false)}
          onNavigate={setActivePage}
        />
      )}

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          onClose={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
        />
      )}

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-xl ${
              toast.kind === 'success'
                ? 'border-emerald-400/40 bg-[#071f1b]/95 text-emerald-100'
                : 'border-rose-400/40 bg-[#250914]/95 text-rose-100'
            }`}
          >
            {toast.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
