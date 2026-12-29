import { useMemo, useState } from 'react';
import { Crosshair, List, Map as MapIcon, MapPin, Radar, Search, Sparkles, Truck } from 'lucide-react';
import type { FleetCart, UserCoords, Warung, WarungCategory } from '../types/jajanz';
import { CATEGORIES } from '../lib/categories';
import { DEFAULT_COORDS, formatDistance, formatWalkTime, haversineMeters, isSponsorshipActive } from '../lib/geo';
import { callRoamingCart } from '../lib/api';
import { WarungMap } from '../components/WarungMap';
import { WarungRadar } from '../components/WarungRadar';
import { WarungCard } from '../components/WarungCard';

interface ExplorePageProps {
  warungs: Warung[];
  roamingCarts: FleetCart[];
  loading: boolean;
  theme: 'dark' | 'light';
  mobilePreview?: boolean;
  userCoords: UserCoords;
  gpsStatus: 'detecting' | 'active' | 'denied' | 'unsupported';
  onRequestGps: () => void;
  onChangeCoords: (coords: UserCoords) => void;
  onOpenDetail: (warung: Warung) => void;
  onOpenFleet: () => void;
  onToast: (message: string) => void;
}

const RADIUS_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Terdekat' },
  { value: 300, label: '300 m' },
  { value: 500, label: '500 m' },
  { value: 1000, label: '1 km' },
];

export function ExplorePage({
  warungs,
  roamingCarts,
  loading,
  theme,
  mobilePreview = false,
  userCoords,
  gpsStatus,
  onRequestGps,
  onChangeCoords,
  onOpenDetail,
  onOpenFleet,
  onToast,
}: ExplorePageProps) {
  const [callingCartId, setCallingCartId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [radiusMeters, setRadiusMeters] = useState<number | null>(null);
  const [category, setCategory] = useState<WarungCategory | 'all'>('all');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [onlyHiddenGem, setOnlyHiddenGem] = useState(false);
  const [onlySponsored, setOnlySponsored] = useState(false);
  const [visualMode, setVisualMode] = useState<'radar' | 'map' | 'hidden'>('radar');
  const [pickingUserLocation, setPickingUserLocation] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const warungsWithDistance = useMemo(() => {
    return warungs
      .map((w) => ({
        warung: w,
        distance: haversineMeters(userCoords, { lat: w.lat, lng: w.lng }),
      }))
      .filter(({ warung, distance }) => {
        if (radiusMeters !== null && distance > radiusMeters) return false;
        if (category !== 'all' && warung.category !== category) return false;
        if (onlyOpen && warung.status === 'closed') return false;
        if (onlyHiddenGem && warung.hiddenGemStories.length === 0) return false;
        if (onlySponsored && !isSponsorshipActive(warung)) return false;

        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const inName = warung.name.toLowerCase().includes(q);
          const inOwner = warung.ownerName.toLowerCase().includes(q);
          const inLandmark = warung.landmark.toLowerCase().includes(q);
          const inMenu = warung.menus.some((m) => m.name.toLowerCase().includes(q));
          if (!inName && !inOwner && !inLandmark && !inMenu) return false;
        }
        return true;
      })
      .sort((a, b) => a.distance - b.distance);
  }, [warungs, userCoords, radiusMeters, category, onlyOpen, onlyHiddenGem, onlySponsored, search]);

  function handleUseGps() {
    onRequestGps();
    onToast('Memperbarui posisi GPS asli Anda...');
  }

  function handleResetDefault() {
    onChangeCoords(DEFAULT_COORDS);
    setPickingUserLocation(false);
    onToast('Peta dipusatkan ke Warung Ibu Ita, Bogor.');
  }

  const nearbyCarts = useMemo(() => {
    return roamingCarts
      .map((cart) => ({
        cart,
        distance: haversineMeters(userCoords, { lat: cart.lat, lng: cart.lng }),
      }))
      .sort((a, b) => a.distance - b.distance);
  }, [roamingCarts, userCoords]);

  async function handleCallCart(cart: FleetCart) {
    setCallingCartId(cart.id);
    try {
      await callRoamingCart(cart.id, {
        buyerName: 'Warga Mampir',
        lat: userCoords.lat,
        lng: userCoords.lng,
        landmark: userCoords.label || 'Posisi GPS Pembeli',
        note: 'Bang, tolong mampir ke sini ya saya mau beli!',
      });
      onToast(`👋 Panggilan terkirim ke ${cart.name}! Abang gerobak & Juragan langsung menerima lokasi Anda.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memanggil gerobak.');
    } finally {
      setCallingCartId(null);
    }
  }

  const forceMobile = mobilePreview;

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 pb-24 md:pb-8 space-y-4">
      {/* Clean Minimal Value Strip */}
      <div className="rounded-2xl bg-brand-500/10 border border-brand-500/20 px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-brand-600 text-white flex items-center justify-center text-sm flex-shrink-0">
            🚶
          </span>
          <div className="text-[11px] sm:text-sm text-sub leading-tight truncate">
            <strong className="text-main">Rp 0 Komisi · Rp 0 Ongkir</strong>
            <span className="hidden sm:inline"> · Tanpa Rating Publik · Ambil jalan kaki langsung ke warung.</span>
          </div>
        </div>
        <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--bg-card)] text-brand-700 border border-brand-500/25 whitespace-nowrap flex-shrink-0">
          {warungsWithDistance.length} warung
        </span>
      </div>

      {/* Location & Search Controls */}
      <div className="surface-card rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
            <MapPin className="w-4 h-4 text-brand-600 flex-shrink-0" />
            <span className="truncate">
              {gpsStatus === 'active' ? (
                <span className="text-emerald-700 font-semibold mr-1">🟢 GPS Aktif ·</span>
              ) : gpsStatus === 'detecting' ? (
                <span className="text-amber-700 font-medium mr-1">Mendeteksi GPS...</span>
              ) : (
                <span className="text-muted mr-1">Lokasi:</span>
              )}
              <strong className="text-main">{userCoords.label}</strong>
              {userCoords.accuracy ? (
                <span className="text-muted font-mono text-[11px] ml-1">
                  (±{userCoords.accuracy}m)
                </span>
              ) : null}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleUseGps}
              className="px-2.5 py-1.5 rounded-xl bg-brand-500/10 border border-brand-500/25 text-xs font-semibold text-brand-700 hover:bg-brand-500/20 inline-flex items-center gap-1.5"
            >
              <Crosshair className="w-3.5 h-3.5 text-brand-600" />
              {gpsStatus === 'detecting' ? 'Mencari GPS...' : 'GPS Saya'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPickingUserLocation((v) => !v);
                setVisualMode('map');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                pickingUserLocation
                  ? 'bg-brand-600 text-white border-brand-600'
                  : 'surface-elevated text-sub hover:border-brand-500'
              }`}
            >
              {pickingUserLocation ? 'Klik titik di peta...' : '📌 Pilih di Peta'}
            </button>
            {userCoords.label !== DEFAULT_COORDS.label && (
              <button
                type="button"
                onClick={handleResetDefault}
                className="px-2.5 py-1.5 rounded-xl text-xs text-muted hover:text-main"
              >
                Ke Warung Ibu Ita
              </button>
            )}
          </div>
        </div>

        {/* Search + Radius */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari warung, menu, atau nama gang..."
              className="w-full pl-9 pr-3 py-2 rounded-xl surface-elevated text-sm text-main placeholder:text-muted focus:outline-none focus:border-brand-500"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setRadiusMeters(opt.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-semibold whitespace-nowrap flex-shrink-0 transition-colors ${
                  radiusMeters === opt.value
                    ? 'bg-brand-600 text-white'
                    : 'surface-elevated text-sub hover:border-brand-500'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Single-row horizontal scrollable filters & categories on mobile */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap flex-shrink-0 ${
              category === 'all'
                ? 'bg-brand-600 text-white border-brand-600'
                : 'surface-elevated text-sub'
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            onClick={() => setOnlyOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap flex-shrink-0 transition-colors ${
              onlyOpen
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700'
                : 'surface-elevated text-sub'
            }`}
          >
            🟢 Buka
          </button>
          <button
            type="button"
            onClick={() => setOnlyHiddenGem((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap flex-shrink-0 transition-colors ${
              onlyHiddenGem
                ? 'bg-sky-500/15 border-sky-500 text-sky-700'
                : 'surface-elevated text-sub'
            }`}
          >
            💎 Hidden Gem
          </button>
          <button
            type="button"
            onClick={() => setOnlySponsored((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1 whitespace-nowrap flex-shrink-0 transition-colors ${
              onlySponsored
                ? 'bg-accent-500/15 border-accent-500 text-accent-600'
                : 'surface-elevated text-sub'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Sorotan
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap flex-shrink-0 ${
                category === cat.id
                  ? 'bg-brand-600 text-white border-brand-600'
                  : 'surface-elevated text-sub hover:border-brand-500/50'
              }`}
            >
              {cat.emoji} {cat.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Active Roaming Carts Strip ("Gerobak Keliling Lewat Sekitar") */}
      {nearbyCarts.length > 0 && (
        <div className="surface-card rounded-2xl p-3.5 space-y-2.5 border-accent-500/25">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-main flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-accent-500" />
              <span>Gerobak Keliling Aktif ({nearbyCarts.length} unit melintas)</span>
            </div>
            <button
              type="button"
              onClick={onOpenFleet}
              className="text-[11px] font-bold text-brand-600 hover:underline"
            >
              Pantau Armada →
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {nearbyCarts.map(({ cart, distance }) => (
              <div
                key={cart.id}
                className="min-w-[250px] p-3 rounded-xl surface-elevated flex flex-col justify-between gap-2.5 flex-shrink-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-7 h-7 rounded-full text-white font-mono text-[11px] font-extrabold flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: cart.color }}
                  >
                    #{cart.number}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-main truncate">{cart.name}</div>
                    <div className="text-[10px] text-muted truncate">{cart.lastLocationLabel}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-brand-700 whitespace-nowrap">
                    {formatDistance(distance)} · {formatWalkTime(distance).replace(' jalan kaki', '')}
                  </span>
                  <button
                    type="button"
                    disabled={callingCartId === cart.id}
                    onClick={() => handleCallCart(cart)}
                    className="px-3 py-1.5 rounded-lg bg-accent-500 hover:bg-accent-600 text-white text-[11px] font-bold whitespace-nowrap flex-shrink-0 disabled:opacity-50"
                  >
                    {callingCartId === cart.id ? 'Memanggil...' : '👋 Panggil'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Visual Mode Switcher: Radar UMKM / Peta Jalan / Hanya Daftar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl surface-card">
          <button
            type="button"
            onClick={() => setVisualMode('radar')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              visualMode === 'radar' ? 'bg-brand-600 text-white' : 'text-sub hover:text-main'
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            Radar Sekitar
          </button>
          <button
            type="button"
            onClick={() => setVisualMode('map')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              visualMode === 'map' ? 'bg-brand-600 text-white' : 'text-sub hover:text-main'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Peta Maps
          </button>
          <button
            type="button"
            onClick={() => setVisualMode('hidden')}
            className={`${
              forceMobile ? 'inline-flex' : 'lg:hidden inline-flex'
            } px-3.5 py-1.5 rounded-lg text-xs font-bold items-center gap-1.5 transition-colors ${
              visualMode === 'hidden' ? 'bg-brand-600 text-white' : 'text-sub hover:text-main'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Daftar Saja
          </button>
        </div>

        <span className="text-[11px] font-mono text-muted hidden sm:inline">
          Ketuk node Warung / UMKM pada radar untuk detail & rute jalan kaki
        </span>
      </div>

      {/* Main Layout: Visual Radar/Map first on mobile, Split View on desktop */}
      <div className={`grid grid-cols-1 ${forceMobile ? '' : 'lg:grid-cols-12'} gap-5 items-start`}>
        {/* Visual Panel (Radar Sekitar / Peta Maps) */}
        <div
          className={`${forceMobile ? '' : 'lg:col-span-6 lg:order-2 lg:sticky lg:top-24'} ${
            visualMode === 'hidden' ? (forceMobile ? 'hidden' : 'hidden lg:block') : 'block'
          }`}
        >
          <div className="surface-card rounded-2xl p-3 space-y-2.5">
            {visualMode === 'map' ? (
              <>
                {pickingUserLocation && (
                  <div className="px-3 py-2 rounded-xl bg-brand-600 text-white text-xs flex items-center justify-between">
                    <span>Klik titik mana saja di peta untuk memindahkan posisi Anda.</span>
                    <button
                      type="button"
                      onClick={() => setPickingUserLocation(false)}
                      className="underline font-semibold ml-2"
                    >
                      Batal
                    </button>
                  </div>
                )}
                <WarungMap
                  center={userCoords}
                  theme={theme}
                  warungs={warungsWithDistance.map((x) => x.warung)}
                  selectedWarungId={selectedPinId}
                  radiusMeters={radiusMeters}
                  resizeKey={`${visualMode}-${mobilePreview}`}
                  onRecenterGps={handleUseGps}
                  onSelectWarung={(w) => {
                    setSelectedPinId(w.id);
                    onOpenDetail(w);
                  }}
                  onPickLocation={
                    pickingUserLocation
                      ? (coords) => {
                          onChangeCoords({ ...coords, label: 'Titik Peta Pilihan Anda' });
                          setPickingUserLocation(false);
                          onToast('Posisi Anda dipindahkan! Jarak jalan kaki diperbarui.');
                        }
                      : undefined
                  }
                  className={
                    forceMobile
                      ? 'h-[360px] w-full rounded-xl'
                      : 'h-[360px] sm:h-[440px] lg:h-[calc(100vh-12rem)] w-full rounded-xl'
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-0.5 text-[11px] font-mono text-muted">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Buka
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Hampir Habis
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Tutup
                    </span>
                  </div>
                  <span>Klik pin warung untuk pesan & arah</span>
                </div>
              </>
            ) : (
              <WarungRadar
                userCoords={userCoords}
                items={warungsWithDistance}
                radiusMeters={radiusMeters}
                selectedId={selectedPinId}
                onSelect={(id) => setSelectedPinId(id)}
                onOpenDetail={(w) => {
                  setSelectedPinId(w.id);
                  onOpenDetail(w);
                }}
              />
            )}
          </div>
        </div>

        {/* Warung & UMKM List */}
        <div className={`${forceMobile ? '' : 'lg:col-span-6 lg:order-1'} space-y-3`}>
          {loading ? (
            <div className="surface-card rounded-2xl p-8 text-center text-sm text-muted">
              Memuat warung micro di sekitarmu...
            </div>
          ) : warungsWithDistance.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-2">
              <div className="text-3xl">🗺️</div>
              <div className="font-sans font-bold text-lg text-main">
                Belum ada warung di radius/filter ini
              </div>
              <p className="text-xs text-muted">
                Coba perluas radius ke "Semua" atau reset filter pencarian Anda.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRadiusMeters(null);
                  setCategory('all');
                  setOnlyOpen(false);
                  setOnlyHiddenGem(false);
                  setOnlySponsored(false);
                  setSearch('');
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold text-xs"
              >
                Tampilkan Semua Warung
              </button>
            </div>
          ) : (
            warungsWithDistance.map(({ warung, distance }) => (
              <WarungCard
                key={warung.id}
                warung={warung}
                distanceMeters={distance}
                selected={selectedPinId === warung.id}
                onOpenDetail={(w) => {
                  setSelectedPinId(w.id);
                  onOpenDetail(w);
                }}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
