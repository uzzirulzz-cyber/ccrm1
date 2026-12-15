import fs from 'fs';
import path from 'path';
import type {
  AssetSymbol,
  EcosystemState,
  Lead,
  LeadStage,
  TradeAssetSymbol,
} from '../src/types.ts';

const DATA_DIR = process.env.VERCEL ? path.join('/tmp', 'playbeat-data') : path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'playbeat-db.json');

export const INITIAL_MARKET_PRICES: Record<AssetSymbol, number> = {
  BTC: 0,
  ETH: 0,
  SOL: 0,
  XRP: 0,
  BNB: 0,
  USDT: 1.0,
};

function createDefaultState(): EcosystemState {
  return {
    wallet: {
      usd: 0,
      assets: {
        BTC: 0,
        ETH: 0,
        USDT: 0,
        SOL: 0,
        XRP: 0,
        BNB: 0,
      },
    },
    points: {
      balance: 0,
      pending: 0,
      redeemed: 0,
      ledger: [],
    },
    leads: [],
    txs: [],
    campaigns: [],
    chats: [],
    activeChat: 0,
    waCounters: {
      sent: 0,
      delivered: 0,
      replies: 0,
    },
    automationRules: [
      {
        key: 'leadscore',
        name: 'AI Lead Scoring',
        description: 'Score CRM leads on demand using live Gemini intelligence.',
        trigger: 'On-Demand · LeadPulse21',
        enabled: false,
        runsToday: 0,
      },
      {
        key: 'whatsapp',
        name: 'WhatsApp Business Gateway',
        description: 'Routes verified WABA conversations synced from Cloudflare D1.',
        trigger: 'Webhook · Meta Cloud API',
        enabled: false,
        runsToday: 0,
      },
      {
        key: 'report',
        name: 'AI Executive Digest',
        description: 'Generate live financial & CRM analysis from verified workspace state.',
        trigger: 'On-Demand · Analytics',
        enabled: false,
        runsToday: 0,
      },
    ],
    audits: [],
    sessions: [],
    devices: [],
    notifications: [],
    settings: {
      organization: 'PLAYBEAT DIGITAL (PRIVATE) LIMITED',
      domain: 'playbeat.digital',
      plan: 'Enterprise Global',
      baseCurrency: 'USD',
      twoFactorRequired: true,
      amlAutoScreening: true,
      baseLeadCount: 0,
      baseVerifiedCount: 0,
      baseQualifiedCount: 0,
      baseActiveCampaigns: 0,
      baseRevenue30d: 0,
    },
    revenueSeries: {
      daily: [],
      weekly: [],
      monthly: [],
    },
  };
}

function ensureDbDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): EcosystemState {
  ensureDbDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createDefaultState();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as EcosystemState;
    if (!parsed || !parsed.wallet || !Array.isArray(parsed.leads)) {
      const reset = createDefaultState();
      saveDb(reset);
      return reset;
    }
    return parsed;
  } catch {
    const reset = createDefaultState();
    saveDb(reset);
    return reset;
  }
}

export function saveDb(state: EcosystemState): EcosystemState {
  ensureDbDir();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  return state;
}

export function resetDb(): EcosystemState {
  const initial = createDefaultState();
  return saveDb(initial);
}

export function nowStamp(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ');
}

export function appendAudit(
  state: EcosystemState,
  actor: string,
  action: string,
  severity: 'info' | 'warning' | 'critical' = 'info',
  ip = 'server'
) {
  state.audits.unshift({
    id: `AUD-${Date.now().toString().slice(-6)}`,
    time: nowStamp(),
    actor,
    action,
    ip,
    severity,
  });
  state.audits = state.audits.slice(0, 60);
}

export function mutateWalletTransaction(
  kind: 'deposit' | 'withdraw' | 'transfer',
  amount: number,
  destination: string
): { state: EcosystemState; error?: string } {
  const state = loadDb();
  if (!Number.isFinite(amount) || amount <= 0) {
    return { state, error: 'Enter a valid positive USD amount.' };
  }
  if ((kind === 'withdraw' || kind === 'transfer') && amount > state.wallet.usd) {
    return { state, error: 'Insufficient available USD balance.' };
  }

  if (kind === 'deposit') {
    state.wallet.usd = Number((state.wallet.usd + amount).toFixed(2));
  } else {
    state.wallet.usd = Number((state.wallet.usd - amount).toFixed(2));
  }

  const txId = `TX-${Date.now().toString().slice(-6)}`;
  state.txs.unshift({
    id: txId,
    type: kind,
    amount: Number(amount.toFixed(2)),
    asset: 'USD',
    note: `${kind === 'deposit' ? 'via' : 'to'} ${destination}`,
    status: 'completed',
    time: nowStamp(),
  });

  appendAudit(state, 'PlayBeat Admin', `Wallet ${kind} #${txId}: $${amount.toFixed(2)} USD (${destination})`);
  return { state: saveDb(state) };
}

export function mutateTrade(
  side: 'buy' | 'sell',
  symbol: TradeAssetSymbol,
  quantity: number,
  unitPrice: number
): { state: EcosystemState; error?: string } {
  const state = loadDb();
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice <= 0) {
    return { state, error: 'Invalid trade quantity or market quote.' };
  }

  const totalUsd = Number((quantity * unitPrice).toFixed(2));
  const currentHolding = state.wallet.assets[symbol] || 0;

  if (side === 'buy') {
    if (totalUsd > state.wallet.usd) {
      return { state, error: `Insufficient USD balance. Need $${totalUsd.toLocaleString()} USD.` };
    }
    state.wallet.usd = Number((state.wallet.usd - totalUsd).toFixed(2));
    state.wallet.assets[symbol] = Number((currentHolding + quantity).toFixed(6));
  } else {
    if (quantity > currentHolding) {
      return { state, error: `Insufficient ${symbol} holdings.` };
    }
    state.wallet.assets[symbol] = Number((currentHolding - quantity).toFixed(6));
    state.wallet.usd = Number((state.wallet.usd + totalUsd).toFixed(2));
  }

  const txId = `TX-${Date.now().toString().slice(-6)}`;
  state.txs.unshift({
    id: txId,
    type: 'trade',
    amount: totalUsd,
    asset: 'USD',
    note: `${side.toUpperCase()} ${quantity.toFixed(4)} ${symbol} @ $${unitPrice.toFixed(2)}`,
    status: 'completed',
    time: nowStamp(),
  });

  appendAudit(state, 'PlayBeat Admin', `Exchange order ${side.toUpperCase()} ${quantity.toFixed(4)} ${symbol} ($${totalUsd.toFixed(2)})`);
  return { state: saveDb(state) };
}

export function mutateCreateLead(payload: Partial<Lead>): { state: EcosystemState; lead: Lead } {
  const state = loadDb();
  const newLead: Lead = {
    id: Date.now(),
    ...(payload.externalId ? { externalId: String(payload.externalId) } : {}),
    name: String(payload.name || '').trim(),
    company: String(payload.company || '').trim(),
    email: String(payload.email || '').trim(),
    phone: String(payload.phone || '—').trim(),
    country: String(payload.country || 'Global').trim(),
    industry: String(payload.industry || 'Technology').trim(),
    stage: (payload.stage as LeadStage) || 'New',
    score: typeof payload.score === 'number' ? Math.max(0, Math.min(100, Math.round(payload.score))) : 0,
    dealValue: typeof payload.dealValue === 'number' ? Math.max(0, payload.dealValue) : 0,
    enriched: Boolean(payload.enriched),
    whatsappVerified: Boolean(payload.whatsappVerified),
    notes: String(payload.notes || '').trim(),
    followUp: String(payload.followUp || ''),
    createdAt: new Date().toISOString().slice(0, 10),
    ...(payload.website ? { website: String(payload.website) } : {}),
    ...(payload.source ? { source: String(payload.source) } : {}),
  };

  state.leads.unshift(newLead);
  appendAudit(state, 'PlayBeat Admin', `Lead created: ${newLead.name} (${newLead.company})`);
  return { state: saveDb(state), lead: newLead };
}

export function mutateUpdateLead(id: number, patch: Partial<Lead>): { state: EcosystemState; error?: string } {
  const state = loadDb();
  const idx = state.leads.findIndex((l) => l.id === id);
  if (idx === -1) return { state, error: 'Lead not found.' };

  state.leads[idx] = {
    ...state.leads[idx],
    ...patch,
    id,
  };
  appendAudit(state, 'PlayBeat Admin', `Lead updated: ${state.leads[idx].name} -> ${state.leads[idx].stage}`);
  return { state: saveDb(state) };
}

export function mutateDeleteLead(id: number): EcosystemState {
  const state = loadDb();
  const target = state.leads.find((l) => l.id === id);
  state.leads = state.leads.filter((l) => l.id !== id);
  if (target) {
    appendAudit(state, 'PlayBeat Admin', `Lead removed: ${target.name} (${target.company})`, 'warning');
  }
  return saveDb(state);
}

export function mutateCreateCampaign(payload: {
  name: string;
  industry: string;
  region: string;
  channel?: 'WhatsApp' | 'Multi-Channel' | 'Email + WhatsApp';
}): EcosystemState {
  const state = loadDb();
  const newCampaign = {
    id: Date.now(),
    name: payload.name.trim(),
    industry: payload.industry,
    region: payload.region,
    channel: payload.channel || 'WhatsApp',
    status: 'Running' as const,
    leads: state.leads.length,
    sent: 0,
    replyRate: 0,
    roiPct: 0,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  state.campaigns.unshift(newCampaign);
  appendAudit(state, 'PlayBeat Admin', `Campaign created: ${newCampaign.name} (${newCampaign.region})`);
  return saveDb(state);
}

export function mutateToggleCampaign(id: number): EcosystemState {
  const state = loadDb();
  const c = state.campaigns.find((x) => x.id === id);
  if (c) {
    c.status = c.status === 'Running' ? 'Paused' : 'Running';
    appendAudit(state, 'PlayBeat Admin', `Campaign ${c.status.toLowerCase()}: ${c.name}`);
  }
  return saveDb(state);
}

export function mutateWhatsAppMessage(chatId: number, text: string): { state: EcosystemState; error?: string } {
  const state = loadDb();
  const chat = state.chats.find((c) => c.id === chatId);
  if (!chat) return { state, error: 'No verified WhatsApp conversation selected.' };

  const clean = text.trim();
  if (!clean) return { state, error: 'Message cannot be empty.' };

  const time = new Date().toTimeString().slice(0, 5);
  chat.msgs.push({
    id: `m-${Date.now()}`,
    direction: 'out',
    text: clean,
    time,
    status: 'delivered',
  });
  chat.unread = 0;
  state.activeChat = chatId;
  state.waCounters.sent += 1;
  state.waCounters.delivered += 1;

  return { state: saveDb(state) };
}

export function mutatePointsAction(
  action: 'earn' | 'redeem' | 'convert',
  payload: { points?: number; reason?: string; rewardName?: string; creditWallet?: boolean }
): { state: EcosystemState; error?: string } {
  const state = loadDb();

  if (action === 'earn') {
    const pts = Math.max(1, Math.round(payload.points || 0));
    state.points.balance += pts;
    state.points.ledger.unshift({
      id: `PT-${Date.now().toString().slice(-6)}`,
      type: 'credit',
      pts,
      reason: payload.reason || 'Verified activity credit',
      time: nowStamp(),
      status: 'completed',
    });
    appendAudit(state, 'PlayBeat Admin', `Points credited: +${pts} pts (${payload.reason || 'Activity'})`);
    return { state: saveDb(state) };
  }

  const pts = Math.max(1, Math.round(payload.points || 0));
  if (pts > state.points.balance) {
    return { state, error: `Insufficient points balance. Need ${pts.toLocaleString()} pts.` };
  }

  state.points.balance -= pts;
  state.points.redeemed += pts;

  if (action === 'convert') {
    const usd = Number((pts / 100).toFixed(2));
    state.wallet.usd = Number((state.wallet.usd + usd).toFixed(2));
    state.points.ledger.unshift({
      id: `PT-${Date.now().toString().slice(-6)}`,
      type: 'debit',
      pts: -pts,
      reason: `Converted ${pts.toLocaleString()} pts -> $${usd.toFixed(2)} USD`,
      time: nowStamp(),
      status: 'completed',
    });
    state.txs.unshift({
      id: `TX-${Date.now().toString().slice(-6)}`,
      type: 'points-convert',
      amount: usd,
      asset: 'USD',
      note: `Points conversion (${pts.toLocaleString()} pts)`,
      status: 'completed',
      time: nowStamp(),
    });
    appendAudit(state, 'PlayBeat Admin', `Converted ${pts.toLocaleString()} pts to $${usd.toFixed(2)} USD`);
    return { state: saveDb(state) };
  }

  state.points.ledger.unshift({
    id: `PT-${Date.now().toString().slice(-6)}`,
    type: 'debit',
    pts: -pts,
    reason: `Redeemed: ${payload.rewardName || 'Settlement'}`,
    time: nowStamp(),
    status: 'completed',
  });
  appendAudit(state, 'PlayBeat Admin', `Points debited: ${pts.toLocaleString()} pts`);
  return { state: saveDb(state) };
}
