import type { MarketAsset, TradeAssetSymbol } from '../types';

export const INITIAL_MARKETS: Record<TradeAssetSymbol, MarketAsset> = {
  BTC: {
    symbol: 'BTC',
    name: 'Bitcoin',
    iconChar: '₿',
    color: '#F7931A',
    price: 0,
    change24h: 0,
    high24h: 0,
    low24h: 0,
    volumeLabel: 'Live Spot',
    history: [],
  },
  ETH: {
    symbol: 'ETH',
    name: 'Ethereum',
    iconChar: 'Ξ',
    color: '#627EEA',
    price: 0,
    change24h: 0,
    high24h: 0,
    low24h: 0,
    volumeLabel: 'Live Spot',
    history: [],
  },
  SOL: {
    symbol: 'SOL',
    name: 'Solana',
    iconChar: '◎',
    color: '#14F195',
    price: 0,
    change24h: 0,
    high24h: 0,
    low24h: 0,
    volumeLabel: 'Live Spot',
    history: [],
  },
  XRP: {
    symbol: 'XRP',
    name: 'Ripple',
    iconChar: '✕',
    color: '#38BDF8',
    price: 0,
    change24h: 0,
    high24h: 0,
    low24h: 0,
    volumeLabel: 'Live Spot',
    history: [],
  },
  BNB: {
    symbol: 'BNB',
    name: 'BNB Chain',
    iconChar: '◆',
    color: '#F3BA2F',
    price: 0,
    change24h: 0,
    high24h: 0,
    low24h: 0,
    volumeLabel: 'Live Spot',
    history: [],
  },
};

export function formatMoney(val: number, decimals = 2): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCurrencyPrice(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '—';
  const decimals = val < 10 ? 3 : 2;
  return `$${formatMoney(val, decimals)}`;
}

export function computePortfolioTotalUsd(
  usd: number,
  assets: Record<string, number>,
  markets: Record<TradeAssetSymbol, MarketAsset>
): number {
  return (
    usd +
    (assets.BTC || 0) * markets.BTC.price +
    (assets.ETH || 0) * markets.ETH.price +
    (assets.SOL || 0) * markets.SOL.price +
    (assets.XRP || 0) * markets.XRP.price +
    (assets.BNB || 0) * markets.BNB.price +
    (assets.USDT || 0) * 1.0
  );
}

export const MEMBERSHIP_TIERS = [
  { name: 'Standard Tier', minPts: 0, perk: 'Standard platform access & 1.0x earn rate' },
  { name: 'Silver Member', minPts: 5000, perk: '1.2x earn multiplier & priority WhatsApp routing' },
  { name: 'Gold Member', minPts: 10000, perk: '1.5x multiplier, 0% FX conversion fee & priority SLA' },
  { name: 'Platinum Executive', minPts: 25000, perk: '2.0x multiplier, dedicated cluster & concierge' },
];

export function resolveActiveTier(pointsBalance: number) {
  let active = MEMBERSHIP_TIERS[0];
  for (const t of MEMBERSHIP_TIERS) {
    if (pointsBalance >= t.minPts) active = t;
  }
  return active;
}
