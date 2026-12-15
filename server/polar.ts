import type {
  PolarOrder,
  PolarOrganization,
  PolarOverview,
  PolarProduct,
} from '../src/types.ts';

const POLAR_API_BASE = 'https://api.polar.sh/v1';
const SAFE_UUID_RE = /^[a-zA-Z0-9-]{8,64}$/;

function getPolarToken(): string {
  return (process.env['POLAR_ACCESS_TOKEN'] || '').trim();
}

async function polarRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<T> {
  const method = options.method || 'GET';
  if (method !== 'GET' && !(method === 'POST' && path === '/checkouts')) {
    throw new Error('POLAR_CATALOG_MUTATION_DISABLED: Polar is payments-only; catalog mutations are permanently blocked.');
  }
  const token = getPolarToken();
  if (!token) {
    throw new Error('POLAR_ACCESS_TOKEN is not configured in Settings > Secrets.');
  }

  const res = await fetch(`${POLAR_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    detail?: string | Array<{ msg?: string }>;
    error?: string;
    error_description?: string;
  };

  if (!res.ok) {
    const detailMsg = Array.isArray(data.detail)
      ? data.detail[0]?.msg
      : typeof data.detail === 'string'
      ? data.detail
      : data.error_description || data.error;
    throw new Error(detailMsg || `Polar API request failed (${res.status})`);
  }

  return data;
}

export async function getPolarVerifiedOverview(): Promise<PolarOverview> {
  const token = getPolarToken();
  const base: PolarOverview = {
    configured: Boolean(token),
    verifiedAt: null,
    sourceEndpoint: POLAR_API_BASE,
    organizations: [],
    products: [],
    orders: [],
  };

  if (!token) {
    return base;
  }

  try {
    const orgFilter = (process.env['POLAR_ORGANIZATION_ID'] || '').trim();
    const orgQuery = orgFilter && SAFE_UUID_RE.test(orgFilter) ? `?organization_id=${orgFilter}` : '';

    const [orgsRes, prodsRes, ordersRes] = await Promise.all([
      polarRequest<{ items?: Array<Record<string, any>> }>('/organizations'),
      polarRequest<{ items?: Array<Record<string, any>> }>(
        `/products?is_archived=false${orgQuery ? `&organization_id=${orgFilter}` : ''}`
      ),
      polarRequest<{ items?: Array<Record<string, any>> }>(`/orders${orgQuery}`),
    ]);

    base.organizations = (orgsRes.items || []).map((o): PolarOrganization => ({
      id: String(o.id),
      name: String(o.name),
      slug: String(o.slug),
      email: o.email ? String(o.email) : null,
      status: String(o.status || 'unknown'),
      currency: String(o.default_presentment_currency || 'usd').toUpperCase(),
      createdAt: String(o.created_at || ''),
      detailsSubmittedAt: o.details_submitted_at ? String(o.details_submitted_at) : null,
      source: 'api.polar.sh/v1/organizations',
    }));

    base.products = (prodsRes.items || [])
      .filter((p) => !p.is_archived)
      .map((p): PolarProduct => ({
        id: String(p.id),
        name: String(p.name),
        description: p.description ? String(p.description) : null,
        isRecurring: Boolean(p.is_recurring),
        isArchived: Boolean(p.is_archived),
        organizationId: String(p.organization_id || ''),
        createdAt: String(p.created_at || ''),
        prices: Array.isArray(p.prices)
          ? p.prices.map((pr: Record<string, any>) => ({
              id: String(pr.id || ''),
              amountType: String(pr.amount_type || 'fixed'),
              priceAmount: typeof pr.price_amount === 'number' ? pr.price_amount : null,
              priceCurrency: String(pr.price_currency || 'usd').toUpperCase(),
              recurringInterval: pr.recurring_interval ? String(pr.recurring_interval) : null,
            }))
          : [],
        source: 'api.polar.sh/v1/products',
      }));

    base.orders = (ordersRes.items || []).map((ord): PolarOrder => ({
      id: String(ord.id),
      amount: Number(ord.total_amount ?? ord.amount ?? 0),
      currency: String(ord.currency || 'usd').toUpperCase(),
      status: String(ord.status || 'confirmed'),
      productId: ord.product_id ? String(ord.product_id) : null,
      customerEmail: ord.customer?.email ? String(ord.customer.email) : null,
      createdAt: String(ord.created_at || ''),
      source: 'api.polar.sh/v1/orders',
    }));

    base.verifiedAt = new Date().toISOString();
    return base;
  } catch (err: any) {
    base.error = err?.message || 'Polar verification failed.';
    return base;
  }
}

export async function createPolarVerifiedProduct(payload: {
  organizationId: string;
  name: string;
  description?: string;
  priceUsdCents: number;
  recurringInterval?: 'month' | 'year' | null;
}): Promise<PolarProduct> {
  if (!SAFE_UUID_RE.test(payload.organizationId)) {
    throw new Error('Invalid verified Polar organization ID.');
  }
  const cleanName = String(payload.name || '').trim();
  if (cleanName.length < 3 || cleanName.length > 100) {
    throw new Error('Product name must be 3-100 characters.');
  }
  const amount = Math.round(Number(payload.priceUsdCents) || 0);
  if (amount < 100) {
    throw new Error('Minimum Polar price is $1.00 USD (100 cents).');
  }

  const body: Record<string, unknown> = {
    organization_id: payload.organizationId,
    name: cleanName,
    ...(payload.description?.trim() ? { description: payload.description.trim() } : {}),
    ...(payload.recurringInterval ? { recurring_interval: payload.recurringInterval } : {}),
    prices: [
      {
        amount_type: 'fixed',
        price_amount: amount,
        price_currency: 'usd',
      },
    ],
  };

  const created = await polarRequest<Record<string, any>>('/products', {
    method: 'POST',
    body,
  });

  return {
    id: String(created.id),
    name: String(created.name),
    description: created.description ? String(created.description) : null,
    isRecurring: Boolean(created.is_recurring),
    isArchived: Boolean(created.is_archived),
    organizationId: String(created.organization_id || payload.organizationId),
    createdAt: String(created.created_at || ''),
    prices: Array.isArray(created.prices)
      ? created.prices.map((pr: Record<string, any>) => ({
          id: String(pr.id || ''),
          amountType: String(pr.amount_type || 'fixed'),
          priceAmount: typeof pr.price_amount === 'number' ? pr.price_amount : null,
          priceCurrency: String(pr.price_currency || 'usd').toUpperCase(),
          recurringInterval: pr.recurring_interval ? String(pr.recurring_interval) : null,
        }))
      : [],
    source: 'api.polar.sh/v1/products',
  };
}

export async function createPolarCheckoutSession(payload: {
  productId: string;
  successUrl: string;
  customerEmail?: string;
}): Promise<{ id: string; url: string; status: string }> {
  if (!SAFE_UUID_RE.test(payload.productId)) {
    throw new Error('Invalid verified Polar product ID.');
  }

  // Strictly verify product exists on Polar true source before creating checkout
  const overview = await getPolarVerifiedOverview();
  const verifiedProduct = overview.products.find((p) => p.id === payload.productId);
  if (!verifiedProduct) {
    throw new Error('Checkout blocked: product ID is not confirmed on Polar.');
  }

  const body: Record<string, unknown> = {
    products: [verifiedProduct.id],
    success_url: payload.successUrl,
    ...(payload.customerEmail?.trim() ? { customer_email: payload.customerEmail.trim() } : {}),
  };

  const session = await polarRequest<Record<string, any>>('/checkouts', {
    method: 'POST',
    body,
  });

  return {
    id: String(session.id),
    url: String(session.url || ''),
    status: String(session.status || 'open'),
  };
}
