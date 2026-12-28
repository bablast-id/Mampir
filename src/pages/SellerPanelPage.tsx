import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChefHat,
  Copy,
  Eye,
  Inbox,
  MessageCircle,
  Navigation,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type { MenuItem, OrderStatus, PickupOrder, Warung, WarungStatus } from '../types/jajanz';
import { deleteWarung, updateOrderStatus, updateWarungMenus, updateWarungStatus } from '../lib/api';
import { formatRelativeTime, formatRupiah, isSponsorshipActive } from '../lib/geo';

interface SellerPanelPageProps {
  warungs: Warung[];
  orders: PickupOrder[];
  initialWarungId?: string | null;
  onWarungUpdated: (updated: Warung) => void;
  onWarungDeleted: (deletedId: string) => void;
  onOrderUpdated: (order: PickupOrder, warung: Warung | null) => void;
  onGoRegister: () => void;
  onToast: (message: string) => void;
}

export function SellerPanelPage({
  warungs,
  orders,
  initialWarungId,
  onWarungUpdated,
  onWarungDeleted,
  onOrderUpdated,
  onGoRegister,
  onToast,
}: SellerPanelPageProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [waLookup, setWaLookup] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const [editMenus, setEditMenus] = useState<MenuItem[]>([]);
  const [editHours, setEditHours] = useState('');
  const [savingMenus, setSavingMenus] = useState(false);
  const [copiedBroadcast, setCopiedBroadcast] = useState(false);

  useEffect(() => {
    if (warungs.length === 0) return;
    if (initialWarungId && warungs.some((w) => w.id === initialWarungId)) {
      setSelectedId(initialWarungId);
      return;
    }
    if (selectedId && warungs.some((w) => w.id === selectedId)) return;

    try {
      const saved = JSON.parse(localStorage.getItem('jajanz_my_warung_ids') || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        const match = warungs.find((w) => saved.includes(w.id));
        if (match) {
          setSelectedId(match.id);
          return;
        }
      }
    } catch {
      // ignore
    }
    setSelectedId(warungs[0].id);
  }, [warungs, initialWarungId, selectedId]);

  const currentWarung = useMemo(
    () => warungs.find((w) => w.id === selectedId) || null,
    [warungs, selectedId]
  );

  const incomingOrders = useMemo(() => {
    if (!currentWarung) return [];
    return orders.filter(
      (o) => o.warungId === currentWarung.id && (o.status === 'pending' || o.status === 'ready')
    );
  }, [orders, currentWarung]);

  useEffect(() => {
    if (!currentWarung) return;
    setEditMenus(currentWarung.menus.map((m) => ({ ...m })));
    setEditHours(currentWarung.openHours);
  }, [currentWarung]);

  function handleFindByWa(e: React.FormEvent) {
    e.preventDefault();
    const digits = waLookup.replace(/\D/g, '');
    if (!digits) return;
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
    const found = warungs.find(
      (w) => w.whatsapp.includes(normalized) || w.whatsapp.endsWith(digits.slice(-8))
    );
    if (found) {
      setSelectedId(found.id);
      onToast(`Ditemukan: ${found.name} (${found.ownerName})`);
    } else {
      onToast('Nomor WA belum terdaftar. Coba pilih dari daftar warung di bawah atau daftar baru.');
    }
  }

  async function handleStatusChange(status: WarungStatus) {
    if (!currentWarung) return;
    setSavingStatus(true);
    try {
      const updated = await updateWarungStatus(currentWarung.id, status);
      onWarungUpdated(updated);
      const label =
        status === 'open'
          ? '🟢 BUKA SEKARANG'
          : status === 'low_stock'
          ? '🟡 HAMPIR HABIS'
          : '🔴 TUTUP DULU';
      onToast(`Status ${updated.name} diubah ke ${label}. Peta langsung diperbarui!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengubah status.');
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleOrderAction(order: PickupOrder, nextStatus: OrderStatus) {
    setBusyOrderId(order.id);
    try {
      const res = await updateOrderStatus(order.id, nextStatus);
      onOrderUpdated(res.order, res.warung);
      if (nextStatus === 'ready') {
        onToast(`Pesanan ${order.code} ditandai SIAP DIAMBIL oleh ${order.buyerName}!`);
      } else if (nextStatus === 'completed') {
        onToast(
          `Pesanan ${order.code} selesai! ${formatRupiah(order.totalAmount)} masuk 100% utuh ke catatan warung.`
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses pesanan.');
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleSaveMenus(e: React.FormEvent) {
    e.preventDefault();
    if (!currentWarung) return;
    const cleaned = editMenus.filter((m) => m.name.trim().length > 0 && m.price >= 500);
    if (cleaned.length === 0) {
      onToast('Minimal harus ada 1 menu valid.');
      return;
    }
    setSavingMenus(true);
    try {
      const updated = await updateWarungMenus(currentWarung.id, {
        menus: cleaned,
        openHours: editHours.trim(),
      });
      onWarungUpdated(updated);
      onToast('Menu dan jam buka berhasil disimpan!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan menu.');
    } finally {
      setSavingMenus(false);
    }
  }

  const broadcastText = currentWarung
    ? [
        `Halo tetangga! ${currentWarung.emoji} *${currentWarung.name}* (${currentWarung.ownerName}) hari ini *${
          currentWarung.status === 'open'
            ? 'SUDAH BUKA'
            : currentWarung.status === 'low_stock'
            ? 'STOK HAMPIR HABIS'
            : 'TUTUP DULU'
        }* ya!`,
        `📍 Patokan: ${currentWarung.landmark}`,
        `🕒 Jam: ${currentWarung.openHours}`,
        `Menu tersedia: ${currentWarung.menus
          .filter((m) => m.available)
          .slice(0, 4)
          .map((m) => `${m.name} (${formatRupiah(m.price)})`)
          .join(', ')}`,
        `Tanpa ongkir, harga asli warung. Lihat di Mampir: ${window.location.origin}`,
      ].join('\n')
    : '';

  async function handleCopyBroadcast() {
    try {
      await navigator.clipboard.writeText(broadcastText);
      setCopiedBroadcast(true);
      onToast('Pesan pengumuman buka warung disalin!');
      window.setTimeout(() => setCopiedBroadcast(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handleDeleteCurrentWarung() {
    if (!currentWarung) return;
    if (!window.confirm(`Hapus "${currentWarung.name}" dari daftar Mampir?`)) return;
    try {
      await deleteWarung(currentWarung.id);
      onWarungDeleted(currentWarung.id);
      setSelectedId('');
      onToast(`${currentWarung.name} telah dihapus.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus warung.');
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 pb-28 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-brand-600 font-semibold">
            Panel Penjual Ramah 50+ · 1 Ketukan
          </span>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main tracking-tight mt-0.5">
            Lapak Saya
          </h1>
        </div>
        <button
          type="button"
          onClick={onGoRegister}
          className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-colors"
        >
          + Daftar Warung Baru
        </button>
      </div>

      {/* Warung Switcher */}
      <div className="surface-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-sub mb-1.5">
            Pilih Warung (Warung Anda atau Demo Penjual)
          </label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl surface-elevated text-sm text-main focus:outline-none focus:border-brand-500"
          >
            {warungs.map((w) => (
              <option key={w.id} value={w.id}>
                {w.emoji} {w.name} — {w.ownerName}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleFindByWa} className="flex items-end gap-2">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-sub mb-1.5">
              Atau Cari dengan Nomor WA Penjual
            </label>
            <input
              type="tel"
              value={waLookup}
              onChange={(e) => setWaLookup(e.target.value)}
              placeholder="Contoh: 081290001001"
              className="w-full px-3.5 py-2.5 rounded-xl surface-elevated text-sm font-mono text-main focus:outline-none focus:border-brand-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs"
          >
            Cari
          </button>
        </form>
      </div>

      {currentWarung && (
        <>
          {/* Incoming Pickup Orders for This Warung */}
          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-4 border-brand-500/30">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Inbox className="w-5 h-5 text-brand-600" />
                <div>
                  <h2 className="font-sans font-bold text-lg text-main">
                    Pesanan Warga (Ambil Sendiri)
                  </h2>
                  <p className="text-xs text-muted">
                    Pembeli akan jalan kaki mengambil & bayar langsung di warung (Rp 0 potongan).
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-brand-500/10 text-brand-700">
                {incomingOrders.length} aktif
              </span>
            </div>

            {incomingOrders.length === 0 ? (
              <div className="p-4 rounded-2xl surface-elevated text-xs text-muted text-center">
                Belum ada pesanan ambil sendiri yang menunggu untuk {currentWarung.name}. Coba buat
                pesanan dari halaman <strong>Jelajah</strong> untuk mengetes alur penjual!
              </div>
            ) : (
              <div className="space-y-3">
                {incomingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 rounded-2xl surface-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-brand-600 text-white">
                          {ord.code}
                        </span>
                        <strong className="text-sm text-main">{ord.buyerName}</strong>
                        <span className="text-xs text-muted">
                          · {ord.pickupEta} · {ord.paymentMethod}
                        </span>
                      </div>
                      <div className="text-xs text-sub">
                        {ord.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}
                      </div>
                      {ord.note && <div className="text-[11px] text-muted italic">"{ord.note}"</div>}
                      <div className="text-xs font-mono font-bold text-brand-700">
                        Total Bayar di Warung: {formatRupiah(ord.totalAmount)} ·{' '}
                        <span className="font-normal text-muted">{formatRelativeTime(ord.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      {ord.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyOrderId === ord.id}
                          onClick={() => handleOrderAction(ord, 'ready')}
                          className="px-4 py-2.5 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <ChefHat className="w-4 h-4" />
                          Tandai Siap Diambil
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyOrderId === ord.id}
                        onClick={() => handleOrderAction(ord, 'completed')}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Sudah Diambil & Dibayar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Giant 1-Tap Status Controls */}
          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-sans font-bold text-xl text-main">
                  {currentWarung.emoji} {currentWarung.name}
                </h2>
                <p className="text-xs text-muted">
                  Ketuk salah satu tombol besar di bawah untuk langsung memperbarui status di peta.
                </p>
              </div>
              {isSponsorshipActive(currentWarung) && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-500/10 text-accent-600 border border-accent-500/25 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  Sorotan Warga ({currentWarung.sponsorship?.sponsorName})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={savingStatus}
                onClick={() => handleStatusChange('open')}
                className={`py-5 px-4 rounded-2xl border-2 font-bold text-base transition-all flex flex-col items-center gap-1 ${
                  currentWarung.status === 'open'
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/20'
                    : 'surface-elevated text-sub hover:border-emerald-500/60'
                }`}
              >
                <span className="text-2xl">🟢</span>
                <span>BUKA SEKARANG</span>
                <span className="text-[11px] font-normal opacity-80">Warga bisa langsung datang</span>
              </button>

              <button
                type="button"
                disabled={savingStatus}
                onClick={() => handleStatusChange('low_stock')}
                className={`py-5 px-4 rounded-2xl border-2 font-bold text-base transition-all flex flex-col items-center gap-1 ${
                  currentWarung.status === 'low_stock'
                    ? 'bg-amber-500 border-amber-400 text-white shadow-md shadow-amber-500/20'
                    : 'surface-elevated text-sub hover:border-amber-500/60'
                }`}
              >
                <span className="text-2xl">🟡</span>
                <span>HAMPIR HABIS</span>
                <span className="text-[11px] font-normal opacity-80">Stok tinggal sedikit</span>
              </button>

              <button
                type="button"
                disabled={savingStatus}
                onClick={() => handleStatusChange('closed')}
                className={`py-5 px-4 rounded-2xl border-2 font-bold text-base transition-all flex flex-col items-center gap-1 ${
                  currentWarung.status === 'closed'
                    ? 'bg-slate-700 border-slate-600 text-white shadow-md'
                    : 'surface-elevated text-sub hover:border-slate-400'
                }`}
              >
                <span className="text-2xl">🔴</span>
                <span>TUTUP DULU</span>
                <span className="text-[11px] font-normal opacity-80">Istirahat / habis hari ini</span>
              </button>
            </div>
          </div>

          {/* Encouraging Positive Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="surface-card rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted mb-1">
                <Eye className="w-3.5 h-3.5 text-brand-600" />
                Dilihat Warga
              </div>
              <div className="font-mono font-bold text-2xl text-main">{currentWarung.stats.views}×</div>
            </div>
            <div className="surface-card rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted mb-1">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                Klik WA / Arah
              </div>
              <div className="font-mono font-bold text-2xl text-main">
                {currentWarung.stats.waClicks + currentWarung.stats.directionClicks}×
              </div>
            </div>
            <div className="surface-card rounded-2xl p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted mb-1">
                <Users className="w-3.5 h-3.5 text-sky-600" />
                Warga Mampir
              </div>
              <div className="font-mono font-bold text-2xl text-main">
                {currentWarung.stats.visitsCount}
              </div>
            </div>
            <div className="surface-card rounded-2xl p-4 border-emerald-500/25">
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 mb-1 font-semibold">
                <Navigation className="w-3.5 h-3.5" />
                Diterima Utuh (Rp 0 Fee)
              </div>
              <div className="font-mono font-bold text-xl sm:text-2xl text-emerald-700">
                {formatRupiah(currentWarung.stats.totalReceived)}
              </div>
            </div>
          </div>

          {/* Quick Menu & Availability Manager */}
          <form onSubmit={handleSaveMenus} className="surface-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-sans font-bold text-lg text-main">Kelola Menu & Stok Cepat</h3>
                <p className="text-xs text-muted">
                  Tandai menu yang sedang habis atau ubah harga kapan saja.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted">Jam Buka:</label>
                <input
                  type="text"
                  value={editHours}
                  onChange={(e) => setEditHours(e.target.value)}
                  className="w-36 px-3 py-1.5 rounded-xl surface-elevated text-xs font-mono text-main focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {editMenus.map((menu, idx) => (
                <div
                  key={menu.id}
                  className="p-3 rounded-2xl surface-elevated flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...editMenus];
                      next[idx] = { ...next[idx], available: !next[idx].available };
                      setEditMenus(next);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex-shrink-0 ${
                      menu.available
                        ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30'
                        : 'bg-red-500/15 text-red-600 border border-red-500/30'
                    }`}
                  >
                    {menu.available ? '✓ Ada' : '✕ Habis'}
                  </button>
                  <input
                    type="text"
                    value={menu.name}
                    onChange={(e) => {
                      const next = [...editMenus];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setEditMenus(next);
                    }}
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-xl surface-card text-sm text-main focus:outline-none focus:border-brand-500"
                  />
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={menu.price}
                    onChange={(e) => {
                      const next = [...editMenus];
                      next[idx] = { ...next[idx], price: Number(e.target.value) || 0 };
                      setEditMenus(next);
                    }}
                    className="w-28 px-3 py-2 rounded-xl surface-card text-sm font-mono text-main focus:outline-none focus:border-brand-500"
                  />
                  {editMenus.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEditMenus(editMenus.filter((_, i) => i !== idx))}
                      className="p-2 rounded-xl surface-card text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setEditMenus([
                    ...editMenus,
                    { id: `m-new-${Date.now()}`, name: '', price: 10000, available: true },
                  ])
                }
                className="px-4 py-2.5 rounded-xl surface-elevated text-xs font-bold text-brand-600 inline-flex items-center gap-1.5 hover:border-brand-500"
              >
                <Plus className="w-4 h-4" />
                Tambah Menu
              </button>

              <button
                type="submit"
                disabled={savingMenus}
                className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingMenus ? 'Menyimpan...' : 'Simpan Perubahan Menu'}
              </button>
            </div>
          </form>

          {/* Broadcast to Neighbors */}
          <div className="surface-card rounded-3xl p-5 sm:p-6 space-y-3">
            <h3 className="font-sans font-bold text-lg text-main">
              Kabari Tetangga lewat WhatsApp
            </h3>
            <p className="text-xs text-muted">
              Salin atau langsung kirim pengumuman buka warung hari ini ke grup RT atau pelanggan
              tetap.
            </p>
            <pre className="p-3.5 rounded-2xl surface-elevated text-xs text-sub whitespace-pre-wrap font-sans leading-relaxed">
              {broadcastText}
            </pre>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyBroadcast}
                className="px-4 py-2.5 rounded-xl surface-elevated text-main text-xs font-bold inline-flex items-center gap-1.5 hover:border-brand-500"
              >
                {copiedBroadcast ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedBroadcast ? 'Tersalin!' : 'Salin Pengumuman'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(broadcastText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Kirim ke Grup WA
              </a>
              <button
                type="button"
                onClick={handleDeleteCurrentWarung}
                className="ml-auto px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 border border-red-500/25 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                Hapus Warung Ini
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
