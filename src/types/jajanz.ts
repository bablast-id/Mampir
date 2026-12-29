export type WarungStatus = 'open' | 'low_stock' | 'closed';

export type WarungCategory =
  | 'sarapan'
  | 'bakso'
  | 'jajanan'
  | 'jamu'
  | 'minuman'
  | 'sembako'
  | 'umkm';

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  available: boolean;
}

export interface HiddenGemStory {
  id: string;
  authorName: string;
  authorRole: string;
  note: string;
  createdAt: string;
}

export interface Sponsorship {
  active: boolean;
  sponsorName: string;
  message: string;
  expiresAt: string;
  amount: number;
}

export interface WarungStats {
  views: number;
  waClicks: number;
  directionClicks: number;
  visitsCount: number;
  totalReceived: number;
}

export interface Warung {
  id: string;
  name: string;
  ownerName: string;
  ownerStory: string;
  whatsapp: string;
  category: WarungCategory;
  emoji: string;
  photoDataUrl: string | null;
  lat: number;
  lng: number;
  googleMapsUrl?: string | null;
  isDummy?: boolean;
  landmark: string;
  area: string;
  openHours: string;
  status: WarungStatus;
  paymentMethods: string[];
  pin?: string;
  menus: MenuItem[];
  hiddenGemStories: HiddenGemStory[];
  sponsorship: Sponsorship | null;
  stats: WarungStats;
  createdAt: string;
}

export interface VisitRecord {
  id: string;
  warungId: string;
  warungName: string;
  amount: number;
  itemsSummary: string;
  buyerLabel: string;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  type: 'visit' | 'hidden_gem' | 'sponsor' | 'new_warung' | 'status';
  message: string;
  warungId: string;
  createdAt: string;
}

export interface ImpactSummary {
  totalCommission: number;
  totalDirectToSellers: number;
  totalLocalMultiplier: number;
  totalOngkirSaved: number;
  totalVisits: number;
  activeWarungsCount: number;
  totalWarungsCount: number;
  totalHiddenGems: number;
  totalSponsored: number;
  recentActivities: ActivityItem[];
}

export interface UserCoords {
  lat: number;
  lng: number;
  label: string;
  accuracy?: number | null;
  isLiveGps?: boolean;
}

export type OrderStatus = 'pending' | 'ready' | 'completed' | 'cancelled';

export interface PickupOrderItem {
  menuId: string;
  name: string;
  price: number;
  qty: number;
}

export interface PickupOrder {
  id: string;
  code: string;
  warungId: string;
  warungName: string;
  warungEmoji: string;
  warungLandmark: string;
  ownerName: string;
  whatsapp: string;
  buyerName: string;
  pickupEta: string;
  paymentMethod: string;
  note: string;
  items: PickupOrderItem[];
  totalAmount: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
}

export type CartStatus = 'roaming' | 'parked' | 'low_stock' | 'offline';
export type CartStockLevel = 'banyak' | 'setengah' | 'hampir_habis';

export interface RoutePoint {
  lat: number;
  lng: number;
  timestamp: string;
  note?: string;
}

export interface CartCallRequest {
  id: string;
  buyerName: string;
  lat: number;
  lng: number;
  landmark: string;
  note: string;
  status: 'waiting' | 'heading' | 'done';
  createdAt: string;
}

export interface FleetInfo {
  id: string;
  businessName: string;
  ownerName: string;
  username: string;
  phone: string;
  emoji: string;
  baseLat: number;
  baseLng: number;
  area: string;
}

export interface FleetCart {
  id: string;
  fleetId: string;
  code: string;
  number: number;
  name: string;
  businessName?: string;
  driverName: string;
  whatsapp: string;
  color: string;
  emoji: string;
  status: CartStatus;
  stockLevel: CartStockLevel;
  lat: number;
  lng: number;
  lastLocationLabel: string;
  lastUpdatedAt: string;
  todayRoute: RoutePoint[];
  callRequests: CartCallRequest[];
}

export interface FleetOverlap {
  cartAId: string;
  cartAName: string;
  cartBId: string;
  cartBName: string;
  distanceMeters: number;
}

export type AppRoute = 'explore' | 'orders' | 'fleet' | 'register' | 'seller' | 'impact';
