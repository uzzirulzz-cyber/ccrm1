import 'dotenv/config';
import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  appendAudit,
  loadDb,
  mutateCreateCampaign,
  mutateCreateLead,
  mutateDeleteLead,
  mutatePointsAction,
  mutateToggleCampaign,
  mutateTrade,
  mutateUpdateLead,
  mutateWalletTransaction,
  mutateWhatsAppMessage,
  resetDb,
  saveDb,
} from './server/db.ts';
import {
  draftWhatsAppReply,
  generateExecutiveInsights,
  scoreAndEnrichLead,
} from './server/ai.ts';
import {
  createCloudflareDnsRecord,
  createR2Bucket,
  deleteCloudflareDnsRecord,
  ensureCloudflareZone,
  getCloudflareEcosystemData,
  getCloudflareOverview,
  listR2Objects,
  purgeCloudflareCache,
  putR2Object,
  updateCloudflareAgentLeadStage,
} from './server/cloudflare.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getAppUrl,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionEntry,
} from './server/oauthHelpers.ts';
import {
  createPolarCheckoutSession,
  createPolarVerifiedProduct,
  getPolarVerifiedOverview,
} from './server/polar.ts';
import {
  generateQatomLlmsTxt,
  getQatomOverview,
  verifyQatomFulfilmentBearer,
} from './server/qatom.ts';
import { getGcpConfig, getGcpOverview } from './server/gcp.ts';
import {
  getMetaOverview,
  sendMetaConversionsEvent,
  sendWhatsAppCloudMessage,
} from './server/meta.ts';
import {
  getVerifiedStorefrontOverview,
  loadVerifiedStorefrontCatalog,
  queryVerifiedStorefrontProducts,
} from './server/storefront.ts';
import type {
  CloudflareEcosystemData,
  DeviceNode,
  EcosystemState,
  TradeAssetSymbol,
  Transaction,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Never serve sensitive raw OAuth/credential JSON attachments from /public/assets/aistudio
  app.use((req, res, next) => {
    if (/\/assets\/aistudio\/client_secret/i.test(req.path)) {
      return res.status(403).json({ error: 'Forbidden credential artifact path.' });
    }
    return next();
  });

  let cachedEco: { data: CloudflareEcosystemData; at: number } | null = null;
  let cachedMarkets: { quotes: Record<TradeAssetSymbol, number>; at: number; source: string } | null = null;

  async function fetchEcosystemCached(force = false): Promise<CloudflareEcosystemData> {
    if (!force && cachedEco && Date.now() - cachedEco.at < 20_000) {
      return cachedEco.data;
    }
    const data = await getCloudflareEcosystemData();
    cachedEco = { data, at: Date.now() };
    return data;
  }

  function mergeCloudflareIntoState(base: EcosystemState, eco: CloudflareEcosystemData): EcosystemState {
    if (!eco.configured) return base;

    const cfLeadIds = new Set(eco.crm.leads.map((l) => l.id));
    const localOnlyLeads = base.leads.filter((l) => !cfLeadIds.has(l.id) && !l.source?.startsWith('Cloudflare'));
    const mergedLeads = [...eco.crm.leads, ...localOnlyLeads];

    const cfTxs: Transaction[] = [
      ...eco.wallets.payments.map((p): Transaction => ({
        id: p.id,
        type: 'deposit',
        amount: p.amountOnchain,
        asset: 'USDT',
        note: `${p.network} · ${p.detail || p.reference} (${p.status})`,
        status: p.status === 'rejected' ? 'failed' : 'completed',
        time: p.createdAt.slice(0, 16).replace('T', ' '),
      })),
      ...eco.wallets.orders.map((o): Transaction => ({
        id: o.orderId,
        type: 'deposit',
        amount: o.totalUsd,
        asset: 'USD',
        note: `${o.channel} · ${o.customerEmail} (${o.status})`,
        status: o.status.toUpperCase().includes('PAID') ? 'completed' : 'pending',
        time: o.createdAt.slice(0, 16).replace('T', ' '),
      })),
    ];
    const cfTxIds = new Set(cfTxs.map((t) => t.id));
    const localOnlyTxs = base.txs.filter((t) => !cfTxIds.has(t.id));

    const zoneNodes: DeviceNode[] = eco.zones.map((z, i) => ({
      id: `CF-ZONE-${i + 1}`,
      name: `Cloudflare Zone: ${z.name}`,
      region: 'Global Edge',
      gridX: 14 + ((i * 15) % 40),
      gridY: 6 + ((i * 4) % 10),
      status: z.paused ? 'warning' : z.status === 'active' ? 'online' : 'warning',
      latencyMs: 0,
      loadPct: 0,
    }));
    const d1Nodes: DeviceNode[] = eco.d1Databases.map((d, i) => ({
      id: `CF-D1-${i + 1}`,
      name: `Cloudflare D1: ${d.name}`,
      region: 'D1 Edge SQL',
      gridX: 25 + ((i * 9) % 30),
      gridY: 8 + ((i * 3) % 10),
      status: 'online',
      latencyMs: 0,
      loadPct: Math.min(100, Math.round(d.fileSize / 10000)),
    }));
    const workerNodes: DeviceNode[] = eco.workers.slice(0, 6).map((w, i) => ({
      id: `CF-WRK-${i + 1}`,
      name: `Worker: ${w.id}`,
      region: 'Cloudflare Workers',
      gridX: 10 + ((i * 11) % 45),
      gridY: 12 + ((i * 2) % 8),
      status: 'online',
      latencyMs: 0,
      loadPct: w.routesCount * 10,
    }));

    const cfAuditIds = new Set(eco.audits.map((a) => a.id));
    const mergedAudits = [...eco.audits, ...base.audits.filter((a) => !cfAuditIds.has(a.id))].slice(0, 60);

    return {
      ...base,
      wallet: {
        usd: base.wallet.usd > 0 ? base.wallet.usd : eco.wallets.settledUsdOrders,
        assets: {
          ...base.wallet.assets,
          USDT: eco.wallets.verifiedUsdtBalance,
        },
      },
      leads: mergedLeads,
      txs: [...cfTxs, ...localOnlyTxs],
      devices: [...zoneNodes, ...d1Nodes, ...workerNodes],
      audits: mergedAudits,
      waCounters: {
        sent: eco.crm.outreach.filter((o) => o.status === 'sent').length,
        delivered: eco.whatsapp.d1MessagesCount,
        replies: eco.whatsapp.d1ConversationsCount,
      },
      settings: {
        ...base.settings,
        baseLeadCount: 0,
        baseVerifiedCount: 0,
        baseQualifiedCount: 0,
        baseActiveCampaigns: 0,
        baseRevenue30d: eco.wallets.settledUsdOrders + eco.wallets.verifiedUsdtBalance,
      },
    };
  }

  // Health & DB state
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      dbReady: true,
    });
  });

  app.get('/api/state', async (_req, res) => {
    const base = loadDb();
    const eco = await fetchEcosystemCached(false);
    res.json(mergeCloudflareIntoState(base, eco));
  });

  app.get('/api/markets', async (_req, res) => {
    if (cachedMarkets && Date.now() - cachedMarkets.at < 25_000) {
      return res.json(cachedMarkets);
    }
    const syms: TradeAssetSymbol[] = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB'];
    const quotes: Record<TradeAssetSymbol, number> = { BTC: 0, ETH: 0, SOL: 0, XRP: 0, BNB: 0 };
    await Promise.all(
      syms.map(async (sym) => {
        try {
          const r = await fetch(`https://api.coinbase.com/v2/prices/${sym}-USD/spot`);
          const j = (await r.json()) as { data?: { amount?: string } };
          const val = Number(j?.data?.amount);
          if (Number.isFinite(val) && val > 0) quotes[sym] = val;
        } catch {
          // Leave 0 if live spot feed unreachable
        }
      })
    );
    cachedMarkets = { quotes, at: Date.now(), source: 'api.coinbase.com' };
    return res.json(cachedMarkets);
  });

  // Wallet transactions
  app.post('/api/wallet/transaction', async (req, res) => {
    const { kind, amount, destination } = req.body ?? {};
    if (kind !== 'deposit' && kind !== 'withdraw' && kind !== 'transfer') {
      return res.status(400).json({ error: 'Invalid transaction type.' });
    }
    const result = mutateWalletTransaction(
      kind,
      Number(amount),
      String(destination || 'Primary Account').slice(0, 120)
    );
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    const eco = await fetchEcosystemCached(false);
    return res.json(mergeCloudflareIntoState(result.state, eco));
  });

  // Digital Asset Exchange trades
  app.post('/api/trade', async (req, res) => {
    const { side, symbol, quantity, unitPrice } = req.body ?? {};
    const validSymbols: TradeAssetSymbol[] = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB'];
    if ((side !== 'buy' && side !== 'sell') || !validSymbols.includes(symbol)) {
      return res.status(400).json({ error: 'Invalid trade side or asset symbol.' });
    }
    const result = mutateTrade(side, symbol, Number(quantity), Number(unitPrice));
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    const eco = await fetchEcosystemCached(false);
    return res.json(mergeCloudflareIntoState(result.state, eco));
  });

  // LeadPulse21 & CRM Leads
  app.post('/api/leads', async (req, res) => {
    const payload = req.body ?? {};
    if (!payload.name || !String(payload.name).trim()) {
      return res.status(400).json({ error: 'Lead name is required.' });
    }
    const { state, lead } = mutateCreateLead(payload);
    const eco = await fetchEcosystemCached(false);
    return res.status(201).json({ state: mergeCloudflareIntoState(state, eco), lead });
  });

  app.patch('/api/leads/:id', async (req, res) => {
    const id = Number(req.params.id);
    const base = loadDb();
    const eco = await fetchEcosystemCached(false);
    const hydrated = mergeCloudflareIntoState(base, eco);
    const targetLead = hydrated.leads.find((l) => l.id === id);

    if (targetLead?.externalId && req.body?.stage) {
      await updateCloudflareAgentLeadStage(targetLead.externalId, req.body.stage);
      cachedEco = null;
    }

    const existsLocally = base.leads.some((l) => l.id === id);
    if (!existsLocally && targetLead) {
      base.leads.unshift({ ...targetLead, ...(req.body ?? {}), id });
      saveDb(base);
      const refreshedEco = await fetchEcosystemCached(true);
      return res.json(mergeCloudflareIntoState(loadDb(), refreshedEco));
    }

    const result = mutateUpdateLead(id, req.body ?? {});
    if (result.error) {
      return res.status(404).json({ error: result.error });
    }
    return res.json(mergeCloudflareIntoState(result.state, eco));
  });

  app.delete('/api/leads/:id', async (req, res) => {
    const id = Number(req.params.id);
    const state = mutateDeleteLead(id);
    const eco = await fetchEcosystemCached(false);
    return res.json(mergeCloudflareIntoState(state, eco));
  });

  // Waterfall enrichment batch runner
  app.post('/api/leads/enrich-all', async (_req, res) => {
    const state = loadDb();
    let updatedCount = 0;
    state.leads = state.leads.map((lead) => {
      if (!lead.enriched) {
        updatedCount += 1;
        return {
          ...lead,
          enriched: true,
          whatsappVerified: true,
          score: Math.min(98, lead.score + 9),
        };
      }
      return lead;
    });
    appendAudit(
      state,
      'Waterfall Engine',
      `Enriched ${updatedCount} pending local B2B lead records`
    );
    const saved = saveDb(state);
    const eco = await fetchEcosystemCached(false);
    return res.json({ state: mergeCloudflareIntoState(saved, eco), updatedCount });
  });

  // Campaigns
  app.post('/api/campaigns', async (req, res) => {
    const { name, industry, region, channel } = req.body ?? {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Campaign name is required.' });
    }
    const state = mutateCreateCampaign({
      name: String(name),
      industry: String(industry || 'Fintech'),
      region: String(region || 'Global'),
      channel,
    });
    const eco = await fetchEcosystemCached(false);
    return res.status(201).json(mergeCloudflareIntoState(state, eco));
  });

  app.post('/api/campaigns/:id/toggle', async (req, res) => {
    const id = Number(req.params.id);
    const state = mutateToggleCampaign(id);
    const eco = await fetchEcosystemCached(false);
    return res.json(mergeCloudflareIntoState(state, eco));
  });

  // WhatsApp Hub
  app.post('/api/whatsapp/send', (req, res) => {
    const { chatId, text } = req.body ?? {};
    const result = mutateWhatsAppMessage(Number(chatId), String(text || ''));
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    return res.json(result.state);
  });

  app.patch('/api/whatsapp/active', (req, res) => {
    const chatId = Number(req.body?.chatId);
    const state = loadDb();
    const target = state.chats.find((c) => c.id === chatId);
    if (!target) {
      return res.status(404).json({ error: 'Chat not found.' });
    }
    target.unread = 0;
    state.activeChat = chatId;
    return res.json(saveDb(state));
  });

  // Points & Rewards
  app.post('/api/points/action', (req, res) => {
    const { action, points, reason, rewardName, creditWallet } = req.body ?? {};
    if (action !== 'earn' && action !== 'redeem' && action !== 'convert') {
      return res.status(400).json({ error: 'Invalid points action.' });
    }
    const result = mutatePointsAction(action, {
      points: Number(points),
      reason,
      rewardName,
      creditWallet: Boolean(creditWallet),
    });
    if (result.error) {
      return res.status(400).json({ error: result.error });
    }
    return res.json(result.state);
  });

  // Automation Rules
  app.post('/api/automation/:key/toggle', (req, res) => {
    const { key } = req.params;
    const state = loadDb();
    const rule = state.automationRules.find((r) => r.key === key);
    if (!rule) {
      return res.status(404).json({ error: 'Automation rule not found.' });
    }
    rule.enabled = !rule.enabled;
    appendAudit(
      state,
      'PlayBeat Admin',
      `Automation rule "${rule.name}" switched ${rule.enabled ? 'ON' : 'OFF'}`
    );
    return res.json(saveDb(state));
  });

  // Notifications
  app.post('/api/notifications/read-all', (_req, res) => {
    const state = loadDb();
    state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
    return res.json(saveDb(state));
  });

  // Security & Sessions
  app.delete('/api/security/sessions/:id', (req, res) => {
    const { id } = req.params;
    const state = loadDb();
    const target = state.sessions.find((s) => s.id === id);
    if (!target) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    if (target.current) {
      return res.status(400).json({ error: 'Cannot revoke active primary workstation session.' });
    }
    state.sessions = state.sessions.filter((s) => s.id !== id);
    appendAudit(
      state,
      'PlayBeat Admin',
      `Revoked remote session ${target.device} (${target.ip})`,
      'warning'
    );
    return res.json(saveDb(state));
  });

  // Settings
  app.patch('/api/settings', (req, res) => {
    const state = loadDb();
    const body = req.body ?? {};
    state.settings = {
      ...state.settings,
      ...(typeof body.organization === 'string' && { organization: body.organization.trim() }),
      ...(typeof body.domain === 'string' && { domain: body.domain.trim() }),
      ...(body.plan && { plan: body.plan }),
      ...(body.baseCurrency && { baseCurrency: body.baseCurrency }),
      ...(typeof body.twoFactorRequired === 'boolean' && {
        twoFactorRequired: body.twoFactorRequired,
      }),
      ...(typeof body.amlAutoScreening === 'boolean' && {
        amlAutoScreening: body.amlAutoScreening,
      }),
    };
    appendAudit(state, 'PlayBeat Admin', 'Workspace organization & security policy updated');
    return res.json(saveDb(state));
  });

  // Reset local cache and re-sync live Cloudflare truth
  app.post('/api/reset', async (_req, res) => {
    const base = resetDb();
    const eco = await fetchEcosystemCached(true);
    return res.json(mergeCloudflareIntoState(base, eco));
  });

  // Server-Side Gemini AI Intelligence Routes
  app.post('/api/ai/insights', async (_req, res) => {
    const base = loadDb();
    const eco = await fetchEcosystemCached(false);
    const merged = mergeCloudflareIntoState(base, eco);
    const result = await generateExecutiveInsights(merged);
    if (result.error) {
      return res.status(result.statusCode || 502).json({ error: result.error });
    }
    appendAudit(base, 'PlayBeat AI', 'Generated live Gemini executive intelligence report');
    const saved = saveDb(base);
    return res.json({ report: result.report, state: mergeCloudflareIntoState(saved, eco) });
  });

  app.post('/api/ai/score-lead/:id', async (req, res) => {
    const id = Number(req.params.id);
    const base = loadDb();
    const eco = await fetchEcosystemCached(false);
    const merged = mergeCloudflareIntoState(base, eco);
    const targetLead = merged.leads.find((l) => l.id === id);
    if (!targetLead) {
      return res.status(404).json({ error: 'Lead not found.' });
    }
    const result = await scoreAndEnrichLead(targetLead);
    if (result.error) {
      return res.status(result.statusCode || 502).json({ error: result.error });
    }
    const updatedLead = {
      ...targetLead,
      score: result.score ?? targetLead.score,
      enriched: true,
      notes: result.nextAction
        ? `${targetLead.notes ? `${targetLead.notes} | ` : ''}AI Next Action: ${result.nextAction}`
        : targetLead.notes,
    };
    const localIdx = base.leads.findIndex((l) => l.id === id);
    if (localIdx >= 0) {
      base.leads[localIdx] = updatedLead;
    } else {
      base.leads.unshift(updatedLead);
    }
    appendAudit(
      base,
      'PlayBeat AI',
      `Scored lead ${updatedLead.name}: ${updatedLead.score}/100`
    );
    const saved = saveDb(base);
    return res.json({
      state: mergeCloudflareIntoState(saved, eco),
      rationale: result.rationale,
      nextAction: result.nextAction,
      score: updatedLead.score,
    });
  });

  app.post('/api/ai/draft-reply', async (req, res) => {
    const chatId = Number(req.body?.chatId);
    const state = loadDb();
    const chat = state.chats.find((c) => c.id === chatId);
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found.' });
    }
    const result = await draftWhatsAppReply(chat.from, chat.company, chat.msgs);
    if (result.error) {
      return res.status(result.statusCode || 502).json({ error: result.error });
    }
    return res.json({ reply: result.reply });
  });

  // Google OAuth 2.0 Popup Flow (Iframe-Safe SameSite=None + State Nonce)
  const BASE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };

  const STATE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };

  app.get('/api/auth/url', (req, res) => {
    const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
    if (!clientId) {
      return res.status(500).json({
        error: 'GOOGLE_CLIENT_ID is not configured in Settings > Secrets.',
      });
    }

    const scopeMode = typeof req.query['scopeMode'] === 'string' ? req.query['scopeMode'] : 'identity';
    const requestedCallback =
      typeof req.query['callbackPath'] === 'string' &&
      ['/auth/callback', '/api/callback', '/api/callbacl'].includes(req.query['callbackPath'])
        ? req.query['callbackPath']
        : '/auth/callback';

    const redirectUri = getRedirectUri(requestedCallback);
    const { state, nonce } = createOAuthState(redirectUri);
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });

    const scope =
      scopeMode === 'gcp'
        ? 'openid email profile https://www.googleapis.com/auth/cloud-platform.read-only'
        : 'openid email profile';

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope,
      access_type: 'offline',
      include_granted_scopes: 'true',
      prompt: 'consent',
      state,
    });

    return res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      redirectUri,
      scope,
    });
  });

  app.get(['/auth/callback', '/auth/callback/', '/api/callback', '/api/callbacl'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

    const stateCheck = consumeOAuthState(state, stateNonce);
    if (error || !code || !stateCheck.valid) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
      return;
    }

    try {
      const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
      const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
      if (!clientId || !clientSecret) {
        throw new Error('Google OAuth secrets are not configured.');
      }

      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: stateCheck.redirectUri || getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        scope?: string;
        error_description?: string;
        error?: string;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const grantedScopes = typeof tokenData.scope === 'string'
        ? tokenData.scope.split(/\s+/).filter(Boolean)
        : [];

      let userProfile: { email: string; name: string; picture?: string } | null = null;
      const profileResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (profileResp.ok) {
        const p = (await profileResp.json()) as { email?: string; name?: string; picture?: string };
        if (p.email) {
          userProfile = {
            email: p.email,
            name: p.name || p.email,
            picture: p.picture,
          };
        }
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionEntry(sessionId, tokenData.access_token, userProfile, grantedScopes);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      const dbState = loadDb();
      appendAudit(
        dbState,
        userProfile?.email || 'Google OAuth',
        `Google OAuth 2.0 verified (${grantedScopes.some((s) => s.includes('cloud-platform')) ? 'Identity + GCP Read-Only' : 'Identity'})`
      );
      saveDb(dbState);

      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err: any) {
      console.error('Google OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, err?.message || 'Token exchange failed'));
    }
  });

  app.get('/api/auth/status', (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const entry = getSessionEntry(sid);
    const gcpCfg = getGcpConfig();
    const grantedScopes = entry?.grantedScopes || [];
    res.json({
      configured: gcpCfg.oauthConfigured,
      connected: Boolean(entry),
      redirectUri: getRedirectUri('/auth/callback'),
      alternateRedirectUris: [
        `${getAppUrl()}/auth/callback`,
        'https://playbeat.digital/api/callbacl',
      ],
      clientId: gcpCfg.clientId || null,
      projectId: gcpCfg.projectId,
      grantedScopes,
      hasCloudScope: grantedScopes.some((s) => s.includes('cloud-platform')),
      user: entry?.user || null,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      return res.status(403).json({ error: 'Forbidden origin' });
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    return res.json({ ok: true });
  });

  // Google Cloud Platform Overview & Telemetry (eternal-concept-516821-r3)
  app.get('/api/gcp/overview', async (req, res) => {
    try {
      const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      const entry = getSessionEntry(sid);
      const overview = await getGcpOverview(
        entry ? { accessToken: entry.accessToken, grantedScopes: entry.grantedScopes } : null
      );
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'GCP overview failed.' });
    }
  });

  // Server-Side Cloudflare Zone (playbeat.digital), DNS & R2 Storage Proxy Routes
  app.get('/api/cloudflare/overview', async (req, res) => {
    try {
      const domain = typeof req.query['domain'] === 'string' ? req.query['domain'] : undefined;
      const overview = await getCloudflareOverview(domain);
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Cloudflare overview failed.' });
    }
  });

  app.post('/api/cloudflare/zone/ensure', async (req, res) => {
    try {
      const domain = typeof req.body?.domain === 'string' ? req.body.domain : 'playbeat.digital';
      const zone = await ensureCloudflareZone(domain);
      const dbState = loadDb();
      appendAudit(dbState, 'Cloudflare Edge', `Connected & verified zone ${zone.name} (${zone.id})`);
      saveDb(dbState);
      const overview = await getCloudflareOverview(zone.name);
      return res.json({ zone, overview });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to add Cloudflare zone.' });
    }
  });

  app.post('/api/cloudflare/dns', async (req, res) => {
    try {
      const { zoneId, type, name, content, proxied, ttl } = req.body ?? {};
      const record = await createCloudflareDnsRecord(String(zoneId || ''), {
        type: String(type || 'A'),
        name: String(name || ''),
        content: String(content || ''),
        proxied: Boolean(proxied),
        ttl: Number(ttl) || 1,
      });
      const dbState = loadDb();
      appendAudit(
        dbState,
        'Cloudflare DNS',
        `Created ${record.type} record ${record.name} -> ${record.content}`
      );
      saveDb(dbState);
      return res.status(201).json({ record });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to create DNS record.' });
    }
  });

  app.delete('/api/cloudflare/dns/:zoneId/:recordId', async (req, res) => {
    try {
      await deleteCloudflareDnsRecord(req.params.zoneId, req.params.recordId);
      const dbState = loadDb();
      appendAudit(
        dbState,
        'Cloudflare DNS',
        `Deleted DNS record ${req.params.recordId} on zone ${req.params.zoneId}`,
        'warning'
      );
      saveDb(dbState);
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to delete DNS record.' });
    }
  });

  app.post('/api/cloudflare/cache/purge', async (req, res) => {
    try {
      const zoneId = String(req.body?.zoneId || '');
      await purgeCloudflareCache(zoneId);
      const dbState = loadDb();
      appendAudit(dbState, 'Cloudflare Edge', `Purged global edge cache for zone ${zoneId}`);
      saveDb(dbState);
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to purge cache.' });
    }
  });

  app.post('/api/cloudflare/r2/buckets', async (req, res) => {
    try {
      const name = String(req.body?.name || '');
      await createR2Bucket(name);
      const dbState = loadDb();
      appendAudit(dbState, 'Cloudflare R2', `Provisioned R2 bucket "${name.trim().toLowerCase()}"`);
      saveDb(dbState);
      return res.status(201).json({ ok: true });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to create R2 bucket.' });
    }
  });

  app.get('/api/cloudflare/r2/objects', async (req, res) => {
    try {
      const bucket = String(req.query['bucket'] || process.env['CLOUDFLARE_R2_BUCKET'] || 'playbeat-digital-assets');
      const objects = await listR2Objects(bucket);
      return res.json({ bucket, objects });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to list R2 objects.' });
    }
  });

  app.post('/api/cloudflare/r2/snapshot', async (req, res) => {
    try {
      const bucket = String(req.body?.bucket || process.env['CLOUDFLARE_R2_BUCKET'] || 'playbeat-digital-assets');
      const dbState = loadDb();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const key = `snapshots/playbeat-ecosystem-${stamp}.json`;
      await putR2Object(bucket, key, JSON.stringify(dbState, null, 2), 'application/json');
      appendAudit(dbState, 'Cloudflare R2', `Backed up ecosystem snapshot to r2://${bucket}/${key}`);
      saveDb(dbState);
      return res.status(201).json({ ok: true, key, bucket });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to upload snapshot to R2.' });
    }
  });

  // Cloudflare CRM, WhatsApp & Wallets Ecosystem Routes
  app.get('/api/cloudflare/ecosystem', async (_req, res) => {
    try {
      const ecosystem = await fetchEcosystemCached(false);
      return res.json(ecosystem);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Cloudflare ecosystem sync failed.' });
    }
  });

  app.post('/api/cloudflare/sync', async (_req, res) => {
    try {
      const ecosystem = await fetchEcosystemCached(true);
      const base = loadDb();
      if (ecosystem.configured) {
        appendAudit(
          base,
          'Cloudflare Sync',
          `Synced ${ecosystem.crm.leads.length} CRM leads, ${ecosystem.wallets.rails.length} wallet rails, ${ecosystem.zones.length} zones`
        );
        saveDb(base);
      }
      return res.json({
        ecosystem,
        state: mergeCloudflareIntoState(base, ecosystem),
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Cloudflare force sync failed.' });
    }
  });

  // Meta Business Portfolio, Conversions API & WhatsApp Cloud API Proxy Routes
  app.get('/api/meta/overview', async (_req, res) => {
    try {
      const eco = await fetchEcosystemCached(false);
      const overview = await getMetaOverview(eco.whatsapp);
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Meta Graph overview failed.' });
    }
  });

  app.post('/api/meta/sync', async (_req, res) => {
    try {
      const eco = await fetchEcosystemCached(true);
      const overview = await getMetaOverview(eco.whatsapp);
      const dbState = loadDb();
      appendAudit(
        dbState,
        'Meta Graph API',
        overview.graphStatus === 'verified'
          ? `Verified System User ${overview.systemUser.id}: ${overview.verifiedPages.length} Pages, ${overview.verifiedWabas.length} WABAs, ${overview.verifiedCatalogs.length} Catalogs`
          : `Meta sync probe (${overview.graphStatus}): ${overview.graphError?.message || 'Pending configuration'}`,
        overview.graphStatus === 'verified' ? 'info' : 'warning'
      );
      saveDb(dbState);
      return res.json({ overview, state: mergeCloudflareIntoState(loadDb(), eco) });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Meta Graph sync failed.' });
    }
  });

  app.post('/api/meta/capi/event', async (req, res) => {
    try {
      const eco = await fetchEcosystemCached(false);
      const body = req.body ?? {};
      const result = await sendMetaConversionsEvent(
        {
          datasetId: typeof body.datasetId === 'string' ? body.datasetId : undefined,
          eventName: String(body.eventName || 'Lead'),
          value: body.value !== undefined ? Number(body.value) : undefined,
          currency: typeof body.currency === 'string' ? body.currency : 'USD',
          email: typeof body.email === 'string' ? body.email : undefined,
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          externalId: typeof body.externalId === 'string' ? body.externalId : undefined,
          eventSourceUrl: typeof body.eventSourceUrl === 'string' ? body.eventSourceUrl : undefined,
          actionSource: typeof body.actionSource === 'string' ? body.actionSource : 'website',
          testEventCode: typeof body.testEventCode === 'string' ? body.testEventCode : undefined,
        },
        eco.whatsapp
      );
      const dbState = loadDb();
      appendAudit(
        dbState,
        'Meta Conversions API',
        result.ok
          ? `Dispatched ${result.eventName} (${result.eventId}) to Dataset ${result.datasetId} (received: ${result.eventsReceived})`
          : `CAPI dispatch blocked for ${result.datasetId}: ${result.error?.message || 'Unknown error'}`,
        result.ok ? 'info' : 'warning'
      );
      saveDb(dbState);
      return res.status(result.ok ? 200 : 502).json(result);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Conversions API dispatch failed.' });
    }
  });

  app.post('/api/meta/whatsapp/send', async (req, res) => {
    try {
      const eco = await fetchEcosystemCached(false);
      const body = req.body ?? {};
      const result = await sendWhatsAppCloudMessage(
        {
          phoneNumberId: typeof body.phoneNumberId === 'string' ? body.phoneNumberId : undefined,
          to: String(body.to || ''),
          mode: body.mode === 'template' ? 'template' : 'text',
          body: typeof body.body === 'string' ? body.body : undefined,
          templateName: typeof body.templateName === 'string' ? body.templateName : undefined,
          languageCode: typeof body.languageCode === 'string' ? body.languageCode : undefined,
        },
        eco.whatsapp
      );
      const dbState = loadDb();
      appendAudit(
        dbState,
        'WhatsApp Cloud API',
        result.ok
          ? `Sent WhatsApp ${body.mode === 'template' ? 'template' : 'message'} to +${result.to} (${result.messageId || 'accepted'})`
          : `WhatsApp Cloud send failed for +${result.to}: ${result.error?.message || 'Unknown error'}`,
        result.ok ? 'info' : 'warning'
      );
      saveDb(dbState);
      return res.status(result.ok ? 200 : 502).json(result);
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'WhatsApp Cloud API send failed.' });
    }
  });

  // Server-Side Polar.sh Verified Gateway Proxy Routes
  app.get('/api/polar/overview', async (_req, res) => {
    try {
      const overview = await getPolarVerifiedOverview();
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Polar verification failed.' });
    }
  });

  // Polar catalog mutation is permanently disabled by PlayBeat financial policy.
  app.all('/api/polar/products', (_req, res) => {
    return res.status(403).json({
      error: 'POLAR_CATALOG_MUTATION_DISABLED',
      message: 'Polar is payments-only. Product, price, discount and catalog mutations are disabled.',
    });
  });

  app.post('/api/polar/checkout', async (req, res) => {
    try {
      const productId = String(req.body?.productId || '').trim();
      const quoteRef = String(req.body?.quoteRef || '').trim();
      const clientAccepted = req.body?.clientAccepted === true;
      const rawEmail = typeof req.body?.customerEmail === 'string' ? req.body.customerEmail.trim() : '';
      if (!clientAccepted || !quoteRef) {
        return res.status(403).json({ error: 'CHECKOUT_REQUIRES_ACCEPTED_QUOTE', message: 'A written client acceptance and accepted quoteRef are required before checkout.' });
      }
      if (!rawEmail || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(rawEmail)) {
        return res.status(400).json({ error: 'A valid customer email is required.' });
      }
      const cfToken = (process.env['CLOUDFLARE_API_TOKEN'] || '').trim();
      const cfAccount = (process.env['CLOUDFLARE_ACCOUNT_ID'] || '').trim();
      const salesDb = (process.env['SALES_AGENT_D1_ID'] || '6d05b990-0dbc-4a7a-b416-0cab5cd8aea9').trim();
      if (!cfToken || !cfAccount) {
        return res.status(503).json({ error: 'QUOTE_LEDGER_UNAVAILABLE', message: 'Cloudflare D1 credentials are required to verify accepted quotations.' });
      }
      const ledgerResponse = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAccount}/d1/database/${salesDb}/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: 'SELECT id,sku,price,status FROM quotes WHERE reference=? LIMIT 1', params: [quoteRef] }),
      });
      const ledgerPayload = await ledgerResponse.json() as any;
      if (!ledgerResponse.ok || !ledgerPayload.success) {
        return res.status(503).json({ error: 'QUOTE_LEDGER_UNAVAILABLE' });
      }
      const acceptedQuote = ledgerPayload.result?.[0]?.results?.[0];
      if (!acceptedQuote || String(acceptedQuote.status).toLowerCase() !== 'accepted') {
        return res.status(403).json({ error: 'QUOTE_NOT_ACCEPTED', message: 'The quote reference does not have accepted status in the sales ledger.' });
      }
      const successUrl = `${getAppUrl()}/?polar_checkout=success&checkout_id={CHECKOUT_ID}`;
      const session = await createPolarCheckoutSession({
        productId,
        successUrl,
        customerEmail: rawEmail,
      });
      if (!session.url.startsWith('https://')) {
        throw new Error('Polar returned an invalid checkout URL.');
      }
      const dbState = loadDb();
      appendAudit(dbState, 'Polar Gateway', `Created checkout ${session.id} for accepted quote ${quoteRef}`);
      saveDb(dbState);
      return res.status(201).json({ ...session, quoteRef, sku: acceptedQuote.sku });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Failed to create Polar checkout.' });
    }
  });

  // Verified Storefront Catalog (Cloudflare KV pb:catalog:v1 + GitHub uzzirulzz-cyber/storefulhistorylnew)
  app.get('/api/storefront/overview', async (_req, res) => {
    try {
      const overview = await getVerifiedStorefrontOverview(false);
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Storefront verification failed.' });
    }
  });

  app.post('/api/storefront/sync', async (_req, res) => {
    try {
      const overview = await getVerifiedStorefrontOverview(true);
      const dbState = loadDb();
      appendAudit(
        dbState,
        'Storefront Sync',
        `Verified ${overview.counts.digitalProducts} digital SKUs & ${overview.counts.businessServices} services from ${overview.github.repo}`
      );
      saveDb(dbState);
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Storefront refresh failed.' });
    }
  });

  app.get('/api/storefront/catalog', async (req, res) => {
    try {
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : '';
      const category = typeof req.query['category'] === 'string' ? req.query['category'] : 'all';
      const maxPriceRaw = Number(req.query['maxPriceUsd']);
      const limit = Number(req.query['limit']) || 24;
      const offset = Number(req.query['offset']) || 0;
      const result = await queryVerifiedStorefrontProducts({
        q,
        category,
        ...(Number.isFinite(maxPriceRaw) && maxPriceRaw > 0 ? { maxPriceUsd: maxPriceRaw } : {}),
        limit,
        offset,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Catalog query failed.' });
    }
  });

  // Qatom Agentic Commerce (qatom.ai / pay.m.todaq.net / mcp.m.todaq.net) + /llms.txt
  app.get('/llms.txt', async (_req, res) => {
    try {
      const text = await generateQatomLlmsTxt(getAppUrl());
      return res
        .status(200)
        .set('Cache-Control', 'public, max-age=120')
        .type('text/plain; charset=utf-8')
        .send(text);
    } catch (err: any) {
      return res.status(500).type('text/plain').send(`Error generating llms.txt: ${err?.message || 'Unknown'}`);
    }
  });

  app.get('/api/qatom/overview', async (_req, res) => {
    try {
      const overview = await getQatomOverview(getAppUrl());
      return res.json(overview);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Qatom overview failed.' });
    }
  });

  const handleQatomCatalogSearch = async (req: express.Request, res: express.Response) => {
    try {
      const input = req.method === 'GET' ? req.query : req.body ?? {};
      const allowed = new Set(['query', 'kind', 'max_price_usd', 'limit']);
      const unknown = Object.keys(input).filter((k) => !allowed.has(k));
      if (unknown.length > 0) {
        return res.status(400).json({
          error: {
            code: 'unknown_parameter',
            message: `Unsupported parameter(s): ${unknown.join(', ')}`,
            accepts: Array.from(allowed),
          },
        });
      }

      const queryStr = typeof input['query'] === 'string' ? input['query'].trim() : '';
      const kind = typeof input['kind'] === 'string' ? input['kind'].trim().toLowerCase() : 'digital';
      const limit = Math.min(Math.max(Number(input['limit']) || 8, 1), 25);
      const maxPrice = Number(input['max_price_usd']);

      const catalog = await loadVerifiedStorefrontCatalog(false);

      if (kind === 'services') {
        const services = catalog.businessServices
          .filter((s) => {
            if (Number.isFinite(maxPrice) && maxPrice > 0 && s.optionalUsd > maxPrice) return false;
            if (!queryStr) return true;
            return `${s.name} ${s.sku} ${s.category} ${s.shortDescription}`
              .toLowerCase()
              .includes(queryStr.toLowerCase());
          })
          .slice(0, limit);
        return res.json({
          result: { kind: 'services', count: services.length, items: services },
          summary: `Returned ${services.length} verified PlayBeat business services.`,
          inputs: { query: queryStr, kind, limit },
        });
      }

      if (kind === 'livetv') {
        const channels = catalog.liveTvChannels
          .filter((c) => {
            if (!queryStr) return true;
            return `${c.name} ${c.category} ${c.country} ${c.tagline}`
              .toLowerCase()
              .includes(queryStr.toLowerCase());
          })
          .slice(0, limit);
        return res.json({
          result: { kind: 'livetv', count: channels.length, items: channels },
          summary: `Returned ${channels.length} verified PlayBeat LIVE TV channels.`,
          inputs: { query: queryStr, kind, limit },
        });
      }

      const found = await queryVerifiedStorefrontProducts({
        q: queryStr,
        ...(Number.isFinite(maxPrice) && maxPrice > 0 ? { maxPriceUsd: maxPrice } : {}),
        limit,
        offset: 0,
      });

      return res.json({
        result: {
          kind: 'digital',
          totalMatches: found.total,
          count: found.items.length,
          items: found.items.map((item) => ({
            sku: item.sku,
            publicCode: item.publicCode,
            name: item.name,
            platform: item.platform,
            category: item.category,
            priceUsd: item.priceUsd,
            pricePkr: item.pricePkr,
            stockStatus: item.stockStatus,
            productUrl: item.productUrl,
            source: item.source,
          })),
        },
        summary: `Found ${found.total} verified digital catalog products (${found.items.length} shown).`,
        inputs: { query: queryStr, kind: 'digital', limit },
      });
    } catch (err: any) {
      return res.status(500).json({ error: { code: 'internal_error', message: err?.message || 'Catalog search error' } });
    }
  };

  app.get('/api/qatom/catalog-search', handleQatomCatalogSearch);
  app.post('/api/qatom/catalog-search', handleQatomCatalogSearch);

  app.post('/api/qatom/feedback', (req, res) => {
    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const rating = body.rating === undefined ? 5 : Number(body.rating);
    if (message.length < 3 || message.length > 500) {
      return res.status(400).json({
        error: {
          code: 'wrong_input',
          message: 'message must be between 3 and 500 characters.',
          accepts: ['message', 'rating'],
        },
      });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({
        error: {
          code: 'bad_value',
          message: 'rating must be an integer between 1 and 5.',
        },
      });
    }

    const dbState = loadDb();
    appendAudit(
      dbState,
      'Qatom Agent Feedback',
      `[${rating}/5] ${message.slice(0, 140)}`
    );
    saveDb(dbState);

    return res.status(201).json({
      result: {
        recorded: true,
        rating,
        message,
        recordedAt: new Date().toISOString(),
      },
      summary: `Feedback recorded (${rating}/5). Thank you for helping PlayBeat Digital improve.`,
    });
  });

  app.post('/api/qatom/fulfil/service-quote', async (req, res) => {
    const authCheck = verifyQatomFulfilmentBearer(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(401).json({ error: { code: 'unauthorized', message: authCheck.reason } });
    }

    const body = req.body ?? {};
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const companyName = typeof body.company_name === 'string' ? body.company_name.trim() : 'Client Organization';
    const currency = body.currency === 'PKR' ? 'PKR' : 'USD';

    if (!sku) {
      return res.status(400).json({
        error: { code: 'item_required', message: 'sku is required.', accepts: ['sku', 'company_name', 'currency'] },
      });
    }

    const catalog = await loadVerifiedStorefrontCatalog(false);
    const service = catalog.businessServices.find(
      (s) => s.sku.toLowerCase() === sku.toLowerCase() || s.id.toLowerCase() === sku.toLowerCase()
    );
    if (!service) {
      return res.status(404).json({
        error: { code: 'not_found', message: `No confirmed PlayBeat service found for SKU "${sku}".` },
      });
    }

    const quoteId = `PB-QATOM-${Date.now().toString(36).toUpperCase()}`;
    const dbState = loadDb();
    appendAudit(dbState, 'Qatom Fulfilment', `Issued Qatom quote ${quoteId} for ${service.sku} (${companyName})`);
    saveDb(dbState);

    return res.json({
      result: {
        quoteId,
        issuedTo: companyName,
        sku: service.sku,
        name: service.name,
        packageLevel: service.packageLevel,
        deliveryTime: service.deliveryTime,
        price: currency === 'PKR' ? service.recommendedPkr : service.optionalUsd,
        currency,
        deliverables: service.deliverables,
        source: service.source,
        issuedAt: new Date().toISOString(),
      },
      summary: `Issued verified quote ${quoteId} for ${service.name} (${currency} ${currency === 'PKR' ? service.recommendedPkr.toLocaleString() : service.optionalUsd.toLocaleString()}).`,
    });
  });

  app.post('/api/qatom/fulfil/sku-verify', async (req, res) => {
    const authCheck = verifyQatomFulfilmentBearer(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(401).json({ error: { code: 'unauthorized', message: authCheck.reason } });
    }

    const sku = typeof req.body?.sku === 'string' ? req.body.sku.trim() : '';
    if (!sku) {
      return res.status(400).json({
        error: { code: 'item_required', message: 'sku is required.', accepts: ['sku'] },
      });
    }

    const catalog = await loadVerifiedStorefrontCatalog(false);
    const product = catalog.digitalProducts.find(
      (p) => p.sku.toLowerCase() === sku.toLowerCase() || p.publicCode.toLowerCase() === sku.toLowerCase()
    );
    if (!product) {
      return res.status(404).json({
        error: { code: 'not_found', message: `SKU "${sku}" not found in confirmed storefront catalog.` },
      });
    }

    return res.json({
      result: {
        sku: product.sku,
        publicCode: product.publicCode,
        name: product.name,
        platform: product.platform,
        region: product.region,
        priceUsd: product.priceUsd,
        pricePkr: product.pricePkr,
        stockCount: product.stockCount,
        stockStatus: product.stockStatus,
        supplierVerified: product.supplierVerified,
        source: product.source,
        verifiedAt: new Date().toISOString(),
      },
      summary: `${product.name} (${product.publicCode}) is ${product.stockStatus} at $${product.priceUsd.toFixed(2)} USD.`,
    });
  });

  // Frontend middleware / static dist
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

export const appPromise = bootstrap();

if (!process.env.VERCEL) {
  appPromise.then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`PLAYBEAT GLOBAL ECOSYSTEM server running on http://0.0.0.0:${PORT}`);
    });
  }).catch((err) => {
    console.error('Failed to start PlayBeat server:', err);
    process.exit(1);
  });
}
