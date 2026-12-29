import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppRoute, FleetCart, ImpactSummary, PickupOrder, UserCoords, Warung } from './types/jajanz';
import {
  fetchImpact,
  fetchOrders,
  fetchPublicCarts,
  fetchWarungDetail,
  fetchWarungs,
} from './lib/api';
import { DEFAULT_COORDS, haversineMeters, reverseGeocodeCoords } from './lib/geo';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { WarungDetailModal } from './components/WarungDetailModal';
import { Toast } from './components/Toast';
import {
  InstallAppBanner,
  type BeforeInstallPromptEvent,
} from './components/InstallAppBanner';
import { MobileInstallModal } from './components/MobileInstallModal';
import { ExplorePage } from './pages/ExplorePage';
import { OrdersPage } from './pages/OrdersPage';
import { FleetPage } from './pages/FleetPage';
import { RegisterWarungPage } from './pages/RegisterWarungPage';
import { SellerPanelPage } from './pages/SellerPanelPage';
import { ImpactPage } from './pages/ImpactPage';

function pathToRoute(pathname: string): AppRoute {
  if (pathname.startsWith('/pesanan')) return 'orders';
  if (pathname.startsWith('/armada')) return 'fleet';
  if (pathname.startsWith('/daftar')) return 'register';
  if (pathname.startsWith('/kelola')) return 'seller';
  if (pathname.startsWith('/dampak')) return 'impact';
  return 'explore';
}

function routeToPath(route: AppRoute): string {
  switch (route) {
    case 'orders':
      return '/pesanan';
    case 'fleet':
      return '/armada';
    case 'register':
      return '/daftar';
    case 'seller':
      return '/kelola';
    case 'impact':
      return '/dampak';
    default:
      return '/';
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => pathToRoute(window.location.pathname));
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('jajanz_clean_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [mobilePreview, setMobilePreview] = useState(false);

  const [warungs, setWarungs] = useState<Warung[]>([]);
  const [roamingCarts, setRoamingCarts] = useState<FleetCart[]>([]);
  const [orders, setOrders] = useState<PickupOrder[]>([]);
  const [impact, setImpact] = useState<ImpactSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [userCoords, setUserCoords] = useState<UserCoords>(DEFAULT_COORDS);
  const [gpsStatus, setGpsStatus] = useState<'detecting' | 'active' | 'denied' | 'unsupported'>(
    'detecting'
  );
  const [selectedWarung, setSelectedWarung] = useState<Warung | null>(null);
  const [sellerFocusId, setSellerFocusId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showMobileQr, setShowMobileQr] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('jajanz_clean_theme', theme);
  }, [theme]);

  const applyLivePosition = useCallback((pos: GeolocationPosition) => {
    const lat = Number(pos.coords.latitude.toFixed(6));
    const lng = Number(pos.coords.longitude.toFixed(6));
    const accuracy = Math.round(pos.coords.accuracy || 0);
    setGpsStatus('active');
    setUserCoords((prev) => ({
      lat,
      lng,
      accuracy,
      isLiveGps: true,
      label: prev.isLiveGps && prev.label ? prev.label : 'Lokasi GPS Anda',
    }));

    reverseGeocodeCoords(lat, lng).then((geo) => {
      if (!geo) return;
      setUserCoords((prev) =>
        prev.isLiveGps ? { ...prev, label: geo.shortLabel } : prev
      );
    });
  }, []);

  const requestLiveGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unsupported');
      return;
    }
    setGpsStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      (pos) => applyLivePosition(pos),
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  }, [applyLivePosition]);

  // Auto-detect real user GPS on app startup & track movement
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unsupported');
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => applyLivePosition(pos),
      () => {
        setGpsStatus((prev) => (prev === 'active' ? prev : 'denied'));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 8000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [applyLivePosition]);

  const loadPublicCarts = useCallback(async () => {
    try {
      const list = await fetchPublicCarts();
      setRoamingCarts(list);
    } catch {
      // ignore
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [wList, oList, imp, cList] = await Promise.all([
        fetchWarungs(),
        fetchOrders(),
        fetchImpact(),
        fetchPublicCarts(),
      ]);
      setWarungs(wList);
      setOrders(oList);
      setImpact(imp);
      setRoamingCarts(cList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data warung.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const t = window.setInterval(loadPublicCarts, 12000);
    return () => window.clearInterval(t);
  }, [loadPublicCarts]);

  useEffect(() => {
    const onPop = () => setRoute(pathToRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'ready').length,
    [orders]
  );

  function navigate(next: AppRoute) {
    setRoute(next);
    const nextPath = routeToPath(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleOpenDetail(warung: Warung) {
    setSelectedWarung(warung);
    try {
      const fresh = await fetchWarungDetail(warung.id);
      setSelectedWarung(fresh);
      setWarungs((prev) => prev.map((w) => (w.id === fresh.id ? fresh : w)));
    } catch {
      // keep optimistic copy
    }
  }

  function handleWarungUpdated(updated: Warung) {
    setWarungs((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
    setSelectedWarung((prev) => (prev && prev.id === updated.id ? updated : prev));
    fetchImpact().then(setImpact).catch(() => {});
  }

  function handleWarungCreated(created: Warung) {
    setWarungs((prev) => [created, ...prev]);
    fetchImpact().then(setImpact).catch(() => {});
  }

  function handleOrderCreated(order: PickupOrder) {
    setOrders((prev) => [order, ...prev]);
    setSelectedWarung(null);
    navigate('orders');
    showToast(`Tiket ${order.code} dibuat! Tunjukkan ke ${order.ownerName} saat ambil di warung.`);
    fetchImpact().then(setImpact).catch(() => {});
  }

  function handleOrderUpdated(order: PickupOrder, updatedWarung: Warung | null) {
    setOrders((prev) => prev.map((o) => (o.id === order.id ? order : o)));
    if (updatedWarung) {
      setWarungs((prev) => prev.map((w) => (w.id === updatedWarung.id ? updatedWarung : w)));
    }
    fetchImpact().then(setImpact).catch(() => {});
  }

  function handleWarungDeleted(deletedId: string) {
    setWarungs((prev) => prev.filter((w) => w.id !== deletedId));
    setOrders((prev) => prev.filter((o) => o.warungId !== deletedId));
    setSelectedWarung((prev) => (prev && prev.id === deletedId ? null : prev));
    fetchImpact().then(setImpact).catch(() => {});
  }

  const mainContent = (
    <main className="flex-1">
      {route === 'explore' && (
        <ExplorePage
          warungs={warungs}
          roamingCarts={roamingCarts}
          loading={loading}
          theme={theme}
          mobilePreview={mobilePreview}
          userCoords={userCoords}
          gpsStatus={gpsStatus}
          onRequestGps={requestLiveGps}
          onChangeCoords={setUserCoords}
          onOpenDetail={handleOpenDetail}
          onOpenFleet={() => navigate('fleet')}
          onToast={showToast}
        />
      )}

      {route === 'fleet' && (
        <FleetPage onToast={showToast} onPublicCartsChanged={loadPublicCarts} />
      )}

      {route === 'orders' && (
        <OrdersPage
          orders={orders}
          warungs={warungs}
          onOrderUpdated={handleOrderUpdated}
          onGoExplore={() => navigate('explore')}
          onToast={showToast}
        />
      )}

      {route === 'register' && (
        <RegisterWarungPage
          theme={theme}
          userCoords={userCoords}
          existingWarungs={warungs}
          onRequestGps={requestLiveGps}
          onWarungCreated={handleWarungCreated}
          onGoExplore={() => navigate('explore')}
          onGoSeller={(id) => {
            setSellerFocusId(id);
            navigate('seller');
          }}
          onToast={showToast}
        />
      )}

      {route === 'seller' && (
        <SellerPanelPage
          warungs={warungs}
          orders={orders}
          initialWarungId={sellerFocusId}
          onWarungUpdated={handleWarungUpdated}
          onWarungDeleted={handleWarungDeleted}
          onOrderUpdated={handleOrderUpdated}
          onGoRegister={() => navigate('register')}
          onToast={showToast}
        />
      )}

      {route === 'impact' && <ImpactPage impact={impact} onRefresh={loadAll} />}
    </main>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <InstallAppBanner
        deferredPrompt={deferredPrompt}
        onInstalled={() => {
          setDeferredPrompt(null);
          showToast('🎉 Aplikasi Mampir berhasil dipasang di layar utama HP Anda!');
        }}
        onOpenQrModal={() => setShowMobileQr(true)}
      />

      <Header
        route={route}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        activeOrdersCount={activeOrdersCount}
        mobilePreview={mobilePreview}
        onToggleMobilePreview={() => setMobilePreview((v) => !v)}
        onOpenMobileQr={() => setShowMobileQr(true)}
      />

      {mobilePreview ? (
        <div className="flex-1 py-4 px-4 flex justify-center items-start bg-[var(--bg-elevated)]">
          <div className="w-full max-w-[420px] h-[calc(100vh-6rem)] max-h-[820px] rounded-[2.2rem] border-4 border-slate-800 bg-[var(--bg-base)] shadow-2xl overflow-hidden flex flex-col">
            <div className="h-6 bg-slate-900 flex items-center justify-center shrink-0">
              <div className="w-20 h-1.5 rounded-full bg-slate-700" />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
              {mainContent}
            </div>
            <BottomNav
              route={route}
              onNavigate={navigate}
              activeOrdersCount={activeOrdersCount}
              mobilePreview
            />
          </div>
        </div>
      ) : (
        <>
          {mainContent}
          <BottomNav
            route={route}
            onNavigate={navigate}
            activeOrdersCount={activeOrdersCount}
          />
        </>
      )}

      {selectedWarung && (
        <WarungDetailModal
          warung={selectedWarung}
          userCoords={userCoords}
          distanceMeters={haversineMeters(userCoords, {
            lat: selectedWarung.lat,
            lng: selectedWarung.lng,
          })}
          onClose={() => setSelectedWarung(null)}
          onWarungUpdated={handleWarungUpdated}
          onOrderCreated={handleOrderCreated}
          onVisitLogged={(msg) => {
            showToast(msg);
            fetchImpact().then(setImpact).catch(() => {});
          }}
          onToast={showToast}
        />
      )}

      {showMobileQr && (
        <MobileInstallModal
          deferredPrompt={deferredPrompt}
          onClose={() => setShowMobileQr(false)}
          onInstalled={() => {
            setDeferredPrompt(null);
            showToast('🎉 Aplikasi Mampir berhasil dipasang!');
          }}
          onToast={showToast}
        />
      )}

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
