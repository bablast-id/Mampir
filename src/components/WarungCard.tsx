import { Footprints, MapPin, MessageCircle, Sparkles, Users } from 'lucide-react';
import type { Warung } from '../types/jajanz';
import {
  buildOrderWaLink,
  formatDistance,
  formatRupiah,
  formatWalkTime,
  isSponsorshipActive,
} from '../lib/geo';
import { logWarungInteraction } from '../lib/api';

interface WarungCardProps {
  warung: Warung;
  distanceMeters: number;
  selected?: boolean;
  onOpenDetail: (warung: Warung) => void;
}

const STATUS_BADGE: Record<Warung['status'], { label: string; dot: string; pill: string }> = {
  open: {
    label: 'Buka',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
  },
  low_stock: {
    label: 'Hampir Habis',
    dot: 'bg-amber-500',
    pill: 'bg-amber-500/10 text-amber-700 border-amber-500/25',
  },
  closed: {
    label: 'Tutup',
    dot: 'bg-slate-400',
    pill: 'bg-slate-500/10 text-slate-500 border-slate-500/20',
  },
};

export function WarungCard({ warung, distanceMeters, selected, onOpenDetail }: WarungCardProps) {
  const statusInfo = STATUS_BADGE[warung.status];
  const featured = isSponsorshipActive(warung);
  const prices = warung.menus.map((m) => m.price);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 0;

  return (
    <article
      onClick={() => onOpenDetail(warung)}
      className={`surface-card rounded-2xl p-4 cursor-pointer transition-all hover:border-brand-500/50 hover:shadow-md ${
        selected ? 'ring-2 ring-brand-600 border-brand-600' : ''
      } ${featured ? 'border-accent-500/40' : ''}`}
    >
      {/* Top badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusInfo.pill}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
            <span>{statusInfo.label}</span>
            <span className="font-mono text-[11px] opacity-80">· {warung.openHours}</span>
          </span>

          {warung.googleMapsUrl && !warung.isDummy && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-500/10 text-brand-700 border border-brand-500/20">
              📍 Maps Asli
            </span>
          )}

          {warung.isDummy && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-500/10 text-slate-500 border border-slate-500/20">
              Data Contoh
            </span>
          )}

          {featured && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-accent-500/10 text-accent-600 border border-accent-500/25">
              <Sparkles className="w-3 h-3" />
              Sorotan Warga
            </span>
          )}

          {warung.hiddenGemStories.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/10 text-sky-600 border border-sky-500/25">
              💎 Hidden Gem ({warung.hiddenGemStories.length})
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1 text-xs font-mono font-medium text-brand-600">
          <Footprints className="w-3.5 h-3.5" />
          <span>{formatWalkTime(distanceMeters)}</span>
          <span className="text-muted">({formatDistance(distanceMeters)})</span>
        </div>
      </div>

      {/* Main row */}
      <div className="flex gap-3.5 items-start">
        {warung.photoDataUrl ? (
          <img
            src={warung.photoDataUrl}
            alt={warung.name}
            className="w-16 h-16 rounded-2xl object-cover border border-[var(--border-subtle)] flex-shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-2xl surface-elevated flex items-center justify-center text-3xl flex-shrink-0">
            {warung.emoji || '🍢'}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h3 className="font-sans font-bold text-base sm:text-lg leading-snug text-main truncate">
            {warung.name}
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Penjual: <span className="text-sub font-semibold">{warung.ownerName}</span> · {warung.area}
          </p>
          <p className="text-xs text-muted mt-1 flex items-start gap-1">
            <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-brand-600" />
            <span className="line-clamp-1">{warung.landmark}</span>
          </p>
        </div>
      </div>

      {/* Menu preview pills */}
      <div className="flex flex-wrap gap-1.5 mt-3">
        {warung.menus.slice(0, 3).map((m) => (
          <span
            key={m.id}
            className="text-xs px-2.5 py-1 rounded-lg surface-elevated text-sub"
          >
            {m.name} <strong className="text-main font-mono">{formatRupiah(m.price)}</strong>
          </span>
        ))}
      </div>

      {/* Price & actions footer */}
      <div className="mt-3.5 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono font-semibold text-main">
            {formatRupiah(minPrice)}
            {maxPrice > minPrice ? ` – ${formatRupiah(maxPrice)}` : ''}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 font-mono text-[11px] font-medium">
            Hemat ±Rp 15rb ongkir
          </span>
          <span className="inline-flex items-center gap-1 text-muted">
            <Users className="w-3.5 h-3.5" />
            {warung.stats.visitsCount} mampir
          </span>
        </div>

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onOpenDetail(warung)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition-colors"
          >
            Pesan & Arah
          </button>
          <a
            href={buildOrderWaLink(warung, [])}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => logWarungInteraction(warung.id, 'wa')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold surface-elevated text-sub hover:border-emerald-500 hover:text-emerald-600 inline-flex items-center gap-1.5 transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            WA
          </a>
        </div>
      </div>
    </article>
  );
}
