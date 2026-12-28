import type { MenuItem, UserCoords, Warung } from '../types/jajanz';

export const DEFAULT_COORDS: UserCoords = {
  lat: -6.6011922,
  lng: 106.7877284,
  label: 'Sekitar Warung Ibu Ita, Bogor',
  accuracy: null,
  isLiveGps: false,
};

export function parseGoogleMapsUrl(
  rawUrl: string
): { lat: number; lng: number; placeName?: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let placeName: string | undefined;
  const placeMatch = trimmed.match(/\/maps\/place\/([^/@?]+)/i);
  if (placeMatch?.[1]) {
    try {
      placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
    } catch {
      placeName = placeMatch[1].replace(/\+/g, ' ').trim();
    }
  }

  // 1. Exact pin coords (!3dLAT!4dLNG) — most accurate in Google Maps place URLs
  const pinMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    return { lat: Number(pinMatch[1]), lng: Number(pinMatch[2]), placeName };
  }

  // 2. Query param (?q=LAT,LNG or ll=LAT,LNG or query=LAT,LNG)
  const qMatch = trimmed.match(/[?&](?:q|ll|query)=(-?\d+\.\d+)[,\s]+(-?\d+\.\d+)/i);
  if (qMatch) {
    return { lat: Number(qMatch[1]), lng: Number(qMatch[2]), placeName };
  }

  // 3. Viewport coords (/@LAT,LNG)
  const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return { lat: Number(atMatch[1]), lng: Number(atMatch[2]), placeName };
  }

  // 4. Plain "lat, lng" pasted directly
  const plainMatch = trimmed.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
  if (plainMatch) {
    return { lat: Number(plainMatch[1]), lng: Number(plainMatch[2]) };
  }

  return null;
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<{ shortLabel: string; area: string; road: string } | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      {
        headers: { 'Accept-Language': 'id' },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const road = addr.road || addr.residential || addr.pedestrian || addr.neighbourhood || '';
    const sub = addr.village || addr.suburb || addr.city_district || '';
    const city = addr.city || addr.town || addr.county || '';
    const area = [sub, city].filter(Boolean).join(', ') || 'Sekitar Anda';
    const shortLabel = [road, sub || city].filter(Boolean).join(', ') || area;
    return { shortLabel, area, road };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/**
 * Bearing in radians from `from` to `to`:
 * 0 = North, PI/2 = East, PI = South, 3*PI/2 = West
 */
export function bearingRadians(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI);
}

export function compassDirectionLabel(radians: number): string {
  const deg = ((radians * 180) / Math.PI + 360) % 360;
  const dirs = [
    'Utara',
    'Timur Laut',
    'Timur',
    'Tenggara',
    'Selatan',
    'Barat Daya',
    'Barat',
    'Barat Laut',
  ];
  return dirs[Math.round(deg / 45) % 8];
}

export function formatWalkTime(meters: number): string {
  const mins = Math.max(1, Math.round(meters / 78));
  return `${mins} mnt jalan kaki`;
}

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hari lalu`;
}

export function normalizeWaNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function isSponsorshipActive(warung: Warung): boolean {
  if (!warung.sponsorship?.active) return false;
  if (!warung.sponsorship.expiresAt) return true;
  return new Date(warung.sponsorship.expiresAt).getTime() > Date.now();
}

export function buildOrderWaMessage(
  warung: Warung,
  selectedItems: Array<{ item: MenuItem; qty: number }>
): string {
  if (selectedItems.length === 0) {
    return `Halo ${warung.ownerName}, saya melihat ${warung.name} di Mampir 🍢. Apakah hari ini masih buka dan menunya tersedia? Saya berencana mampir langsung ke sana.`;
  }
  const lines = selectedItems.map(
    ({ item, qty }) => `• ${item.name} × ${qty} (${formatRupiah(item.price * qty)})`
  );
  const total = selectedItems.reduce((sum, x) => sum + x.item.price * x.qty, 0);
  return [
    `Halo ${warung.ownerName}, saya melihat ${warung.name} di Mampir 🍢.`,
    `Apakah pesanan ini masih tersedia?`,
    ...lines,
    `Estimasi total: ${formatRupiah(total)} (bayar langsung di warung).`,
    `Saya mau jalan kaki mampir ambil sebentar lagi. Terima kasih!`,
  ].join('\n');
}

export function buildOrderWaLink(
  warung: Warung,
  selectedItems: Array<{ item: MenuItem; qty: number }>
): string {
  const wa = normalizeWaNumber(warung.whatsapp);
  const text = buildOrderWaMessage(warung, selectedItems);
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

export function buildPrivateFeedbackWaLink(warung: Warung): string {
  const wa = normalizeWaNumber(warung.whatsapp);
  const text = `Halo ${warung.ownerName}, saya pelanggan yang menemukan ${warung.name} lewat Mampir. Saya ingin menyampaikan sedikit masukan pribadi secara langsung untuk warung ${warung.ownerName}: `;
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

export function buildShareHiddenGemText(warung: Warung, originUrl: string): string {
  const minPrice = Math.min(...warung.menus.map((m) => m.price));
  const topMenus = warung.menus
    .slice(0, 2)
    .map((m) => m.name)
    .join(', ');
  return [
    `💎 Ketemu Hidden Gem lokal di Mampir!`,
    `${warung.emoji} ${warung.name} (${warung.ownerName})`,
    `📍 ${warung.landmark}, ${warung.area}`,
    `🕒 Jam buka: ${warung.openHours}`,
    `💰 Harga asli mulai ${formatRupiah(minPrice)} — ${topMenus}`,
    `Tanpa ongkir, tanpa komisi platform. 100% uang langsung ke penjual!`,
    `Lihat lokasi di peta: ${originUrl}`,
  ].join('\n');
}

export function buildRegisterViaWaLink(): string {
  const text = [
    `Halo Admin Mampir 🍢, saya ingin mendaftarkan warung saya (Gratis Selamanya):`,
    `• Nama Warung:`,
    `• Nama Penjual:`,
    `• Patokan Lokasi / Gang:`,
    `• Jam Buka:`,
    `• Menu Andalan & Harga:`,
  ].join('\n');
  return `https://wa.me/6281200000000?text=${encodeURIComponent(text)}`;
}

export function buildGoogleMapsWalkUrl(
  lat: number,
  lng: number,
  origin?: { lat: number; lng: number; isLiveGps?: boolean }
): string {
  const base = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
  if (origin?.isLiveGps) {
    return `${base}&origin=${origin.lat},${origin.lng}`;
  }
  return base;
}
