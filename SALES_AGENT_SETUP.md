# PlayBeat Sales Agent — Operational Setup (nxtgen control plane)

This repository runs the PlayBeat sales agent: email + WhatsApp inbox and
outbound channels, plus a scheduled operations cycle.

## 1. Schedule

`.github/workflows/sales-agent.yml` runs at 00:00, 08:00 and 16:00 PKT
(03:00, 11:00 and 19:00 UTC). The workflow calls
`npx tsx salesagent/cycle.ts`.

## 2. Required GitHub Actions secrets

Add these under Repository Settings → Secrets and variables → Actions.

| Secret | Purpose |
|---|---|
| CLOUDFLARE_API_TOKEN | D1 ledger and inbox access |
| CLOUDFLARE_ACCOUNT_ID | Cloudflare account |
| MAIL_BRIDGE_URL | Mail bridge endpoint |
| MAIL_BRIDGE_TOKEN | Mail bridge bearer token |
| META_ACCESS_TOKEN | WhatsApp Cloud API |
| META_WA_PHONE_NUMBER_ID | WhatsApp sender phone ID |
| META_WEBHOOK_VERIFY_TOKEN | Meta webhook verification |
| OWNER_REPORT_EMAIL | Daily report recipient |

Optional: RESEND_API_KEY, SENDER_FROM, META_WABA_ID, TRONGRID_API_KEY,
IMAP_HOST, IMAP_PORT, IMAP_USER, IMAP_PASS.

Never paste secrets into source files or commit them. Rotate any credential
previously exposed in chat.

## 3. Channel architecture

- Email inbound: Cloudflare Email Routing → email-inbound Worker → D1
  `playbeat-crm.Message`.
- Email outbound: `POST /api/email/send` → mail bridge (Resend).
- WhatsApp inbound: Meta webhook → `POST /api/meta/webhook` → D1.
- WhatsApp outbound: WhatsApp Cloud API.
- Sales ledger: D1 `playbeat-sales-agent`; CRM inbox: D1 `playbeat-crm`.

## 4. WhatsApp webhook

Callback URL: `https://<deployed-app-host>/api/meta/webhook`.
Use the same META_WEBHOOK_VERIFY_TOKEN in the GitHub secret and Meta dashboard,
then subscribe to the WhatsApp `messages` field.

## 5. Financial guardrails

- Polar is payments-only. Never mutate Polar products, prices, discounts or
  catalog entries. Catalog mutation routes must remain blocked.
- Create a Polar checkout only after written client acceptance and an accepted
  quote reference.
- A verified sale requires an invoice ledger row, exact TRC-20 amount match,
  at least 15 confirmations, and one-to-one correspondence.
- Owner deposits, unmatched transfers and unpaid quotes are pipeline, not revenue.
- Never fabricate outreach, replies, sends, payment matches or missed runs.
- Follow-up limits: 20 sends per run and 60 per day.
- If send failures exceed 50% in a run, pause follow-ups and report the failure.

## 6. DNS safety

Do not replace Cloudflare Email Routing MX, SPF, DKIM (`cf2024-1`) or DMARC
records. Restore Resend DKIM using the exact records displayed in the Resend
dashboard; do not guess DNS values.

## 7. Current API contract

The intended endpoints are:
- GET /api/sales/channels
- GET /api/email/inbox?limit=50
- GET /api/email/message/:id
- POST /api/email/draft
- POST /api/email/send
- GET /api/whatsapp/inbox
- POST /api/whatsapp/reply
- GET and POST /api/meta/webhook
- POST /api/polar/checkout
- POST /api/polar/products remains blocked (403)

Before enabling the scheduled workflow, confirm the cycle implementation and
all required secrets exist. Do not run an incomplete workflow.
