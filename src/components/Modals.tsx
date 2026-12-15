import React, { useState } from 'react';
import { CheckCircle2, Globe2, Layers, Rocket, ShieldCheck, X } from 'lucide-react';
import { formatCurrencyPrice, formatMoney } from '../data/markets';
import type { Lead, LeadStage, MarketAsset, NavPage, TradeAssetSymbol } from '../types';

const ModalFrame: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
    <div className="pb-card relative z-10 w-full max-w-lg rounded-2xl p-5 shadow-2xl border border-sky-400/30">
      <div className="flex items-start justify-between gap-3 border-b border-sky-400/15 pb-3">
        <div>
          <h3 className="font-heading text-base font-bold text-white">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  </div>
);

export const TradeModal: React.FC<{
  initialSide: 'buy' | 'sell';
  symbol: TradeAssetSymbol;
  markets: Record<TradeAssetSymbol, MarketAsset>;
  usdBalance: number;
  holdingQty: number;
  onClose: () => void;
  onConfirm: (side: 'buy' | 'sell', symbol: TradeAssetSymbol, qty: number, price: number) => Promise<void>;
}> = ({ initialSide, symbol, markets, usdBalance, holdingQty, onClose, onConfirm }) => {
  const [side, setSide] = useState<'buy' | 'sell'>(initialSide);
  const [sym, setSym] = useState<TradeAssetSymbol>(symbol);
  const [qty, setQty] = useState('0.025');
  const [busy, setBusy] = useState(false);

  const market = markets[sym];
  const qtyNum = Math.max(0, Number(qty) || 0);
  const totalUsd = qtyNum * market.price;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0) return;
    setBusy(true);
    try {
      await onConfirm(side, sym, qtyNum, market.price);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title={`Spot Exchange — ${sym}/USDT`}
      subtitle={`Available Cash: $${formatMoney(usdBalance)} USD`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#071127] p-1 border border-sky-400/15">
          <button
            type="button"
            onClick={() => setSide('buy')}
            className={`rounded-lg py-2 font-bold cursor-pointer ${
              side === 'buy' ? 'bg-emerald-500 text-[#031a0d]' : 'text-slate-300'
            }`}
          >
            Buy
          </button>
          <button
            type="button"
            onClick={() => setSide('sell')}
            className={`rounded-lg py-2 font-bold cursor-pointer ${
              side === 'sell' ? 'bg-rose-500 text-white' : 'text-slate-300'
            }`}
          >
            Sell
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Asset</label>
            <select
              value={sym}
              onChange={(e) => setSym(e.target.value as TradeAssetSymbol)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white font-semibold"
            >
              {(['BTC', 'ETH', 'SOL', 'XRP', 'BNB'] as TradeAssetSymbol[]).map((s) => (
                <option key={s} value={s}>
                  {s} ({formatCurrencyPrice(markets[s].price)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">
              Quantity ({sym === symbol ? `Held: ${holdingQty.toFixed(4)}` : sym})
            </label>
            <input
              type="number"
              step="0.0001"
              min="0.0001"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="font-mono-num w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white font-bold"
            />
          </div>
        </div>

        <div className="pb-subtile rounded-xl p-3 flex items-center justify-between">
          <span className="text-slate-400">Order Settlement Total</span>
          <span className="font-mono-num text-sm font-extrabold text-white">${formatMoney(totalUsd)} USD</span>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-sky-400/20 px-4 py-2 font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || qtyNum <= 0}
            className={`rounded-xl px-5 py-2 font-extrabold cursor-pointer ${
              side === 'buy'
                ? 'bg-emerald-500 text-[#031a0d]'
                : 'bg-rose-500 text-white'
            }`}
          >
            {busy ? 'Settling...' : `Confirm ${side.toUpperCase()}`}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

export const WalletTxModal: React.FC<{
  kind: 'deposit' | 'withdraw' | 'transfer';
  usdBalance: number;
  onClose: () => void;
  onConfirm: (kind: 'deposit' | 'withdraw' | 'transfer', amount: number, destination: string) => Promise<void>;
}> = ({ kind, usdBalance, onClose, onConfirm }) => {
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState(
    kind === 'deposit'
      ? 'PlayBeat Merchant E-Wallet (pay@playbeat.digital)'
      : kind === 'withdraw'
      ? 'PlayBeat Digital Corporate Settlement'
      : 'Internal Treasury Allocation'
  );
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) return;
    setBusy(true);
    try {
      await onConfirm(kind, num, destination);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title={`Treasury ${kind.charAt(0).toUpperCase() + kind.slice(1)}`}
      subtitle={`Available USD Cash: $${formatMoney(usdBalance)}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4 text-xs">
        <div>
          <label className="block text-slate-400 mb-1">Amount (USD)</label>
          <input
            type="number"
            min="1"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="font-mono-num w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3.5 py-2.5 text-sm font-bold text-white"
          />
        </div>
        <div>
          <label className="block text-slate-400 mb-1">
            {kind === 'deposit' ? 'Funding Source' : 'Destination'}
          </label>
          <input
            type="text"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3.5 py-2.5 text-white"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-sky-400/20 px-4 py-2 font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 font-extrabold text-[#041024] cursor-pointer"
          >
            {busy ? 'Processing...' : `Execute ${kind}`}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

export const LeadFormModal: React.FC<{
  editing: Lead | null;
  onClose: () => void;
  onSave: (payload: Partial<Lead>, existingId?: number) => Promise<void>;
}> = ({ editing, onClose, onSave }) => {
  const [name, setName] = useState(editing?.name || '');
  const [company, setCompany] = useState(editing?.company || '');
  const [email, setEmail] = useState(editing?.email || '');
  const [phone, setPhone] = useState(editing?.phone || '');
  const [country, setCountry] = useState(editing?.country || '');
  const [industry, setIndustry] = useState(editing?.industry || '');
  const [stage, setStage] = useState<LeadStage>(editing?.stage || 'New');
  const [dealValue, setDealValue] = useState(editing?.dealValue ? String(editing.dealValue) : '0');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSave(
        {
          name: name.trim(),
          company: company.trim(),
          email: email.trim(),
          phone: phone.trim(),
          country: country.trim(),
          industry,
          stage,
          dealValue: Number(dealValue) || 15000,
          notes,
          whatsappVerified: true,
        },
        editing?.id
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title={editing ? `Edit Lead — ${editing.name}` : 'Add Lead to LeadPulse21 & CRM'}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Contact Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Company</label>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Work Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">WhatsApp / Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Country</label>
            <input
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Sector</label>
            <input
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Pipeline Stage</label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as LeadStage)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            >
              {(['New', 'Contacted', 'Qualified', 'Proposal', 'Won', 'Lost'] as LeadStage[]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Estimated Deal (USD)</label>
            <input
              type="number"
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
              className="font-mono-num w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
            />
          </div>
        </div>
        <div>
          <label className="block text-slate-400 mb-1">Account Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
          />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-sky-400/20 px-4 py-2 font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-5 py-2 font-extrabold text-[#041024] cursor-pointer"
          >
            {busy ? 'Saving...' : editing ? 'Update Lead' : 'Create Lead'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

export const CampaignModal: React.FC<{
  onClose: () => void;
  onLaunch: (payload: {
    name: string;
    industry: string;
    region: string;
    channel: 'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp';
  }) => Promise<void>;
}> = ({ onClose, onLaunch }) => {
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('Real Estate');
  const [region, setRegion] = useState('MENA');
  const [channel, setChannel] = useState<'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp'>('WhatsApp');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onLaunch({ name: name.trim(), industry, region, channel });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title="Launch LeadPulse21 Campaign"
      subtitle="Waterfall-verified audience dispatch"
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-3 text-xs">
        <div>
          <label className="block text-slate-400 mb-1">Campaign Title</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-3 py-2 text-white"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-slate-400 mb-1">Industry</label>
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-2.5 py-2 text-white"
            >
              <option>Fintech</option>
              <option>SaaS</option>
              <option>E-commerce</option>
              <option>Real Estate</option>
              <option>Logistics</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Region</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-2.5 py-2 text-white"
            >
              <option>APAC</option>
              <option>EMEA</option>
              <option>MENA</option>
              <option>Americas</option>
              <option>Global</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Channel</label>
            <select
              value={channel}
              onChange={(e) =>
                setChannel(e.target.value as 'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp')
              }
              className="w-full rounded-xl border border-sky-400/20 bg-[#08132c] px-2.5 py-2 text-white"
            >
              <option value="WhatsApp">WhatsApp</option>
              <option value="Email + WhatsApp">Email + WhatsApp</option>
              <option value="Multi-Channel">Multi-Channel</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-sky-400/20 px-4 py-2 font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-5 py-2 font-extrabold text-[#031a0d] cursor-pointer"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>{busy ? 'Launching...' : 'Launch Now'}</span>
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

export const ConvertPointsModal: React.FC<{
  pointsBalance: number;
  onClose: () => void;
  onConvert: (pts: number) => Promise<void>;
}> = ({ pointsBalance, onClose, onConvert }) => {
  const [pts, setPts] = useState('1000');
  const [busy, setBusy] = useState(false);
  const ptsNum = Math.max(0, Math.round(Number(pts) || 0));
  const usdOut = ptsNum / 100;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ptsNum <= 0) return;
    setBusy(true);
    try {
      await onConvert(ptsNum);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title="Convert Loyalty Points to USD"
      subtitle={`Rate: 100 pts = $1.00 USD · Available: ${pointsBalance.toLocaleString()} pts`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4 text-xs">
        <div>
          <label className="block text-slate-400 mb-1">Points to Convert</label>
          <input
            type="number"
            min="100"
            step="100"
            max={pointsBalance}
            value={pts}
            onChange={(e) => setPts(e.target.value)}
            className="font-mono-num w-full rounded-xl border border-amber-400/30 bg-[#08132c] px-3.5 py-2.5 text-sm font-bold text-white"
          />
        </div>
        <div className="pb-subtile rounded-xl p-3 flex items-center justify-between">
          <span className="text-slate-300">Instant Wallet Settlement</span>
          <span className="font-mono-num text-sm font-extrabold text-emerald-400">
            +${formatMoney(usdOut)} USD
          </span>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-sky-400/20 px-4 py-2 font-semibold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || ptsNum <= 0 || ptsNum > pointsBalance}
            className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-5 py-2 font-extrabold text-[#1c1303] disabled:opacity-40 cursor-pointer"
          >
            {busy ? 'Converting...' : 'Convert to USD'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

export const EcosystemModal: React.FC<{
  onClose: () => void;
  onNavigate: (page: NavPage) => void;
}> = ({ onClose, onNavigate }) => {
  const modules: Array<{ id: NavPage; name: string; desc: string }> = [
    { id: 'trade', name: 'Digital Asset Exchange', desc: 'Live Coinbase spot quotes for BTC, ETH, SOL, XRP, BNB' },
    { id: 'bi', name: 'Cloudflare Edge & BI', desc: 'Live Cloudflare Zones, D1 Databases, Workers & DNS' },
    { id: 'leadpulse', name: 'LeadPulse21 AI', desc: 'Verified Cloudflare D1 B2B leads, quotes & outreach' },
    { id: 'whatsapp', name: 'WhatsApp Business Hub', desc: 'Cloudflare D1 inbox & KV Meta Business status' },
    { id: 'wallet', name: 'Treasury & Payments', desc: 'TRON TRC-20 wallet, Polar.sh & settlement rails' },
    { id: 'analytics', name: 'PlayBeat AI Reports', desc: 'Live Gemini executive insights & telemetry' },
  ];
  return (
    <ModalFrame
      title="PLAYBEAT GLOBAL ECOSYSTEM"
      subtitle="EVERYTHING DIGITAL. ONE PLATFORM."
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
        {modules.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              onNavigate(m.id);
              onClose();
            }}
            className="pb-subtile rounded-xl p-3 text-left hover:border-sky-400/50 transition cursor-pointer"
          >
            <div className="flex items-center gap-1.5 font-bold text-white">
              <Layers className="h-3.5 w-3.5 text-sky-400" />
              <span>{m.name}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{m.desc}</p>
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Bank-grade protection · AWS &amp; Google Cloud
        </span>
        <Globe2 className="h-4 w-4 text-sky-300" />
      </div>
    </ModalFrame>
  );
};

export const ConfirmModal: React.FC<{
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}> = ({ title, message, confirmLabel = 'Confirm', danger = true, onClose, onConfirm }) => {
  const [busy, setBusy] = useState(false);
  return (
    <ModalFrame title={title} onClose={onClose}>
      <p className="text-xs leading-relaxed text-slate-300">{message}</p>
      <div className="mt-5 flex justify-end gap-2 text-xs">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-sky-400/20 px-4 py-2 font-semibold text-slate-300 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
              onClose();
            } finally {
              setBusy(false);
            }
          }}
          className={`flex items-center gap-1.5 rounded-xl px-4 py-2 font-bold cursor-pointer ${
            danger
              ? 'bg-rose-500 text-white hover:bg-rose-600'
              : 'bg-sky-500 text-[#041024] hover:brightness-110'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{busy ? 'Working...' : confirmLabel}</span>
        </button>
      </div>
    </ModalFrame>
  );
};
