import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers } from 'lucide-react';
import type { FleetCart } from '../types/jajanz';
import { formatRelativeTime } from '../lib/geo';

interface FleetMapProps {
  carts: FleetCart[];
  focusCartId: string | null;
  showAllRoutes: boolean;
  onSelectCart?: (cartId: string) => void;
  className?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function FleetMap({
  carts,
  focusCartId,
  showAllRoutes,
  onSelectCart,
  className = 'h-[380px] w-full rounded-2xl',
}: FleetMapProps) {
  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectCart);
  onSelectRef.current = onSelectCart;

  const initialCenter = carts[0]
    ? { lat: carts[0].lat, lng: carts[0].lng }
    : { lat: -6.6011922, lng: 106.7877284 };

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: 16,
      zoomControl: true,
    });
    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);

    if (mapStyle === 'satellite') {
      tileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: '&copy; Esri World Imagery', maxZoom: 19 }
      ).addTo(map);
    } else {
      tileRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
    }
  }, [mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: [number, number][] = [];

    carts.forEach((cart) => {
      const isFocused = focusCartId === cart.id;
      const shouldDrawRoute = showAllRoutes || isFocused || carts.length === 1;

      if (shouldDrawRoute && cart.todayRoute && cart.todayRoute.length >= 2) {
        const latlngs = cart.todayRoute.map((p) => [p.lat, p.lng] as [number, number]);
        L.polyline(latlngs, {
          color: cart.color,
          weight: isFocused ? 5 : 3.5,
          opacity: isFocused ? 0.95 : 0.7,
          dashArray: cart.status === 'offline' ? '6 6' : undefined,
        }).addTo(group);

        // Start point marker
        const start = cart.todayRoute[0];
        L.circleMarker([start.lat, start.lng], {
          radius: 5,
          color: '#ffffff',
          weight: 2,
          fillColor: cart.color,
          fillOpacity: 1,
        })
          .bindTooltip(`Start #${cart.number} · ${formatRelativeTime(start.timestamp)}`, {
            className: 'jajanz-tooltip',
          })
          .addTo(group);

        // Intermediate stop dots
        cart.todayRoute.slice(1, -1).forEach((pt) => {
          L.circleMarker([pt.lat, pt.lng], {
            radius: 3.5,
            color: cart.color,
            weight: 1.5,
            fillColor: '#ffffff',
            fillOpacity: 1,
          })
            .bindTooltip(
              `${cart.name}${pt.note ? ` · ${pt.note}` : ''} (${formatRelativeTime(pt.timestamp)})`,
              { className: 'jajanz-tooltip' }
            )
            .addTo(group);
        });
      }

      // Live cart pin with numbered colored badge
      const isOffline = cart.status === 'offline';
      const statusDot =
        cart.status === 'roaming'
          ? '#10b981'
          : cart.status === 'parked'
          ? '#3b82f6'
          : cart.status === 'low_stock'
          ? '#f59e0b'
          : '#94a3b8';

      const cartIcon = L.divIcon({
        className: 'jajanz-pin-wrapper',
        html: `<div class="jajanz-pin-stack">
          <div style="position:relative;width:44px;height:44px;border-radius:999px;background:${cart.color};color:#fff;border:3px solid #fff;box-shadow:0 6px 16px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;opacity:${isOffline ? '0.55' : '1'};transform:${isFocused ? 'scale(1.14)' : 'scale(1)'};">
            #${cart.number}
            <span style="position:absolute;top:-3px;right:-3px;width:12px;height:12px;border-radius:999px;background:${statusDot};border:2px solid #fff;"></span>
          </div>
          <div class="jajanz-pin-label">${escapeHtml(cart.driverName)}</div>
        </div>`,
        iconSize: [120, 64],
        iconAnchor: [60, 22],
      });

      const marker = L.marker([cart.lat, cart.lng], {
        icon: cartIcon,
        zIndexOffset: isFocused ? 500 : 200,
      });

      marker.bindTooltip(
        `${cart.name} · ${cart.lastLocationLabel} (${formatRelativeTime(cart.lastUpdatedAt)})`,
        { className: 'jajanz-tooltip', direction: 'top', offset: [0, -24] }
      );

      marker.on('click', () => {
        if (onSelectRef.current) onSelectRef.current(cart.id);
      });

      marker.addTo(group);
      bounds.push([cart.lat, cart.lng]);

      // Buyer call pins for this cart
      (cart.callRequests || [])
        .filter((c) => c.status !== 'done')
        .forEach((call) => {
          const callIcon = L.divIcon({
            className: 'jajanz-pin-wrapper',
            html: `<div class="jajanz-pin-stack"><div class="jajanz-pin is-featured" style="width:36px;height:36px;font-size:17px;">👋</div><div class="jajanz-pin-label">Panggil #${cart.number}: ${escapeHtml(call.buyerName)}</div></div>`,
            iconSize: [140, 56],
            iconAnchor: [70, 18],
          });
          L.marker([call.lat, call.lng], { icon: callIcon, zIndexOffset: 600 })
            .bindTooltip(`${call.buyerName}: "${call.note}"`, { className: 'jajanz-tooltip' })
            .addTo(group);
          bounds.push([call.lat, call.lng]);
        });
    });

    if (focusCartId) {
      const target = carts.find((c) => c.id === focusCartId);
      if (target) {
        map.setView([target.lat, target.lng], 17, { animate: true });
      }
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 17 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 17, { animate: true });
    }
  }, [carts, focusCartId, showAllRoutes]);

  return (
    <div className="relative">
      <div ref={containerRef} className={className} />
      <div className="absolute top-2.5 right-2.5 z-[400]">
        <button
          type="button"
          onClick={() => setMapStyle((s) => (s === 'street' ? 'satellite' : 'street'))}
          className="px-2.5 py-1.5 rounded-xl bg-white/95 text-slate-800 border border-slate-300 shadow-md text-[11px] font-bold inline-flex items-center gap-1 hover:bg-white"
        >
          <Layers className="w-3.5 h-3.5 text-brand-600" />
          {mapStyle === 'street' ? 'Satelit' : 'Peta Jalan'}
        </button>
      </div>
    </div>
  );
}
