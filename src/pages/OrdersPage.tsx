import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Navigation,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import type { OrderStatus, PickupOrder, Warung } from '../types/jajanz';
import {
  buildGoogleMapsWalkUrl,
  formatRelativeTime,
  formatRupiah,
  normalizeWaNumber,
} from '../lib/geo';
import { updateOrderStatus } from '../lib/api';

interface OrdersPageProps {
  orders: PickupOrder[];
  warungs: Warung[];
  onOrderUpdated: (order: PickupOrder, warung: Warung | null) => void;
  onGoExplore: () => void;
  onToast: (message: string) => void;
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; badge: string; stepIndex: number }
> = {
  pending: {
    label: 'Menunggu Warung',
    badge: 'bg-amber-500/10 text-amber-700 border-amber-500/25',
    stepIndex: 0,
  },
  ready: {
    label: 'Siap Diambil!',
    badge: 'bg-brand-500/15 text-brand-700 border-brand-500/30',
    stepIndex: 1,
  },
  completed: {
    label: 'Selesai & Dibayar',
    badge: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
    stepIndex: 2,
  },
  cancelled: {
    label: 'Dibatalkan',
    badge: 'bg-slate-500/10 text-slate-500 border-slate-500/20',
    stepIndex: -1,
  },
};

export function OrdersPage({
  orders,
  warungs,
  onOrderUpdated,
  onGoExplore,
  onToast,
}: OrdersPageProps) {
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) =>
      tab === 'active'
        ? o.status === 'pending' || o.status === 'ready'
        : o.status === 'completed' || o.status === 'cancelled'
    );
  }, [orders, tab]);

  const activeCount = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'ready').length,
    [orders]
  );

  async function handleStatus(order: PickupOrder, status: OrderStatus) {
    setBusyId(order.id);
    try {
      const res = await updateOrderStatus(order.id, status);
      onOrderUpdated(res.order, res.warung);
      if (status === 'completed') {
        const mult = Math.round(order.totalAmount * 1.8);
        onToast(
          `Pesanan ${order.code} selesai! ${formatRupiah(order.totalAmount)} utuh ke ${order.ownerName} → memutar ±${formatRupiah(mult)} di ekonomi lokal.`
        );
      } else if (status === 'cancelled') {
        onToast(`Pesanan ${order.code} dibatalkan.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 pb-28 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-brand-600 font-semibold">
            Ambil Jalan Kaki · Bayar Langsung di Warung
          </span>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main tracking-tight mt-0.5">
            Pesanan Saya
          </h1>
        </div>
        <button
          type="button"
          onClick={onGoExplore}
          className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-colors"
        >
          + Cari Warung Lain
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex p-1 rounded-xl surface-card">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'active' ? 'bg-brand-600 text-white' : 'text-sub hover:text-main'
          }`}
        >
          Sedang Berjalan ({activeCount})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'history' ? 'bg-brand-600 text-white' : 'text-sub hover:text-main'
          }`}
        >
          Riwayat ({orders.length - activeCount})
        </button>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="surface-card rounded-3xl p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl surface-elevated flex items-center justify-center mx-auto text-brand-600">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h2 className="font-sans font-bold text-lg text-main">
            {tab === 'active' ? 'Belum ada pesanan ambil sendiri' : 'Belum ada riwayat pesanan'}
          </h2>
          <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
            Pilih warung di halaman Jelajah, tambahkan menu (+), lalu buat Tiket Ambil Sendiri
            agar penjual bisa menyiapkan pesanan sebelum Anda tiba — Rp 0 ongkir & Rp 0 komisi!
          </p>
          <button
            type="button"
            onClick={onGoExplore}
            className="mt-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
          >
            Jelajah Warung Sekitar
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const meta = STATUS_META[order.status];
            const warung = warungs.find((w) => w.id === order.warungId);
            const waText = `Halo ${order.ownerName}, saya ${order.buyerName} pemesan tiket ${order.code} di Mampir (${order.items
              .map((i) => `${i.name} ×${i.qty}`)
              .join(', ')}). Saya segera menuju warung!`;
            const waLink = `https://wa.me/${normalizeWaNumber(order.whatsapp)}?text=${encodeURIComponent(waText)}`;

            return (
              <div key={order.id} className="surface-card rounded-2xl p-5 space-y-4">
                {/* Ticket top */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-2xl surface-elevated flex items-center justify-center text-2xl flex-shrink-0">
                      {order.warungEmoji}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-brand-500/10 text-brand-700 border border-brand-500/20">
                          {order.code}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <h3 className="font-sans font-bold text-base text-main mt-1">
                        {order.warungName}
                      </h3>
                      <p className="text-xs text-muted flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-brand-600 flex-shrink-0" />
                        <span>{order.warungLandmark}</span>
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-muted">
                    {formatRelativeTime(order.createdAt)}
                  </span>
                </div>

                {/* Progress Stepper */}
                {order.status !== 'cancelled' && (
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    {['1. Diterima Warung', '2. Siap Diambil', '3. Selesai'].map((lbl, idx) => {
                      const done = meta.stepIndex >= idx;
                      return (
                        <div
                          key={lbl}
                          className={`px-2.5 py-1.5 rounded-xl text-center font-semibold border ${
                            done
                              ? 'bg-brand-500/10 border-brand-500/30 text-brand-700'
                              : 'surface-elevated text-muted'
                          }`}
                        >
                          {lbl}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Items */}
                <div className="p-3.5 rounded-xl surface-elevated space-y-1.5 text-xs">
                  {order.items.map((item) => (
                    <div key={item.menuId} className="flex justify-between text-sub">
                      <span>
                        {item.name} <strong className="font-mono">×{item.qty}</strong>
                      </span>
                      <span className="font-mono font-semibold text-main">
                        {formatRupiah(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                  {order.note && (
                    <p className="text-[11px] text-muted italic pt-1 border-t border-[var(--border-subtle)]">
                      Catatan: "{order.note}"
                    </p>
                  )}
                  <div className="pt-2 mt-1 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-brand-600" />
                      {order.pickupEta} · {order.paymentMethod}
                    </span>
                    <div className="text-right">
                      <span className="text-muted mr-1.5">Bayar di warung:</span>
                      <strong className="font-mono text-sm text-main">
                        {formatRupiah(order.totalAmount)}
                      </strong>
                      <span className="ml-2 text-[10px] font-mono text-emerald-700 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                        Rp 0 Fee
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {warung && (
                    <a
                      href={buildGoogleMapsWalkUrl(warung.lat, warung.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl surface-elevated hover:border-brand-500 text-main text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5 text-brand-600" />
                      Arah Jalan Kaki
                    </a>
                  )}
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl surface-elevated hover:border-emerald-500 text-sub text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    Kabar via WA
                  </a>

                  {(order.status === 'pending' || order.status === 'ready') && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleStatus(order, 'completed')}
                        className="ml-auto px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Sudah Saya Ambil & Bayar
                      </button>
                      {order.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleStatus(order, 'cancelled')}
                          className="px-3 py-2 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-500/10 inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Batal
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
