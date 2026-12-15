import crypto from 'node:crypto';
import type { GcpOverview } from '../src/types.ts';

const DEFAULT_GCP_PROJECT_ID = 'eternal-concept-516821-r3';

export const GCP_RESTRICTED_APIS: GcpOverview['restrictedApisCatalog'] = [
  { serviceName: 'adsenseplatform.googleapis.com', label: 'AdSense Platform API', category: 'AI, AdSense & Platform' },
  { serviceName: 'analyticshub.googleapis.com', label: 'Analytics Hub API', category: 'Data & BigQuery' },
  { serviceName: 'apphub.googleapis.com', label: 'App Hub API', category: 'AI, AdSense & Platform' },
  { serviceName: 'appoptimize.googleapis.com', label: 'App Optimize API', category: 'Observability' },
  { serviceName: 'apptopology.googleapis.com', label: 'App Topology API', category: 'Observability' },
  { serviceName: 'bigquery.googleapis.com', label: 'BigQuery API', category: 'Data & BigQuery' },
  { serviceName: 'bigqueryconnection.googleapis.com', label: 'BigQuery Connection API', category: 'Data & BigQuery' },
  { serviceName: 'bigquerydatapolicy.googleapis.com', label: 'BigQuery Data Policy API', category: 'Data & BigQuery' },
  { serviceName: 'bigquerydatatransfer.googleapis.com', label: 'BigQuery Data Transfer API', category: 'Data & BigQuery' },
  { serviceName: 'bigquerymigration.googleapis.com', label: 'BigQuery Migration API', category: 'Data & BigQuery' },
  { serviceName: 'bigqueryreservation.googleapis.com', label: 'BigQuery Reservation API', category: 'Data & BigQuery' },
  { serviceName: 'bigquerystorage.googleapis.com', label: 'BigQuery Storage API', category: 'Data & BigQuery' },
  { serviceName: 'cloudasset.googleapis.com', label: 'Cloud Asset API', category: 'AI, AdSense & Platform' },
  { serviceName: 'dataplex.googleapis.com', label: 'Cloud Dataplex API', category: 'Data & BigQuery' },
  { serviceName: 'logging.googleapis.com', label: 'Cloud Logging API', category: 'Observability' },
  { serviceName: 'monitoring.googleapis.com', label: 'Cloud Monitoring API', category: 'Observability' },
  { serviceName: 'sqladmin.googleapis.com', label: 'Cloud SQL', category: 'Storage & SQL' },
  { serviceName: 'storage-component.googleapis.com', label: 'Cloud Storage', category: 'Storage & SQL' },
  { serviceName: 'storage.googleapis.com', label: 'Cloud Storage API', category: 'Storage & SQL' },
  { serviceName: 'cloudtrace.googleapis.com', label: 'Cloud Trace API', category: 'Observability' },
  { serviceName: 'contactcenteraiplatform.googleapis.com', label: 'Contact Center AI Platform API', category: 'AI, AdSense & Platform' },
  { serviceName: 'dataform.googleapis.com', label: 'Dataform API', category: 'Data & BigQuery' },
  { serviceName: 'designcenter.googleapis.com', label: 'Design Center API', category: 'AI, AdSense & Platform' },
  { serviceName: 'cloudaicompanion.googleapis.com', label: 'Gemini Cloud Assist API', category: 'AI, AdSense & Platform' },
  { serviceName: 'gemini.googleapis.com', label: 'Gemini for Google Cloud API', category: 'AI, AdSense & Platform' },
  { serviceName: 'googleapis.com', label: 'Google Cloud APIs', category: 'AI, AdSense & Platform' },
  { serviceName: 'storage-json.googleapis.com', label: 'Google Cloud Storage JSON API', category: 'Storage & SQL' },
  { serviceName: 'recommender.googleapis.com', label: 'Recommender API', category: 'AI, AdSense & Platform' },
  { serviceName: 'servicemanagement.googleapis.com', label: 'Service Management API', category: 'AI, AdSense & Platform' },
  { serviceName: 'serviceusage.googleapis.com', label: 'Service Usage API', category: 'AI, AdSense & Platform' },
  { serviceName: 'telemetry.googleapis.com', label: 'Telemetry API', category: 'Observability' },
];

export function getGcpConfig() {
  const projectId = (process.env['GOOGLE_CLOUD_PROJECT_ID'] || DEFAULT_GCP_PROJECT_ID).trim();
  const apiKey = (process.env['GOOGLE_CLOUD_API_KEY'] || '').trim();
  const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
  return {
    projectId,
    apiKey,
    clientId,
    clientSecret,
    oauthConfigured: Boolean(clientId && clientSecret),
  };
}

function sha256Prefix(value: string): string {
  return `sha256:${crypto.createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 12)}…`;
}

async function gcpFetchJson<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST';
    accessToken?: string;
    apiKey?: string;
    projectId: string;
    body?: unknown;
  }
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const parsed = new URL(url);
  if (options.apiKey) {
    parsed.searchParams.set('key', options.apiKey);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Goog-User-Project': options.projectId,
  };
  if (options.accessToken) {
    headers['Authorization'] = `Bearer ${options.accessToken}`;
  }
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(parsed.toString(), {
    method: options.method || 'GET',
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const json = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string; status?: string };
  };

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: json?.error?.message || `Google Cloud request failed (${res.status})`,
    };
  }

  return { ok: true, status: res.status, data: json };
}

export async function getGcpOverview(session?: {
  accessToken: string;
  grantedScopes: string[];
} | null): Promise<GcpOverview> {
  const cfg = getGcpConfig();
  const scopes = session?.grantedScopes || [];
  const hasCloudScope = scopes.some((s) => s.includes('cloud-platform') || s.includes('bigquery') || s.includes('monitoring') || s.includes('logging'));

  const result: GcpOverview = {
    verifiedAt: new Date().toISOString(),
    projectId: cfg.projectId,
    apiKeyConfigured: Boolean(cfg.apiKey),
    apiKeyHashPrefix: cfg.apiKey ? sha256Prefix(cfg.apiKey) : null,
    oauthConfigured: cfg.oauthConfigured,
    oauthClientId: cfg.clientId || null,
    oauthConnected: Boolean(session?.accessToken),
    hasCloudScope,
    configuredApisCount: GCP_RESTRICTED_APIS.length,
    restrictedApisCatalog: GCP_RESTRICTED_APIS,
    enabledServices: [],
    storageBuckets: [],
    bigQueryDatasets: [],
    recentLogs: [],
    errors: [],
  };

  if (!session?.accessToken || !hasCloudScope) {
    return result;
  }

  const accessToken = session.accessToken;
  const apiKey = cfg.apiKey || undefined;
  const projectId = cfg.projectId;

  const [servicesRes, bucketsRes, datasetsRes, logsRes] = await Promise.all([
    gcpFetchJson<{
      services?: Array<{ name?: string; state?: string; config?: { title?: string } }>;
    }>(
      `https://serviceusage.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/services?filter=state:ENABLED&pageSize=40`,
      { accessToken, apiKey, projectId }
    ),
    gcpFetchJson<{
      items?: Array<{ id?: string; name?: string; location?: string; storageClass?: string }>;
    }>(
      `https://storage.googleapis.com/storage/v1/b?project=${encodeURIComponent(projectId)}`,
      { accessToken, apiKey, projectId }
    ),
    gcpFetchJson<{
      datasets?: Array<{ id?: string; datasetReference?: { datasetId?: string }; location?: string }>;
    }>(
      `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(projectId)}/datasets?maxResults=25`,
      { accessToken, apiKey, projectId }
    ),
    gcpFetchJson<{
      entries?: Array<{
        timestamp?: string;
        severity?: string;
        logName?: string;
        textPayload?: string;
        jsonPayload?: Record<string, unknown>;
        protoPayload?: { methodName?: string; serviceName?: string };
      }>;
    }>('https://logging.googleapis.com/v2/entries:list', {
      method: 'POST',
      accessToken,
      apiKey,
      projectId,
      body: {
        resourceNames: [`projects/${projectId}`],
        orderBy: 'timestamp desc',
        pageSize: 12,
      },
    }),
  ]);

  if (servicesRes.ok && Array.isArray(servicesRes.data?.services)) {
    result.enabledServices = servicesRes.data.services.map((s) => ({
      name: String(s.name || '').split('/').pop() || String(s.name || ''),
      title: String(s.config?.title || s.name || ''),
      state: String(s.state || 'ENABLED'),
    }));
  } else if (servicesRes.error) {
    result.errors.push(`Service Usage: ${servicesRes.error}`);
  }

  if (bucketsRes.ok && Array.isArray(bucketsRes.data?.items)) {
    result.storageBuckets = bucketsRes.data.items.map((b) => ({
      id: String(b.id || b.name || ''),
      name: String(b.name || ''),
      location: String(b.location || 'US'),
      storageClass: String(b.storageClass || 'STANDARD'),
    }));
  } else if (bucketsRes.error) {
    result.errors.push(`Cloud Storage: ${bucketsRes.error}`);
  }

  if (datasetsRes.ok && Array.isArray(datasetsRes.data?.datasets)) {
    result.bigQueryDatasets = datasetsRes.data.datasets.map((d) => ({
      id: String(d.id || ''),
      datasetId: String(d.datasetReference?.datasetId || d.id || ''),
      location: String(d.location || 'US'),
    }));
  } else if (datasetsRes.error) {
    result.errors.push(`BigQuery: ${datasetsRes.error}`);
  }

  if (logsRes.ok && Array.isArray(logsRes.data?.entries)) {
    result.recentLogs = logsRes.data.entries.map((e) => ({
      timestamp: String(e.timestamp || ''),
      severity: String(e.severity || 'DEFAULT'),
      logName: String(e.logName || '').split('/').pop() || 'cloud-log',
      summary:
        e.textPayload ||
        (e.protoPayload?.serviceName
          ? `${e.protoPayload.serviceName} · ${e.protoPayload.methodName || 'call'}`
          : JSON.stringify(e.jsonPayload || {}).slice(0, 120)),
    }));
  } else if (logsRes.error) {
    result.errors.push(`Cloud Logging: ${logsRes.error}`);
  }

  return result;
}
