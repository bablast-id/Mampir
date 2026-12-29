import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Crown,
  Footprints,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  Square,
  Truck,
} from 'lucide-react';
import type {
  CartStatus,
  CartStockLevel,
  FleetCart,
  FleetInfo,
  FleetOverlap,
} from '../types/jajanz';
import {
  fetchFleetOverview,
  loginFleet,
  pushCartLocation,
  updateCartCallStatus,
  updateCartStatus,
} from '../lib/api';
import {
  buildGoogleMapsWalkUrl,
  formatRelativeTime,
  normalizeWaNumber,
  reverseGeocodeCoords,
} from '../lib/geo';
import { FleetMap } from '../components/FleetMap';

interface FleetSession {
  role: 'juragan' | 'gerobak';
  cartId?: string;
}

interface FleetPageProps {
  onToast: (message: string) => void;
  onPublicCartsChanged: () => void;
}

const SESSION_KEY = 'mampir_fleet_session';

const DEMO_CARTS_PREVIEW = [
  { code: 'G1', label: 'Gerobak #1 · Pak Budi', pin: '1111', color: '#0D9488' },
  { code: 'G2', label: 'Gerobak #2 · Kang Asep', pin: '2222', color: '#F97316' },
  { code: 'G3', label: 'Gerobak #3 · Mas Joko', pin: '3333', color: '#2563EB' },
  { code: 'G4', label: 'Gerobak #4 · Bang Herman', pin: '4444', color: '#8B5CF6' },
  { code: 'G5', label: 'Gerobak #5 · Pak Darto', pin: '5555', color: '#E11D48' },
];

const STATUS_META: Record<CartStatus, { label: string; badge: string }> = {
  roaming: { label: '🟢 Sedang Keliling', badge: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25' },
  parked: { label: '🔵 Lagi Mangkal', badge: 'bg-sky-500/10 text-sky-700 border-sky-500/25' },
  low_stock: { label: '🟡 Hampir Habis', badge: 'bg-amber-500/10 text-amber-700 border-amber-500/25' },
  offline: { label: '⚫ Selesai / Pangkalan', badge: 'bg-slate-500/10 text-slate-500 border-slate-500/25' },
};

const STOCK_LABEL: Record<CartStockLevel, string> = {
  banyak: 'Stok Banyak',
  setengah: 'Tinggal Setengah',
  hampir_habis: 'Hampir Habis',
};

export function FleetPage({ onToast, onPublicCartsChanged }: FleetPageProps) {
  const [session, setSession] = useState<FleetSession | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as FleetSession) : null;
    } catch {
      return null;
    }
  });

  // Login form state
  const [loginTab, setLoginTab] = useState<'juragan' | 'gerobak'>('juragan');
  const [juraganId, setJuraganId] = useState('juragan');
  const [juraganPin, setJuraganPin] = useState('1234');
  const [selectedCartCode, setSelectedCartCode] = useState('G1');
  const [cartPin, setCartPin] = useState('1111');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Live fleet data
  const [fleet, setFleet] = useState<FleetInfo | null>(null);
  const [carts, setCarts] = useState<FleetCart[]>([]);
  const [overlaps, setOverlaps] = useState<FleetOverlap[]>([]);
  const [focusCartId, setFocusCartId] = useState<string | null>(null);
  const [showAllRoutes, setShowAllRoutes] = useState(true);

  // Driver live GPS tracking state
  const [trackingLive, setTrackingLive] = useState(false);
  const [checkinNote, setCheckinNote] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release?: () => Promise<void> } | null>(null);
  const lastPingAtRef = useRef<number>(0);

  const loadFleet = useCallback(async () => {
    try {
      const data = await fetchFleetOverview();
      setFleet(data.fleet);
      setCarts(data.carts);
      setOverlaps(data.overlaps);
    } catch {
      // ignore background poll errors
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    loadFleet();
    const interval = window.setInterval(loadFleet, 5000);
    return () => window.clearInterval(interval);
  }, [session, loadFleet]);

  // Stop GPS watch on unmount or logout
  const stopLiveTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current?.release) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    setTrackingLive(false);
  }, []);

  useEffect(() => {
    return () => stopLiveTracking();
  }, [stopLiveTracking]);

  function handleLogout() {
    stopLiveTracking();
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setFocusCartId(null);
    onToast('Berhasil keluar. Silakan pilih login Juragan atau Gerobak Keliling.');
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (loginTab === 'juragan') {
        const res = await loginFleet({
          role: 'juragan',
          identifier: juraganId,
          pin: juraganPin,
        });
        const nextSession: FleetSession = { role: 'juragan' };
        localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
        setSession(nextSession);
        setFleet(res.fleet);
        setCarts(res.carts || []);
        setOverlaps(res.overlaps || []);
        onToast(`Selamat datang, ${res.fleet.ownerName}! Memantau 5 gerobak live.`);
      } else {
        const res = await loginFleet({
          role: 'gerobak',
          cartCode: selectedCartCode,
          pin: cartPin,
        });
        if (!res.cart) throw new Error('Data gerobak tidak ditemukan.');
        const nextSession: FleetSession = { role: 'gerobak', cartId: res.cart.id };
        localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
        setSession(nextSession);
        setFleet(res.fleet);
        await loadFleet();
        onToast(`Masuk sebagai ${res.cart.name}! Tekan Mulai Keliling untuk aktifkan GPS.`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setAuthLoading(false);
    }
  }

  const myCart = useMemo(
    () => (session?.role === 'gerobak' ? carts.find((c) => c.id === session.cartId) || null : null),
    [session, carts]
  );

  async function startLiveTracking() {
    if (!myCart) return;
    if (!('geolocation' in navigator)) {
      onToast('Browser tidak mendukung GPS. Gunakan tombol Simulasi Jalan untuk tes.');
      return;
    }
    setTrackingLive(true);
    try {
      const navAny = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
      };
      if (navAny.wakeLock) {
        wakeLockRef.current = await navAny.wakeLock.request('screen');
      }
    } catch {
      // wake lock optional
    }

    onToast('🟢 Mode Keliling GPS Live aktif! Lokasi Anda otomatis terpantau Juragan.');

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastPingAtRef.current < 12000) return;
        lastPingAtRef.current = now;
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const geo = await reverseGeocodeCoords(lat, lng);
        try {
          const res = await pushCartLocation(myCart.id, {
            lat,
            lng,
            status: 'roaming',
            locationLabel: geo?.shortLabel || 'Sedang keliling (GPS Live)',
          });
          setCarts((prev) => prev.map((c) => (c.id === res.cart.id ? res.cart : c)));
          setOverlaps(res.overlaps);
          onPublicCartsChanged();
        } catch {
          // ignore transient network blip
        }
      },
      () => {
        onToast('Izin GPS belum aktif. Anda tetap bisa tes pakai tombol Simulasi Jalan +40m.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  }

  async function handleManualCheckIn() {
    if (!myCart) return;
    setBusyAction(true);
    const sendPoint = async (lat: number, lng: number, label: string) => {
      try {
        const res = await pushCartLocation(myCart.id, {
          lat,
          lng,
          status: 'parked',
          locationLabel: checkinNote.trim() || label,
          note: checkinNote.trim() || 'Lapor posisi mangkal',
          forcePoint: true,
        });
        setCarts((prev) => prev.map((c) => (c.id === res.cart.id ? res.cart : c)));
        setOverlaps(res.overlaps);
        setCheckinNote('');
        onPublicCartsChanged();
        onToast('📍 Posisi mangkal berhasil dilaporkan ke Juragan & Radar pembeli!');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal lapor posisi.');
      } finally {
        setBusyAction(false);
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          const geo = await reverseGeocodeCoords(lat, lng);
          sendPoint(lat, lng, geo?.shortLabel || 'Posisi GPS Saat Ini');
        },
        () => sendPoint(myCart.lat, myCart.lng, myCart.lastLocationLabel),
        { enableHighAccuracy: true, timeout: 7000 }
      );
    } else {
      sendPoint(myCart.lat, myCart.lng, myCart.lastLocationLabel);
    }
  }

  async function handleSimulateStep() {
    if (!myCart) return;
    setBusyAction(true);
    try {
      // Move ~40 meters in a realistic slight curve
      const angle = ((myCart.todayRoute?.length || 1) * 32 + myCart.number * 60) * (Math.PI / 180);
      const nextLat = Number((myCart.lat + Math.cos(angle) * 0.00036).toFixed(6));
      const nextLng = Number((myCart.lng + Math.sin(angle) * 0.00036).toFixed(6));
      const res = await pushCartLocation(myCart.id, {
        lat: nextLat,
        lng: nextLng,
        status: 'roaming',
        locationLabel: `Keliling titik #${(myCart.todayRoute?.length || 0) + 1}`,
        note: 'Bergerak keliling (+40m)',
        forcePoint: true,
      });
      setCarts((prev) => prev.map((c) => (c.id === res.cart.id ? res.cart : c)));
      setOverlaps(res.overlaps);
      onPublicCartsChanged();
      onToast(`🚶 ${myCart.name} bergerak +40 m! Rute di Dashboard Juragan ikut terupdate.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal simulasi gerak.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleUpdateCart(
    cartId: string,
    payload: { status?: CartStatus; stockLevel?: CartStockLevel; resetRoute?: boolean }
  ) {
    setBusyAction(true);
    try {
      const res = await updateCartStatus(cartId, payload);
      setCarts((prev) => prev.map((c) => (c.id === res.cart.id ? res.cart : c)));
      setOverlaps(res.overlaps);
      onPublicCartsChanged();
      if (payload.resetRoute) {
        onToast(`Rute harian ${res.cart.name} direset ke titik sekarang.`);
      } else {
        onToast(`Status ${res.cart.name} diperbarui.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui gerobak.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCallAction(cartId: string, callId: string, status: 'heading' | 'done') {
    try {
      const res = await updateCartCallStatus(cartId, callId, status);
      setCarts((prev) => prev.map((c) => (c.id === res.cart.id ? res.cart : c)));
      onToast(status === 'heading' ? 'Status diubah: OTW ke lokasi pembeli!' : 'Panggilan selesai!');
    } catch {
      onToast('Gagal memperbarui status panggilan.');
    }
  }

  // ==================== SCREEN 1: DUAL LOGIN ====================
  if (!session) {
    return (
      <div className="max-w-lg mx-auto px-4 py-6 pb-28 space-y-5">
        <div className="space-y-1.5">
          <span className="font-mono text-xs uppercase tracking-wider text-brand-600 font-semibold">
            Pantau Armada Keliling · 2 Mode Login
          </span>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main tracking-tight">
            Login Armada Gerobak
          </h1>
          <p className="text-sm text-muted">
            Pilih masuk sebagai <strong>Juragan (Pemilik 5 Gerobak)</strong> untuk memantau semua
            rute, atau masuk sebagai <strong>Abang Gerobak (#1–#5)</strong> untuk mengirim lokasi
            keliling.
          </p>
        </div>

        {/* 2 Login Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl surface-card">
          <button
            type="button"
            onClick={() => {
              setLoginTab('juragan');
              setAuthError('');
            }}
            className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all ${
              loginTab === 'juragan'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-sub hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Crown className="w-4 h-4" />
            Login Juragan
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginTab('gerobak');
              setAuthError('');
            }}
            className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all ${
              loginTab === 'gerobak'
                ? 'bg-accent-500 text-white shadow-sm'
                : 'text-sub hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Truck className="w-4 h-4" />
            Login 5 Gerobak
          </button>
        </div>

        <form onSubmit={handleLoginSubmit} className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
          {loginTab === 'juragan' ? (
            <>
              <div className="p-3 rounded-2xl bg-brand-500/10 border border-brand-500/20 text-xs text-sub flex items-center justify-between gap-2">
                <span>
                  Demo Juragan: kode <strong className="font-mono text-main">juragan</strong> · PIN{' '}
                  <strong className="font-mono text-main">1234</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setJuraganId('juragan');
                    setJuraganPin('1234');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-brand-600 text-white font-bold text-[11px] flex-shrink-0"
                >
                  Isi Demo
                </button>
              </div>

              <div>
                <label className="block text-sm font-bold text-main mb-1.5">
                  Kode / Nomor HP Juragan
                </label>
                <input
                  type="text"
                  required
                  value={juraganId}
                  onChange={(e) => setJuraganId(e.target.value)}
                  placeholder="juragan atau 081200009000"
                  className="w-full px-4 py-3 rounded-2xl surface-elevated text-sm text-main focus:outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-main mb-1.5">PIN Juragan</label>
                <input
                  type="password"
                  required
                  value={juraganPin}
                  onChange={(e) => setJuraganPin(e.target.value)}
                  placeholder="4 digit PIN"
                  className="w-full px-4 py-3 rounded-2xl surface-elevated text-sm font-mono text-main focus:outline-none focus:border-brand-500"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-bold text-main mb-2">
                  Pilih Unit Gerobak Keliling (#1 – #5)
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {DEMO_CARTS_PREVIEW.map((item) => {
                    const active = selectedCartCode === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          setSelectedCartCode(item.code);
                          setCartPin(item.pin);
                        }}
                        className={`p-3 rounded-2xl border text-left flex items-center justify-between transition-all ${
                          active
                            ? 'border-accent-500 bg-accent-500/10'
                            : 'surface-elevated hover:border-brand-500/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-8 h-8 rounded-full text-white font-mono text-xs font-extrabold flex items-center justify-center"
                            style={{ backgroundColor: item.color }}
                          >
                            {item.code}
                          </span>
                          <span className="text-sm font-bold text-main">{item.label}</span>
                        </div>
                        <span className="font-mono text-[11px] text-muted">PIN: {item.pin}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-main mb-1.5">PIN Gerobak</label>
                <input
                  type="password"
                  required
                  value={cartPin}
                  onChange={(e) => setCartPin(e.target.value)}
                  placeholder="Contoh: 1111"
                  className="w-full px-4 py-3 rounded-2xl surface-elevated text-sm font-mono text-main focus:outline-none focus:border-brand-500"
                />
              </div>
            </>
          )}

          {authError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className={`w-full py-3.5 rounded-2xl text-white font-bold text-sm transition-colors disabled:opacity-50 ${
              loginTab === 'juragan'
                ? 'bg-brand-600 hover:bg-brand-700'
                : 'bg-accent-500 hover:bg-accent-600'
            }`}
          >
            {authLoading
              ? 'Memeriksa...'
              : loginTab === 'juragan'
              ? '👔 Masuk ke Dashboard Juragan (5 Gerobak)'
              : `🛒 Masuk ke Panel ${selectedCartCode}`}
          </button>
        </form>
      </div>
    );
  }

  // ==================== SCREEN 2: DASHBOARD JURAGAN ====================
  if (session.role === 'juragan') {
    const activeCount = carts.filter((c) => c.status !== 'offline').length;
    const lowStockCount = carts.filter(
      (c) => c.status === 'low_stock' || c.stockLevel === 'hampir_habis'
    ).length;
    const waitingCalls = carts.reduce(
      (sum, c) => sum + (c.callRequests || []).filter((r) => r.status !== 'done').length,
      0
    );
    const totalRoutePts = carts.reduce((sum, c) => sum + (c.todayRoute?.length || 0), 0);

    return (
      <div className="max-w-7xl mx-auto px-4 py-5 pb-28 space-y-5">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-brand-600">
              <Crown className="w-3.5 h-3.5" />
              DASHBOARD JURAGAN · AUTO-UPDATE 5 DETIK
            </div>
            <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main tracking-tight">
              {fleet?.businessName || 'Pantau 5 Gerobak Keliling'}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadFleet}
              className="px-3.5 py-2 rounded-xl surface-elevated text-xs font-semibold text-sub hover:border-brand-500 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Segarkan
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Ganti Akun
            </button>
          </div>
        </div>

        {/* 4 Mini KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="surface-card rounded-2xl p-4">
            <div className="text-xs text-muted">Gerobak Aktif Keliling</div>
            <div className="font-mono font-extrabold text-2xl text-emerald-600 mt-1">
              {activeCount} / {carts.length}
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-xs text-muted">Stok Hampir Habis</div>
            <div className="font-mono font-extrabold text-2xl text-amber-600 mt-1">
              {lowStockCount} unit
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-xs text-muted">Panggilan Pembeli Aktif</div>
            <div className="font-mono font-extrabold text-2xl text-accent-600 mt-1">
              {waitingCalls}
            </div>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="text-xs text-muted">Titik Jejak Rute Hari Ini</div>
            <div className="font-mono font-extrabold text-2xl text-brand-600 mt-1">
              {totalRoutePts} titik
            </div>
          </div>
        </div>

        {/* Overlap Area Warning */}
        {overlaps.length > 0 && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-1.5">
            <div className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Peringatan Area Bentrok (2 Gerobak Terlalu Berdekatan ≤ 150 m)
            </div>
            {overlaps.map((ov, idx) => (
              <div key={idx} className="text-xs text-sub">
                • <strong>{ov.cartAName}</strong> dan <strong>{ov.cartBName}</strong> hanya berjarak{' '}
                <strong className="font-mono">{ov.distanceMeters} m</strong> — arahkan salah satunya
                ke kompleks lain agar tidak rebutan pembeli.
              </div>
            ))}
          </div>
        )}

        {/* Map + 5 Carts List */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 surface-card rounded-2xl p-3 space-y-2.5 lg:sticky lg:top-24">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-xs font-bold text-main flex items-center gap-1.5">
                <Route className="w-4 h-4 text-brand-600" />
                Peta Live & Garis Rute 5 Gerobak
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFocusCartId(null);
                    setShowAllRoutes(true);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    !focusCartId ? 'bg-brand-600 text-white' : 'surface-elevated text-sub'
                  }`}
                >
                  Semua 5 Gerobak
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllRoutes((v) => !v)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold surface-elevated text-sub"
                >
                  {showAllRoutes ? 'Sembunyikan Garis Lain' : 'Tampilkan Semua Garis'}
                </button>
              </div>
            </div>

            <FleetMap
              carts={carts}
              focusCartId={focusCartId}
              showAllRoutes={showAllRoutes}
              onSelectCart={(id) => setFocusCartId(id)}
              className="h-[380px] lg:h-[520px] w-full rounded-xl"
            />
          </div>

          <div className="lg:col-span-5 space-y-3">
            {carts.map((cart) => {
              const st = STATUS_META[cart.status];
              const isFocused = focusCartId === cart.id;
              const openCalls = (cart.callRequests || []).filter((r) => r.status !== 'done').length;

              return (
                <div
                  key={cart.id}
                  onClick={() => setFocusCartId(cart.id)}
                  className={`surface-card rounded-2xl p-4 space-y-3 cursor-pointer transition-all ${
                    isFocused ? 'ring-2 ring-brand-600 border-brand-600' : 'hover:border-brand-500/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-10 h-10 rounded-full text-white font-mono text-sm font-extrabold flex items-center justify-center flex-shrink-0 shadow-sm"
                        style={{ backgroundColor: cart.color }}
                      >
                        #{cart.number}
                      </span>
                      <div>
                        <div className="font-sans font-bold text-sm text-main">{cart.name}</div>
                        <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-brand-600" />
                          <span>{cart.lastLocationLabel}</span>
                        </div>
                      </div>
                    </div>

                    <span className="font-mono text-[10px] text-muted whitespace-nowrap">
                      {formatRelativeTime(cart.lastUpdatedAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.badge}`}>
                      {st.label}
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full surface-elevated text-sub">
                      {STOCK_LABEL[cart.stockLevel]}
                    </span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full surface-elevated text-sub">
                      {cart.todayRoute?.length || 0} titik rute
                    </span>
                    {openCalls > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-accent-500 text-white">
                        👋 {openCalls} panggilan
                      </span>
                    )}
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setFocusCartId(cart.id)}
                      className="px-3 py-1.5 rounded-xl bg-brand-500/10 text-brand-700 text-xs font-bold hover:bg-brand-500/20"
                    >
                      Lihat Rute
                    </button>
                    <a
                      href={`https://wa.me/${normalizeWaNumber(cart.whatsapp)}?text=${encodeURIComponent(
                        `Halo ${cart.driverName}, posisi ${cart.name} di ${cart.lastLocationLabel} aman ya?`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl surface-elevated text-sub hover:border-emerald-500 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      WA Abang
                    </a>
                    <button
                      type="button"
                      onClick={() => handleUpdateCart(cart.id, { resetRoute: true })}
                      className="ml-auto px-2.5 py-1.5 rounded-xl text-[11px] text-muted hover:text-main inline-flex items-center gap-1"
                      title="Reset garis rute harian gerobak ini"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Rute
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== SCREEN 3: PANEL ABANG GEROBAK KELILING ====================
  const activeCalls = (myCart?.callRequests || []).filter((c) => c.status !== 'done');

  return (
    <div className="max-w-2xl mx-auto px-4 py-5 pb-28 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="w-12 h-12 rounded-2xl text-white font-mono text-base font-extrabold flex items-center justify-center shadow-md"
            style={{ backgroundColor: myCart?.color || '#0D9488' }}
          >
            {myCart?.code || 'G1'}
          </span>
          <div>
            <div className="text-[11px] font-mono text-muted uppercase">
              {fleet?.businessName || 'Armada Keliling'}
            </div>
            <h1 className="font-sans font-extrabold text-xl sm:text-2xl text-main">
              {myCart?.name || 'Memuat Gerobak...'}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="px-3.5 py-2 rounded-xl surface-elevated text-xs font-bold text-sub hover:border-brand-500 inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          Ganti Gerobak / Keluar
        </button>
      </div>

      {myCart && (
        <>
          {/* Incoming Buyer Calls ("Warga Manggil!") */}
          {activeCalls.length > 0 && (
            <div className="rounded-3xl bg-accent-500/10 border-2 border-accent-500/40 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-accent-600">
                <Bell className="w-4 h-4" />
                Ada {activeCalls.length} Warga Memanggil Gerobak Anda!
              </div>
              {activeCalls.map((call) => (
                <div key={call.id} className="p-3.5 rounded-2xl surface-card space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-main">👋 {call.buyerName}</div>
                      <div className="text-xs text-muted">{call.landmark}</div>
                      <div className="text-xs text-sub italic mt-1">"{call.note}"</div>
                    </div>
                    <span className="font-mono text-[10px] text-muted">
                      {formatRelativeTime(call.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildGoogleMapsWalkUrl(call.lat, call.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl surface-elevated text-main text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3.5 h-3.5 text-brand-600" />
                      Arah ke Pembeli
                    </a>
                    {call.status === 'waiting' && (
                      <button
                        type="button"
                        onClick={() => handleCallAction(myCart.id, call.id, 'heading')}
                        className="px-3 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-bold"
                      >
                        OTW Samperin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCallAction(myCart.id, call.id, 'done')}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Selesai
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Giant GPS Live Tracking Button */}
          <div className="surface-card rounded-3xl p-5 space-y-3">
            <button
              type="button"
              onClick={trackingLive ? stopLiveTracking : startLiveTracking}
              className={`w-full py-5 px-5 rounded-2xl font-extrabold text-base sm:text-lg text-white flex items-center justify-center gap-2.5 shadow-lg transition-all ${
                trackingLive
                  ? 'bg-red-600 hover:bg-red-700 shadow-red-600/25'
                  : 'bg-brand-600 hover:bg-brand-700 shadow-brand-600/25'
              }`}
            >
              {trackingLive ? (
                <>
                  <Square className="w-5 h-5 fill-current" />
                  HENTIKAN PELACAKAN GPS LIVE
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  MULAI KELILING (KIRIM GPS OTOMATIS)
                </>
              )}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={checkinNote}
                  onChange={(e) => setCheckinNote(e.target.value)}
                  placeholder="Catatan mangkal (opsional)"
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl surface-elevated text-xs text-main focus:outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleManualCheckIn}
                  className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex-shrink-0"
                >
                  📍 Lapor Mangkal
                </button>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={handleSimulateStep}
                className="py-2.5 px-3.5 rounded-xl surface-elevated hover:border-brand-500 text-main text-xs font-bold inline-flex items-center justify-center gap-1.5"
                title="Uji coba pergerakan gerobak di peta Juragan tanpa keluar ruangan"
              >
                <Footprints className="w-4 h-4 text-brand-600" />
                Simulasi Jalan +40m (Tes Rute)
              </button>
            </div>
          </div>

          {/* 1-Tap Status & Stock Controls */}
          <div className="surface-card rounded-3xl p-5 space-y-4">
            <div>
              <div className="text-xs font-bold text-sub mb-2">Status Keliling Sekarang</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'roaming', label: '🟢 Sedang Keliling' },
                    { id: 'parked', label: '🔵 Lagi Mangkal' },
                    { id: 'low_stock', label: '🟡 Hampir Habis' },
                    { id: 'offline', label: '⚫ Selesai Jualan' },
                  ] as Array<{ id: CartStatus; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleUpdateCart(myCart.id, { status: item.id })}
                    className={`py-3 px-3 rounded-xl text-xs font-bold border transition-colors ${
                      myCart.status === item.id
                        ? 'bg-brand-600 text-white border-brand-600'
                        : 'surface-elevated text-sub hover:border-brand-500'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-sub mb-2">Kondisi Stok Dagangan</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'banyak', label: 'Masih Banyak' },
                    { id: 'setengah', label: 'Setengah' },
                    { id: 'hampir_habis', label: 'Hampir Habis' },
                  ] as Array<{ id: CartStockLevel; label: string }>
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleUpdateCart(myCart.id, { stockLevel: s.id })}
                    className={`py-2.5 px-2 rounded-xl text-xs font-bold border ${
                      myCart.stockLevel === s.id
                        ? 'bg-accent-500 text-white border-accent-500'
                        : 'surface-elevated text-sub'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Driver's Own Today Route Map */}
          <div className="surface-card rounded-3xl p-3 space-y-2">
            <div className="flex items-center justify-between px-2 text-xs">
              <strong className="text-main">
                Jejak Rute Saya Hari Ini ({myCart.todayRoute?.length || 0} titik)
              </strong>
              <span className="font-mono text-[11px] text-muted">
                Update: {formatRelativeTime(myCart.lastUpdatedAt)}
              </span>
            </div>
            <FleetMap
              carts={[myCart]}
              focusCartId={myCart.id}
              showAllRoutes
              className="h-[300px] w-full rounded-2xl"
            />
          </div>
        </>
      )}
    </div>
  );
}
