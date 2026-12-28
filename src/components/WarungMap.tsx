import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers } from 'lucide-react';
import type { Warung } from '../types/jajanz';
import { formatDistance, haversineMeters, isSponsorshipActive } from '../lib/geo';

interface WarungMapProps {
  center: { lat: number; lng: number; accuracy?: number | null };
  theme: 'dark' | 'light';
  warungs?: Warung[];
  selectedWarungId?: string | null;
  radiusMeters?: number | null;
  onSelectWarung?: (warung: Warung) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickLocation?: (coords: { lat: number; lng: number }) => void;
  onRecenterGps?: () => void;
  resizeKey?: string | boolean;
  className?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function WarungMap({
  center,
  warungs = [],
  selectedWarungId,
  radiusMeters,
  onSelectWarung,
  pickerMode = false,
  pickedCoords,
  onPickLocation,
  onRecenterGps,
  resizeKey,
  className = 'h-[420px] w-full rounded-2xl',
}: WarungMapProps) {
  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectWarung);
  const onPickRef = useRef(onPickLocation);

  onSelectRef.current = onSelectWarung;
  onPickRef.current = onPickLocation;

  // Initialize Leaflet map at street-level zoom
  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: pickerMode ? 18 : 17,
      zoomControl: true,
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recalculate size on layout/tab changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [resizeKey]);

  // Switch between real OpenStreetMap Street tiles and Esri Satellite Imagery
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }

    if (mapStyle === 'satellite') {
      tileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '&copy; Esri World Imagery',
          maxZoom: 19,
        }
      ).addTo(map);
    } else {
      tileRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);
    }
  }, [mapStyle]);

  // Click handler for picker mode or custom location pick
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (onPickRef.current) {
        onPickRef.current({
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        });
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, []);

  // Pan smoothly when center changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([center.lat, center.lng], Math.max(map.getZoom(), pickerMode ? 18 : 16), {
      animate: true,
    });
    window.setTimeout(() => map.invalidateSize(), 100);
  }, [center.lat, center.lng, pickerMode]);

  // Render markers, user location, GPS accuracy, radius ring
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (pickerMode) {
      // Show existing warungs subtly as reference landmarks so user sees Warung Ibu Ita right beside them
      warungs.forEach((w) => {
        const refIcon = L.divIcon({
          className: 'jajanz-pin-wrapper',
          html: `<div class="jajanz-pin-stack"><div class="jajanz-pin" style="width:34px;height:34px;font-size:16px;opacity:0.85;"><span>${w.emoji || '🍲'}</span></div><div class="jajanz-pin-label">${escapeHtml(w.name)}</div></div>`,
          iconSize: [120, 52],
          iconAnchor: [60, 17],
        });
        L.marker([w.lat, w.lng], { icon: refIcon, interactive: false }).addTo(group);
      });

      const target = pickedCoords || center;
      const pinIcon = L.divIcon({
        className: 'jajanz-pin-wrapper',
        html: `<div class="jajanz-pin-stack"><div class="jajanz-pin is-selected">📍</div><div class="jajanz-pin-label">Titik Warung Baru</div></div>`,
        iconSize: [120, 62],
        iconAnchor: [60, 21],
      });
      L.marker([target.lat, target.lng], { icon: pinIcon, zIndexOffset: 600 }).addTo(group);
      return;
    }

    // Radius ring
    if (radiusMeters && radiusMeters > 0) {
      L.circle([center.lat, center.lng], {
        radius: radiusMeters,
        color: '#0D9488',
        weight: 1.5,
        dashArray: '6 6',
        fillColor: '#0D9488',
        fillOpacity: 0.06,
      }).addTo(group);
    }

    // GPS accuracy halo
    if (center.accuracy && center.accuracy > 5 && center.accuracy < 300) {
      L.circle([center.lat, center.lng], {
        radius: center.accuracy,
        color: '#2563EB',
        weight: 1,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
      }).addTo(group);
    }

    // User location dot
    const userIcon = L.divIcon({
      className: 'jajanz-pin-wrapper',
      html: `<div class="jajanz-user-dot"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    L.marker([center.lat, center.lng], { icon: userIcon, zIndexOffset: 500 })
      .bindTooltip('Posisi Anda', { className: 'jajanz-tooltip', direction: 'top', offset: [0, -10] })
      .addTo(group);

    // Warung pins with readable name labels
    warungs.forEach((w) => {
      const featured = isSponsorshipActive(w);
      const selected = w.id === selectedWarungId;
      const closed = w.status === 'closed';
      const dist = haversineMeters(center, { lat: w.lat, lng: w.lng });

      const classes = [
        'jajanz-pin',
        featured ? 'is-featured' : '',
        selected ? 'is-selected' : '',
        closed ? 'is-closed' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const icon = L.divIcon({
        className: 'jajanz-pin-wrapper',
        html: `<div class="jajanz-pin-stack"><div class="${classes}"><span>${w.emoji || '🍲'}</span><span class="jajanz-pin-dot ${w.status}"></span></div><div class="jajanz-pin-label">${escapeHtml(w.name)}</div></div>`,
        iconSize: [130, 62],
        iconAnchor: [65, 21],
      });

      const marker = L.marker([w.lat, w.lng], {
        icon,
        zIndexOffset: selected ? 400 : featured ? 200 : 100,
      });

      marker.bindTooltip(`${w.name} · ${formatDistance(dist)}`, {
        className: 'jajanz-tooltip',
        direction: 'top',
        offset: [0, -22],
      });

      marker.on('click', () => {
        if (onSelectRef.current) onSelectRef.current(w);
      });

      marker.addTo(group);
    });
  }, [center, warungs, selectedWarungId, radiusMeters, pickerMode, pickedCoords]);

  function handleFocusUser() {
    if (onRecenterGps) {
      onRecenterGps();
    }
    const map = mapRef.current;
    if (map) {
      map.setView([center.lat, center.lng], 18, { animate: true });
    }
  }

  return (
    <div className="relative">
      <div ref={containerRef} className={className} />

      {/* Floating Map Controls: Street/Satellite + Recenter */}
      <div className="absolute top-2.5 right-2.5 z-[400] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setMapStyle((s) => (s === 'street' ? 'satellite' : 'street'))}
          className="px-2.5 py-1.5 rounded-xl bg-white/95 text-slate-800 border border-slate-300 shadow-md text-[11px] font-bold inline-flex items-center gap-1 hover:bg-white"
          title="Ganti tampilan Peta Jalan / Satelit"
        >
          <Layers className="w-3.5 h-3.5 text-brand-600" />
          {mapStyle === 'street' ? 'Satelit' : 'Peta Jalan'}
        </button>

        {!pickerMode && (
          <button
            type="button"
            onClick={handleFocusUser}
            className="px-2.5 py-1.5 rounded-xl bg-white/95 text-slate-800 border border-slate-300 shadow-md text-[11px] font-bold inline-flex items-center gap-1 hover:bg-white"
            title="Pusatkan ke Posisi GPS Anda"
          >
            <Crosshair className="w-3.5 h-3.5 text-brand-600" />
            Posisi Saya
          </button>
        )}
      </div>
    </div>
  );
}
