import React, { useMemo, useState } from 'react';
import {
  Search,
  Bell,
  ChevronDown,
  Menu,
  Plus,
  Send,
  ArrowUpDown,
  Shield,
  Sparkles,
  CheckCheck,
  LogOut,
  Zap,
} from 'lucide-react';
import { AV_ADMIN } from '../data/avatars';
import type {
  EcosystemState,
  GoogleAuthStatus,
  MarketAsset,
  NavPage,
  TradeAssetSymbol,
} from '../types';

interface TopbarProps {
  state: EcosystemState;
  markets: Record<TradeAssetSymbol, MarketAsset>;
  googleAuth?: GoogleAuthStatus | null;
  systemOnline: boolean;
  onOpenMobileNav: () => void;
  onNavigate: (page: NavPage) => void;
  onSelectSymbol: (sym: TradeAssetSymbol) => void;
  onSelectChat: (chatId: number) => void;
  onMarkAllNotificationsRead: () => void;
  onQuickAction: (action: 'deposit' | 'trade' | 'lead' | 'campaign' | 'ai') => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  state,
  markets,
  googleAuth,
  systemOnline,
  onOpenMobileNav,
  onNavigate,
  onSelectSymbol,
  onSelectChat,
  onMarkAllNotificationsRead,
  onQuickAction,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const adminName = googleAuth?.connected && googleAuth.user?.name ? googleAuth.user.name : 'PlayBeat Admin';
  const adminAvatar = googleAuth?.connected && googleAuth.user?.picture ? googleAuth.user.picture : AV_ADMIN;
  const adminRole = googleAuth?.connected && googleAuth.user?.email ? googleAuth.user.email : 'Super Admin';

  const unreadNotifs = state.notifications.filter((n) => !n.read).length;

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out: Array<{
      id: string;
      category: string;
      title: string;
      subtitle: string;
      onClick: () => void;
    }> = [];

    Object.values(markets).forEach((m) => {
      if (m.symbol.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)) {
        out.push({
          id: `m-${m.symbol}`,
          category: 'Market',
          title: `${m.symbol} / USDT`,
          subtitle: `${m.name} · $${m.price.toLocaleString()}`,
          onClick: () => {
            onSelectSymbol(m.symbol);
            onNavigate('trade');
          },
        });
      }
    });

    state.leads.forEach((l) => {
      if (
        l.name.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.country.toLowerCase().includes(q) ||
        l.industry.toLowerCase().includes(q)
      ) {
        out.push({
          id: `l-${l.id}`,
          category: 'Lead',
          title: l.name,
          subtitle: `${l.company} · ${l.stage} · Score ${l.score}`,
          onClick: () => onNavigate('leadpulse'),
        });
      }
    });

    state.campaigns.forEach((c) => {
      if (c.name.toLowerCase().includes(q) || c.region.toLowerCase().includes(q)) {
        out.push({
          id: `c-${c.id}`,
          category: 'Campaign',
          title: c.name,
          subtitle: `${c.region} · ${c.status} · ROI ${c.roiPct}%`,
          onClick: () => onNavigate('automation'),
        });
      }
    });

    state.chats.forEach((ch) => {
      if (ch.from.toLowerCase().includes(q) || ch.company.toLowerCase().includes(q)) {
        out.push({
          id: `ch-${ch.id}`,
          category: 'WhatsApp',
          title: ch.from,
          subtitle: `${ch.company} · ${ch.phone}`,
          onClick: () => {
            onSelectChat(ch.id);
            onNavigate('whatsapp');
          },
        });
      }
    });

    const pages: Array<{ id: NavPage; title: string; subtitle: string }> = [
      { id: 'dashboard', title: 'Executive Dashboard', subtitle: 'Central command overview' },
      { id: 'trade', title: 'Trade & Exchange', subtitle: 'Live digital asset order book' },
      { id: 'bi', title: 'Business Intelligence & Cloudflare Edge', subtitle: 'Infrastructure nodes, playbeat.digital DNS & R2' },
      { id: 'leadpulse', title: 'LeadPulse21 AI', subtitle: 'Waterfall enrichment & leads' },
      { id: 'whatsapp', title: 'WhatsApp Hub', subtitle: 'Live client messaging' },
      { id: 'wallet', title: 'Wallet & Payments', subtitle: 'Treasury rails & verified settlements' },
      { id: 'points', title: 'Points & Rewards', subtitle: 'Membership tier & verified billing' },
      { id: 'crm', title: 'CRM & Customers', subtitle: 'Pipeline stages & deals' },
      { id: 'storefront', title: 'Storefront, Polar & Qatom AI', subtitle: 'storefulhistorylnew catalog, Polar gateway & Qatom MCP' },
      { id: 'automation', title: 'Automation', subtitle: 'Campaigns & rule triggers' },
      { id: 'analytics', title: 'Analytics & Reports', subtitle: 'Gemini AI reports & metrics' },
      { id: 'security', title: 'Security & Access', subtitle: 'RBAC, sessions & audit log' },
      { id: 'settings', title: 'Settings', subtitle: 'Workspace & policy configuration' },
      { id: 'help', title: 'Help & Support', subtitle: 'Platform documentation & SLA' },
    ];
    pages.forEach((p) => {
      if (p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)) {
        out.push({
          id: `nav-${p.id}`,
          category: 'Module',
          title: p.title,
          subtitle: p.subtitle,
          onClick: () => onNavigate(p.id),
        });
      }
    });

    return out.slice(0, 8);
  }, [query, markets, state.leads, state.campaigns, state.chats, onNavigate, onSelectSymbol, onSelectChat]);

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-sky-400/15 bg-[#060d20]/88 px-4 py-2.5 backdrop-blur-xl sm:px-6">
      {/* Left: Mobile Menu + Global Search */}
      <div className="flex flex-1 items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="lg:hidden rounded-xl border border-sky-400/25 bg-[#0b1633] p-2 text-slate-200 hover:bg-sky-500/15"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="relative w-full max-w-[440px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/80" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder="Search markets, leads, or features..."
            className="w-full rounded-xl border border-sky-400/20 bg-[#0b1736]/90 py-2 pl-10 pr-4 text-[13px] text-slate-100 placeholder:text-slate-400 focus:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />

          {searchFocused && query.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-2xl border border-sky-400/25 bg-[#08132d]/98 shadow-2xl backdrop-blur-xl">
              {searchResults.length === 0 ? (
                <div className="px-4 py-3 text-xs text-slate-400">
                  No matches found for &ldquo;{query}&rdquo;
                </div>
              ) : (
                <div className="divide-y divide-sky-400/10">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onMouseDown={() => {
                        res.onClick();
                        setQuery('');
                        setSearchFocused(false);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-sky-500/15 transition"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{res.title}</div>
                        <div className="truncate text-[11px] text-slate-400">{res.subtitle}</div>
                      </div>
                      <span className="shrink-0 rounded-md border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                        {res.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Quick Actions, System Online, Notifications, Admin Profile */}
      <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
        {/* Quick Actions compact */}
        <div className="hidden xl:flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onQuickAction('trade')}
            className="flex items-center gap-1.5 rounded-lg border border-sky-400/20 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20 transition whitespace-nowrap cursor-pointer"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-sky-400" />
            <span>Quick Trade</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('lead')}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 transition whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-400" />
            <span>New Lead</span>
          </button>
        </div>

        {/* Live System Online Status */}
        <div className="hidden sm:flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 whitespace-nowrap">
          <span
            className={`h-2 w-2 rounded-full ${
              systemOnline ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400'
            }`}
          />
          <span>{systemOnline ? 'System Online' : 'Reconnecting'}</span>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/20 bg-[#0b1736] text-slate-200 hover:border-sky-400/45 hover:text-white transition cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadNotifs > 0 && (
              <span className="font-mono-num absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
                {unreadNotifs}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 overflow-hidden rounded-2xl border border-sky-400/25 bg-[#08132d]/98 shadow-2xl backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-sky-400/15 px-4 py-3">
                <span className="font-heading text-xs font-bold uppercase tracking-wider text-slate-200">
                  Activity Center
                </span>
                <button
                  type="button"
                  onClick={() => onMarkAllNotificationsRead()}
                  className="flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark all read</span>
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-sky-400/10">
                {state.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 text-xs ${n.read ? 'opacity-65' : 'bg-sky-500/5'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{n.title}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{n.time}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{n.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 rounded-xl border border-sky-400/20 bg-[#0b1736]/80 py-1 pl-1.5 pr-2.5 hover:border-sky-400/45 transition cursor-pointer"
          >
            <img
              src={adminAvatar}
              alt={adminName}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover ring-2 ring-sky-400/40"
            />
            <div className="hidden md:block text-left leading-tight">
              <div className="text-[12.5px] font-semibold text-white">{adminName}</div>
              <div className="text-[10.5px] text-slate-400 max-w-[140px] truncate">{adminRole}</div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-2xl border border-sky-400/25 bg-[#08132d]/98 shadow-2xl backdrop-blur-xl">
              <div className="border-b border-sky-400/15 px-4 py-3">
                <div className="text-xs font-bold text-white">{adminName}</div>
                <div className="text-[11px] text-sky-300 truncate">{adminRole} · {state.settings.domain}</div>
              </div>
              <div className="p-2 space-y-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onQuickAction('deposit');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-sky-500/15"
                >
                  <Zap className="h-3.5 w-3.5 text-sky-400" />
                  <span>Treasury Deposit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onQuickAction('campaign');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-sky-500/15"
                >
                  <Send className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Launch Campaign</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onQuickAction('ai');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-sky-500/15"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  <span>Run Gemini AI Brief</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('security');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-200 hover:bg-sky-500/15"
                >
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                  <span>Security &amp; Audit Logs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('settings');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-300 hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-400" />
                  <span>Workspace Preferences</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
