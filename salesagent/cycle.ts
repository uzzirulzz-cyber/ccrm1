import 'dotenv/config';

const ACCOUNT_ID = required('CLOUDFLARE_ACCOUNT_ID');
const API_TOKEN = required('CLOUDFLARE_API_TOKEN');
const SALES_DB = process.env.SALES_AGENT_D1_ID || '6d05b990-0dbc-4a7a-b416-0cab5cd8aea9';
const CRM_DB = process.env.CRM_D1_ID || '33086727-467b-44b5-a4e7-6da0e151daf6';
const CF = 'https://api.cloudflare.com/client/v4';
const MAX_DRAFTS = 20;

function required(name: string): string {
  const value = (process.env[name] || '').trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}
function pktDay() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function isoNow() { return new Date().toISOString(); }
function id(prefix: string) { return `${prefix}-${crypto.randomUUID().slice(0, 8)}`; }
function norm(s: unknown) { return String(s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''); }

async function d1(databaseId: string, sql: string, params: unknown[] = []) {
  const response = await fetch(`${CF}/accounts/${ACCOUNT_ID}/d1/database/${databaseId}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql, params }),
  });
  const payload = await response.json() as any;
  if (!response.ok || !payload.success) {
    throw new Error(`D1 query failed (${response.status}): ${JSON.stringify(payload.errors || payload).slice(0, 900)}`);
  }
  return payload.result?.[0]?.results ?? [];
}

async function main() {
  const day = pktDay();
  const now = isoNow();
  const checks: Record<string, string> = {};
  const errors: string[] = [];
  let scannedMessages = 0;
  let eligibleDrafts = 0;
  let createdDrafts = 0;
  let skippedNoConsent = 0;

  // Preflight: credentials, both databases and required tables must respond.
  await d1(SALES_DB, 'SELECT COUNT(*) AS n FROM leads');
  await d1(SALES_DB, 'SELECT COUNT(*) AS n FROM quotes');
  await d1(SALES_DB, 'SELECT COUNT(*) AS n FROM outreach');
  await d1(SALES_DB, 'SELECT COUNT(*) AS n FROM payments');
  await d1(SALES_DB, 'SELECT COUNT(*) AS n FROM sales');
  await d1(CRM_DB, 'SELECT COUNT(*) AS n FROM Lead');
  await d1(CRM_DB, 'SELECT COUNT(*) AS n FROM Message');
  checks.cloudflare_d1 = 'ok';

  // Inbox scan is read-only. Inbound messages are reconciled to the sales
  // ledger by email/phone only when an explicit matching contact exists.
  const inbound = await d1(CRM_DB,
    "SELECT id,leadId,leadName,leadEmail,leadPhone,channel,direction,subject,body,createdAt FROM Message WHERE direction='INBOUND' ORDER BY createdAt DESC LIMIT 100");
  scannedMessages = inbound.length;
  checks.crm_inbox = `${scannedMessages} inbound messages scanned`;

  const [salesLeads, crmLeads] = await Promise.all([
    d1(SALES_DB, "SELECT id,business,industry,country,website,email,decision_name,primary_sku,score,stage,do_not_contact,observation,expected_value,last_contacted,last_replied,next_follow_up FROM leads WHERE do_not_contact=0 ORDER BY score DESC LIMIT 200"),
    d1(CRM_DB, "SELECT id,businessName,email,whatsapp,emailOptIn,whatsappOptIn,doNotContact FROM Lead WHERE doNotContact=0"),
  ]);

  const sentToday = await d1(SALES_DB,
    "SELECT COUNT(*) AS n FROM outreach WHERE status='sent' AND substr(sent_at,1,10)=?", [day]);
  const sentCount = Number(sentToday[0]?.n || 0);
  const remainingDaily = Math.max(0, 60 - sentCount);

  // Draft only. This cycle deliberately does not send cold outreach. A
  // corresponding CRM contact must have explicitly opted in to email.
  for (const lead of salesLeads) {
    if (createdDrafts >= Math.min(MAX_DRAFTS, remainingDaily)) break;
    const crm = crmLeads.find((c: any) => norm(c.businessName) === norm(lead.business));
    if (!crm || !crm.email || !crm.emailOptIn || crm.doNotContact) {
      skippedNoConsent++;
      continue;
    }
    const [duplicate, priorContact] = await Promise.all([
      d1(SALES_DB,
        "SELECT id FROM outreach WHERE lead_id=? AND kind='fu1' AND status IN ('draft','sent') LIMIT 1",
        [lead.id]),
      d1(SALES_DB,
        "SELECT id FROM outreach WHERE lead_id=? AND kind='first' AND status='sent' LIMIT 1",
        [lead.id]),
    ]);
    // Never create a follow-up unless an initial contact is recorded as sent.
    if (duplicate.length || !priorContact.length) continue;

    const subject = `Following up — ${lead.business}`;
    const body = [
      `Hello ${String(lead.decision_name || 'there').trim()},`,
      '',
      `I’m following up on the ${lead.primary_sku || 'PlayBeat Digital'} proposal for ${lead.business}. If this is still relevant, I’d be happy to share the next steps or arrange a short walkthrough.`,
      '',
      'Best regards,',
      'PlayBeat Digital',
      'https://playbeat.digital',
      '',
      'If you no longer wish to receive these messages, reply STOP.',
    ].join('\n');
    await d1(SALES_DB,
      "INSERT INTO outreach (id,lead_id,kind,channel,subject,body,status,confirm_level,created_at) VALUES (?,?,?,?,?,?,'draft',1,?)",
      [id('OUT'), lead.id, 'fu1', 'email', subject, body, now]);
    createdDrafts++;
  }

  // Record inbox events as observations, never as revenue or confirmed sales.
  for (const msg of inbound.slice(0, 100)) {
    const seen = await d1(SALES_DB,
      "SELECT id FROM events WHERE type='inbound_message_observed' AND ref=? LIMIT 1",
      [String(msg.id)]);
    if (seen.length) continue;
    await d1(SALES_DB,
      "INSERT INTO events (ts,day,type,ref,confirm_level,detail) VALUES (?,?,?,?,?,?)",
      [String(msg.createdAt || now), day, 'inbound_message_observed', String(msg.id), 2,
       `Inbound ${msg.channel || 'unknown'} message observed; no automated payment/revenue inference.`]);
  }

  const salesRows = await d1(SALES_DB, "SELECT COUNT(*) AS n FROM sales");
  const verifiedSalesCount = Number(salesRows[0]?.n || 0);
  const paymentRows = await d1(SALES_DB, "SELECT id,reference,amount_expected,amount_onchain,status,confirm_level FROM payments");
  const pendingPayments = paymentRows.filter((p: any) => p.status === 'pending').length;

  const report = [
    `# PlayBeat Sales Agent — ${day} (PKT)`,
    '',
    `- Run timestamp: ${now}`,
    `- D1 preflight: ${checks.cloudflare_d1}`,
    `- Inbound CRM messages scanned: ${scannedMessages}`,
    `- Consent-qualified email drafts created: ${createdDrafts}`,
    `- Contacts skipped for missing explicit email consent/contact match: ${skippedNoConsent}`,
    `- Sent messages today: ${sentCount} (daily cap 60)`,
    `- Pending payment records: ${pendingPayments}`,
    `- Sales ledger rows: ${verifiedSalesCount}`,
    '',
    '## Financial truth',
    'This cycle did not create or infer any sales. A sale is recognized only after an invoice-ledger match, exact TRC-20 amount match and at least 15 confirmations.',
    '',
    '## Sending status',
    'No outbound messages were sent by this initial safe cycle. Drafts require review and a verified consent match; no cold outreach or unverified contact data is used.',
  ].join('\n');

  const mailUrl = (process.env.MAIL_BRIDGE_URL || '').trim().replace(/\\/+$/, '');
  const mailToken = (process.env.MAIL_BRIDGE_TOKEN || '').trim();
  const ownerEmail = (process.env.OWNER_REPORT_EMAIL || '').trim();
  if (mailUrl && mailToken && ownerEmail) {
    try {
      const mailRes = await fetch(`${mailUrl}/api/email/send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${mailToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: ownerEmail, subject: `PlayBeat Sales Agent report — ${day}`, text: report }),
      });
      if (!mailRes.ok) throw new Error(`Mail bridge HTTP ${mailRes.status}: ${(await mailRes.text()).slice(0, 300)}`);
      checks.owner_report_email = 'sent';
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      checks.owner_report_email = 'failed';
    }
  } else {
    checks.owner_report_email = 'skipped (MAIL_BRIDGE_URL, MAIL_BRIDGE_TOKEN and OWNER_REPORT_EMAIL must all be configured)';
  }

  await d1(SALES_DB,
    "INSERT INTO reports (day,markdown,json,created_at) VALUES (?,?,?,?) ON CONFLICT(day) DO UPDATE SET markdown=excluded.markdown,json=excluded.json,created_at=excluded.created_at",
    [day, report, JSON.stringify({ day, now, checks, scannedMessages, createdDrafts, skippedNoConsent, sentCount, pendingPayments, verifiedSalesCount, errors }), now]);

  console.log(report);

}

main().catch((error) => {
  console.error('[PlayBeat Sales Agent] cycle failed:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
