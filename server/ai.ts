import { GoogleGenAI } from '@google/genai';
import type { AiInsightReport, EcosystemState, Lead } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateExecutiveInsights(state: EcosystemState): Promise<{
  report?: AiInsightReport;
  error?: string;
  statusCode?: number;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      statusCode: 503,
    };
  }

  const runningCampaigns = state.campaigns.filter((c) => c.status === 'Running');
  const qualifiedLeads = state.leads.filter((l) => l.stage === 'Qualified' || l.stage === 'Won');
  const totalPipeline = state.leads
    .filter((l) => l.stage !== 'Lost' && l.stage !== 'Won')
    .reduce((acc, l) => acc + l.dealValue, 0);

  const prompt = `Analyze the following live enterprise telemetry for PLAYBEAT DIGITAL (PRIVATE) LIMITED ("PLAYBEAT GLOBAL ECOSYSTEM") and return concise executive intelligence:
- Available Cash USD: $${state.wallet.usd.toFixed(2)}
- Points Balance: ${state.points.balance} pts
- Active Leads in CRM sample: ${state.leads.length} (Qualified/Won: ${qualifiedLeads.length}, Open Pipeline Value: $${totalPipeline})
- Running Campaigns: ${runningCampaigns.map((c) => `${c.name} (${c.region}, reply rate ${c.replyRate}%, ROI ${c.roiPct}%)`).join('; ')}
- WhatsApp Hub: ${state.waCounters.sent} sent, ${state.waCounters.delivered} delivered, ${state.waCounters.replies} replies
- Infrastructure Nodes: ${state.devices.filter((d) => d.status === 'online').length}/${state.devices.length} online`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction:
        'You are the chief financial and growth intelligence engine for PLAYBEAT GLOBAL ECOSYSTEM. Provide sharp, actionable, quantitative executive insights grounded strictly in the provided telemetry.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Two-sentence executive overview.' },
            leadQualityPct: { type: 'number', description: 'Estimated lead quality score 0-100.' },
            campaignRoiPct: { type: 'number', description: 'Blended campaign ROI percentage.' },
            projectedGrowthPct: { type: 'number', description: 'Projected next-quarter growth percentage.' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  impact: { type: 'string' },
                  module: { type: 'string' },
                },
                required: ['title', 'impact', 'module'],
              },
            },
          },
          required: ['summary', 'leadQualityPct', 'campaignRoiPct', 'projectedGrowthPct', 'recommendations'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return { error: 'Gemini returned an empty response.', statusCode: 502 };
    }
    const parsed = JSON.parse(raw);
    return {
      report: {
        ...parsed,
        generatedAt: new Date().toISOString(),
      },
    };
  } catch (err: any) {
    const message = err?.message || 'Upstream Gemini API request failed.';
    const status = err?.status === 403 || err?.status === 400 ? err.status : 502;
    return { error: message, statusCode: status };
  }
}

export async function scoreAndEnrichLead(lead: Lead): Promise<{
  score?: number;
  rationale?: string;
  nextAction?: string;
  error?: string;
  statusCode?: number;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return { error: 'GEMINI_API_KEY is not configured in Settings > Secrets.', statusCode: 503 };
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Evaluate this B2B lead for PlayBeat Global Ecosystem:
Name: ${lead.name}
Company: ${lead.company}
Country: ${lead.country}
Industry: ${lead.industry}
Stage: ${lead.stage}
Deal Value: $${lead.dealValue}
WhatsApp Verified: ${lead.whatsappVerified}
Notes: ${lead.notes}`,
      system_instruction: 'Score B2B lead quality (1-100) and suggest one concrete next sales action.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: { type: 'integer' },
            rationale: { type: 'string' },
            nextAction: { type: 'string' },
          },
          required: ['score', 'rationale', 'nextAction'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) return { error: 'Empty AI response.', statusCode: 502 };
    const parsed = JSON.parse(raw);
    return {
      score: Math.max(1, Math.min(100, Number(parsed.score) || lead.score)),
      rationale: parsed.rationale,
      nextAction: parsed.nextAction,
    };
  } catch (err: any) {
    return { error: err?.message || 'AI lead scoring failed.', statusCode: 502 };
  }
}

export async function draftWhatsAppReply(
  contactName: string,
  company: string,
  recentMessages: Array<{ direction: string; text: string }>
): Promise<{ reply?: string; error?: string; statusCode?: number }> {
  const ai = getGeminiClient();
  if (!ai) {
    return { error: 'GEMINI_API_KEY is not configured in Settings > Secrets.', statusCode: 503 };
  }

  const transcript = recentMessages
    .slice(-6)
    .map((m) => `${m.direction === 'in' ? contactName : 'PlayBeat Agent'}: ${m.text}`)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Draft a crisp, professional WhatsApp Business reply to ${contactName} (${company}) based on this conversation:\n${transcript}`,
      system_instruction:
        'You represent PlayBeat Digital (Private) Limited. Keep WhatsApp replies under 45 words, helpful, concrete, and ready to send without placeholders.',
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) return { error: 'Empty AI response.', statusCode: 502 };
    return { reply: text };
  } catch (err: any) {
    return { error: err?.message || 'AI reply drafting failed.', statusCode: 502 };
  }
}
