import type {
  CartCallRequest,
  CartStatus,
  CartStockLevel,
  FleetCart,
  FleetInfo,
  FleetOverlap,
  ImpactSummary,
  MenuItem,
  OrderStatus,
  PickupOrder,
  Warung,
  WarungCategory,
  WarungStatus,
} from '../types/jajanz';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export async function fetchWarungs(): Promise<Warung[]> {
  const data = await request<{ warungs: Warung[] }>('/api/warungs');
  return data.warungs;
}

export async function fetchWarungDetail(id: string): Promise<Warung> {
  const data = await request<{ warung: Warung }>(`/api/warungs/${encodeURIComponent(id)}`);
  return data.warung;
}

export async function fetchImpact(): Promise<ImpactSummary> {
  return request<ImpactSummary>('/api/impact');
}

export interface CreateWarungPayload {
  name: string;
  ownerName: string;
  ownerStory?: string;
  whatsapp: string;
  category: WarungCategory;
  emoji: string;
  photoDataUrl?: string | null;
  lat: number;
  lng: number;
  googleMapsUrl?: string | null;
  landmark: string;
  area: string;
  openHours: string;
  paymentMethods: string[];
  pin?: string;
  menus: Array<{ name: string; price: number; available?: boolean }>;
}

export async function createWarung(payload: CreateWarungPayload): Promise<Warung> {
  const data = await request<{ warung: Warung }>('/api/warungs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.warung;
}

export async function deleteWarung(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/api/warungs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateWarungStatus(id: string, status: WarungStatus): Promise<Warung> {
  const data = await request<{ warung: Warung }>(`/api/warungs/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return data.warung;
}

export async function updateWarungMenus(
  id: string,
  payload: { menus: MenuItem[]; openHours?: string; landmark?: string }
): Promise<Warung> {
  const data = await request<{ warung: Warung }>(`/api/warungs/${encodeURIComponent(id)}/menus`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.warung;
}

export async function logWarungInteraction(
  id: string,
  type: 'wa' | 'direction' | 'share'
): Promise<void> {
  await request(`/api/warungs/${encodeURIComponent(id)}/interact`, {
    method: 'POST',
    body: JSON.stringify({ type }),
  }).catch(() => {});
}

export async function addHiddenGemStory(
  id: string,
  payload: { authorName: string; authorRole: string; note: string }
): Promise<Warung> {
  const data = await request<{ warung: Warung }>(
    `/api/warungs/${encodeURIComponent(id)}/hidden-gem`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.warung;
}

export async function sponsorWarung(
  id: string,
  payload: { sponsorName: string; durationDays: number; amount: number; message: string }
): Promise<Warung> {
  const data = await request<{ warung: Warung }>(
    `/api/warungs/${encodeURIComponent(id)}/sponsor`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.warung;
}

export interface LogVisitResponse {
  warung: Warung;
  directAmount: number;
  multiplierAmount: number;
  ongkirSaved: number;
  impact: ImpactSummary;
}

export async function logVisit(payload: {
  warungId: string;
  amount: number;
  itemsSummary: string;
  buyerLabel: string;
}): Promise<LogVisitResponse> {
  return request<LogVisitResponse>('/api/visits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchOrders(warungId?: string): Promise<PickupOrder[]> {
  const qs = warungId ? `?warungId=${encodeURIComponent(warungId)}` : '';
  const data = await request<{ orders: PickupOrder[] }>(`/api/orders${qs}`);
  return data.orders;
}

export async function createPickupOrder(payload: {
  warungId: string;
  buyerName: string;
  pickupEta: string;
  paymentMethod: string;
  note?: string;
  items: Array<{ menuId: string; qty: number }>;
}): Promise<PickupOrder> {
  const data = await request<{ order: PickupOrder }>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.order;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<{ order: PickupOrder; warung: Warung | null; impact: ImpactSummary }> {
  return request<{ order: PickupOrder; warung: Warung | null; impact: ImpactSummary }>(
    `/api/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export interface MobileInfo {
  lanUrl: string;
  tunnelUrl: string | null;
  tunnelProvider: string | null;
  primaryUrl: string;
  lanQrSvg: string;
  tunnelQrSvg: string | null;
}

export async function fetchMobileInfo(): Promise<MobileInfo> {
  return request<MobileInfo>('/api/mobile-info');
}

export async function relocateDemoWarungs(payload: {
  lat?: number;
  lng?: number;
  reset?: boolean;
}): Promise<{ warungs: Warung[] }> {
  return request<{ warungs: Warung[] }>('/api/demo/relocate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface FleetOverviewResponse {
  fleet: FleetInfo;
  carts: FleetCart[];
  overlaps: FleetOverlap[];
}

export async function loginFleet(payload: {
  role: 'juragan' | 'gerobak';
  identifier?: string;
  cartCode?: string;
  pin: string;
}): Promise<{
  role: 'juragan' | 'gerobak';
  fleet: FleetInfo;
  carts?: FleetCart[];
  cart?: FleetCart;
  overlaps?: FleetOverlap[];
}> {
  return request('/api/fleet/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchFleetOverview(): Promise<FleetOverviewResponse> {
  return request<FleetOverviewResponse>('/api/fleet');
}

export async function fetchPublicCarts(): Promise<FleetCart[]> {
  const data = await request<{ carts: FleetCart[] }>('/api/fleet/public-carts');
  return data.carts;
}

export async function pushCartLocation(
  cartId: string,
  payload: {
    lat: number;
    lng: number;
    status?: CartStatus;
    stockLevel?: CartStockLevel;
    locationLabel?: string;
    note?: string;
    forcePoint?: boolean;
  }
): Promise<{ cart: FleetCart; overlaps: FleetOverlap[] }> {
  return request(`/api/fleet/carts/${encodeURIComponent(cartId)}/location`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCartStatus(
  cartId: string,
  payload: { status?: CartStatus; stockLevel?: CartStockLevel; resetRoute?: boolean }
): Promise<{ cart: FleetCart; overlaps: FleetOverlap[] }> {
  return request(`/api/fleet/carts/${encodeURIComponent(cartId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function callRoamingCart(
  cartId: string,
  payload: { buyerName: string; lat: number; lng: number; landmark: string; note: string }
): Promise<{ call: CartCallRequest; cart: FleetCart }> {
  return request(`/api/fleet/carts/${encodeURIComponent(cartId)}/call`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCartCallStatus(
  cartId: string,
  callId: string,
  status: 'waiting' | 'heading' | 'done'
): Promise<{ call: CartCallRequest; cart: FleetCart }> {
  return request(
    `/api/fleet/carts/${encodeURIComponent(cartId)}/call/${encodeURIComponent(callId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}
