import { useMemo } from 'react';
import { Footprints, Navigation, Store } from 'lucide-react';
import type { UserCoords, Warung } from '../types/jajanz';
import {
  bearingRadians,
  buildGoogleMapsWalkUrl,
  compassDirectionLabel,
  formatDistance,
  formatWalkTime,
  isSponsorshipActive,
} from '../lib/geo';

interface RadarItem {
  warung: Warung;
  distance: number;
}

interface WarungRadarProps {
  userCoords: UserCoords;
  items: RadarItem[];
  radiusMeters: number | null;
  selectedId: string | null;
  onSelect: (warungId: string) => void;
  onOpenDetail: (warung: Warung) => void;
}

interface PlottedNode {
  warung: Warung;
  distance: number;
  bearing: number;
  x: number; // 0..400
  y: number; // 0..400
}

const CENTER = 200;
const RING_R1 = 66;
const RING_R2 = 114;
const RING_R3 = 162;

function computeMaxScale(items: RadarItem[], radiusMeters: number | null): number {
  if (radiusMeters && radiusMeters > 0) return radiusMeters;
  if (items.length === 0) return 500;
  const maxShown = Math.max(...items.slice(0, 8).map((i) => i.distance));
  if (maxShown <= 200) return 250;
  if (maxShown <= 450) return 500;
  if (maxShown <= 900) return 1000;
  if (maxShown <= 2200) return 2500;
  return Math.min(10000, Math.ceil(maxShown / 1000) * 1000);
}

export function WarungRadar({
  userCoords,
  items,
  radiusMeters,
  selectedId,
  onSelect,
  onOpenDetail,
}: WarungRadarProps) {
  const visibleItems = useMemo(() => items.slice(0, 10), [items]);
  const maxScale = useMemo(
    () => computeMaxScale(visibleItems, radiusMeters),
    [visibleItems, radiusMeters]
  );

  const ringLabels = useMemo(() => {
    const r1 = Math.round(maxScale * 0.25);
    const r2 = Math.round(maxScale * 0.55);
    return [formatDistance(r1), formatDistance(r2), formatDistance(maxScale)];
  }, [maxScale]);

  const plottedNodes = useMemo<PlottedNode[]>(() => {
    const nodes: PlottedNode[] = visibleItems.map(({ warung, distance }, idx) => {
      let bearing = bearingRadians(userCoords, { lat: warung.lat, lng: warung.lng });
      // If warung is practically on top of user (< 3m), spread neatly by index
      if (distance < 3) {
        bearing = ((idx * 65 + 40) * Math.PI) / 180;
      }
      const norm = Math.min(1, distance / Math.max(1, maxScale));
      // Smooth non-linear curve so close warungs (10–150m) remain clear and well spaced
      const r = RING_R1 + Math.pow(norm, 0.72) * (RING_R3 - RING_R1);
      const x = CENTER + Math.sin(bearing) * r;
      const y = CENTER - Math.cos(bearing) * r;
      return { warung, distance, bearing, x, y };
    });

    // Gentle anti-overlap pass so neighboring warungs never cover each other
    const minSep = 58;
    for (let iter = 0; iter < 10; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const dist = Math.hypot(dx, dy) || 0.01;
          if (dist < minSep) {
            const push = (minSep - dist) / 2;
            const ux = dx / dist;
            const uy = dy / dist;
            nodes[i].x -= ux * push;
            nodes[i].y -= uy * push;
            nodes[j].x += ux * push;
            nodes[j].y += uy * push;
          }
        }
        // Keep every node safely within [RING_R1 - 4, RING_R3] from center
        const vx = nodes[i].x - CENTER;
        const vy = nodes[i].y - CENTER;
        const vr = Math.hypot(vx, vy) || 1;
        const clampedR = Math.max(RING_R1 - 2, Math.min(RING_R3, vr));
        nodes[i].x = CENTER + (vx / vr) * clampedR;
        nodes[i].y = CENTER + (vy / vr) * clampedR;
      }
    }

    return nodes;
  }, [visibleItems, userCoords, maxScale]);

  const activeNode = useMemo(() => {
    if (plottedNodes.length === 0) return null;
    return plottedNodes.find((n) => n.warung.id === selectedId) || plottedNodes[0];
  }, [plottedNodes, selectedId]);

  return (
    <div className="space-y-3">
      {/* Square Radar Canvas */}
      <div className="relative w-full aspect-square max-w-[430px] mx-auto rounded-2xl overflow-hidden border border-[var(--border-subtle)] radar-surface select-none">
        {/* Subtle rotating radar sweep */}
        <div
          className="absolute inset-4 rounded-full radar-sweep pointer-events-none"
          aria-hidden="true"
        />

        {/* SVG Concentric Rings, Crosshairs, Labels & Connection Vector */}
        <svg
          viewBox="0 0 400 400"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Subtle compass crosshairs */}
          <line
            x1="200"
            y1="26"
            x2="200"
            y2="374"
            stroke="currentColor"
            className="text-slate-400/20"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <line
            x1="26"
            y1="200"
            x2="374"
            y2="200"
            stroke="currentColor"
            className="text-slate-400/20"
            strokeWidth="1"
            strokeDasharray="3 5"
          />

          {/* 3 Concentric Orbit Rings */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RING_R3}
            fill="none"
            stroke="#94A3B8"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RING_R2}
            fill="none"
            stroke="#0D9488"
            strokeOpacity="0.25"
            strokeWidth="1.2"
          />
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RING_R1}
            fill="none"
            stroke="#14B8A6"
            strokeOpacity="0.4"
            strokeWidth="1.3"
            strokeDasharray="4 4"
          />

          {/* Connecting line from Titik Kita to selected/nearest Warung */}
          {activeNode && (
            <line
              x1={CENTER}
              y1={CENTER}
              x2={activeNode.x}
              y2={activeNode.y}
              stroke="#0D9488"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeOpacity="0.7"
            />
          )}

          {/* Compass labels */}
          <text
            x="200"
            y="18"
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-mono font-bold"
          >
            U
          </text>
          <text
            x="386"
            y="204"
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-mono font-bold"
          >
            T
          </text>
          <text
            x="200"
            y="391"
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-mono font-bold"
          >
            S
          </text>
          <text
            x="14"
            y="204"
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-mono font-bold"
          >
            B
          </text>

          {/* Ring distance labels */}
          <text
            x="204"
            y={CENTER - RING_R1 - 4}
            className="fill-teal-600/75 text-[9px] font-mono font-semibold"
          >
            {ringLabels[0]}
          </text>
          <text
            x="204"
            y={CENTER - RING_R2 - 4}
            className="fill-teal-600/65 text-[9px] font-mono font-semibold"
          >
            {ringLabels[1]}
          </text>
          <text
            x="204"
            y={CENTER - RING_R3 - 4}
            className="fill-slate-400 text-[9px] font-mono font-semibold"
          >
            {ringLabels[2]}
          </text>
        </svg>

        {/* Center Hub: TITIK KITA */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center pointer-events-none"
          title="Posisi Anda Saat Ini"
        >
          <div className="relative flex items-center justify-center">
            <span className="absolute w-16 h-16 rounded-full bg-brand-500/15 border border-brand-500/35 radar-pulse-ring" />
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30 border-2 border-white flex items-center justify-center text-lg">
              🍢
            </div>
          </div>
          <span className="mt-1 px-2 py-0.5 rounded-full bg-brand-600 text-white font-mono text-[9px] font-bold tracking-wider shadow-sm">
            KITA
          </span>
        </div>

        {/* Surrounding Warung / UMKM Circular Nodes */}
        {plottedNodes.map((node) => {
          const isSelected = activeNode?.warung.id === node.warung.id;
          const featured = isSponsorshipActive(node.warung);
          const closed = node.warung.status === 'closed';

          const ringClass = isSelected
            ? 'border-2 border-brand-600 ring-4 ring-brand-500/20 scale-110'
            : featured
            ? 'border-2 border-accent-500 ring-2 ring-accent-500/15'
            : node.warung.status === 'open'
            ? 'border-2 border-emerald-500/80'
            : node.warung.status === 'low_stock'
            ? 'border-2 border-amber-500'
            : 'border border-slate-300 opacity-65';

          const dotColor =
            node.warung.status === 'open'
              ? 'bg-emerald-500'
              : node.warung.status === 'low_stock'
              ? 'bg-amber-500'
              : 'bg-slate-400';

          return (
            <button
              key={node.warung.id}
              type="button"
              onClick={() => {
                if (isSelected) {
                  onOpenDetail(node.warung);
                } else {
                  onSelect(node.warung.id);
                }
              }}
              style={{
                left: `${(node.x / 400) * 100}%`,
                top: `${(node.y / 400) * 100}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group transition-transform ${
                isSelected ? 'z-30' : 'z-10 hover:z-25'
              }`}
            >
              <div
                className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[var(--bg-card)] shadow-md flex items-center justify-center text-lg sm:text-xl transition-all ${ringClass} ${
                  closed ? 'grayscale-[40%]' : ''
                }`}
              >
                <span>{node.warung.emoji || '🍲'}</span>
                <span
                  className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--bg-card)] ${dotColor}`}
                />
              </div>

              <div
                className={`mt-1 px-2 py-0.5 rounded-full text-[10px] leading-tight shadow-sm border max-w-[108px] truncate ${
                  isSelected
                    ? 'bg-brand-600 text-white border-brand-600 font-bold'
                    : 'bg-[var(--bg-card)]/95 text-main border-[var(--border-subtle)] font-semibold'
                }`}
              >
                {node.warung.name.replace(/\s*\(Contoh\)$/i, '')}
              </div>
              <span
                className={`font-mono text-[9px] mt-0.5 px-1.5 rounded ${
                  isSelected ? 'text-brand-700 font-bold bg-brand-500/10' : 'text-muted'
                }`}
              >
                {formatDistance(node.distance)}
              </span>
            </button>
          );
        })}

        {plottedNodes.length === 0 && (
          <div className="absolute inset-x-6 bottom-5 text-center">
            <span className="inline-block px-3 py-1.5 rounded-full bg-[var(--bg-card)]/90 border border-[var(--border-subtle)] text-xs text-muted">
              Belum ada Warung / UMKM pada filter ini
            </span>
          </div>
        )}
      </div>

      {/* Selected Warung / UMKM Quick Action Bar */}
      {activeNode && (
        <div className="p-3 rounded-2xl surface-elevated flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl surface-card flex items-center justify-center text-xl flex-shrink-0">
              {activeNode.warung.emoji || '🍲'}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-main truncate">{activeNode.warung.name}</div>
              <div className="text-[11px] text-muted flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-semibold text-brand-700 inline-flex items-center gap-1">
                  <Footprints className="w-3 h-3" />
                  {formatDistance(activeNode.distance)} · {formatWalkTime(activeNode.distance)}
                </span>
                <span>· arah {compassDirectionLabel(activeNode.bearing)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <a
              href={buildGoogleMapsWalkUrl(activeNode.warung.lat, activeNode.warung.lng, userCoords)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl surface-card hover:border-brand-500 text-sub text-xs font-semibold inline-flex items-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5 text-brand-600" />
              Arah
            </a>
            <button
              type="button"
              onClick={() => onOpenDetail(activeNode.warung)}
              className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5" />
              Lihat Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
