import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Footprints,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import type { MenuItem, PickupOrder, UserCoords, Warung } from '../types/jajanz';
import {
  buildGoogleMapsWalkUrl,
  buildOrderWaLink,
  buildOrderWaMessage,
  buildPrivateFeedbackWaLink,
  formatDistance,
  formatRelativeTime,
  formatRupiah,
  formatWalkTime,
  isSponsorshipActive,
} from '../lib/geo';
import {
  addHiddenGemStory,
  createPickupOrder,
  logVisit,
  logWarungInteraction,
} from '../lib/api';
import { SponsorModal } from './SponsorModal';
import { ShareModal } from './ShareModal';

interface WarungDetailModalProps {
  warung: Warung;
  userCoords: UserCoords;
  distanceMeters: number;
  onClose: () => void;
  onWarungUpdated: (updated: Warung) => void;
  onOrderCreated: (order: PickupOrder) => void;
  onVisitLogged: (message: string) => void;
  onToast: (message: string) => void;
}

export function WarungDetailModal({
  warung,
  userCoords,
  distanceMeters,
  onClose,
  onWarungUpdated,
  onOrderCreated,
  onVisitLogged,
  onToast,
}: WarungDetailModalProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // In-app pickup reservation form
  const [orderBuyerName, setOrderBuyerName] = useState('');
  const [orderEta, setOrderEta] = useState(`Jalan kaki ±${Math.max(2, Math.round(distanceMeters / 78))} menit`);
  const [orderPayment, setOrderPayment] = useState(
    warung.paymentMethods[0] ? `${warung.paymentMethods[0]} di Warung` : 'Tunai di Warung'
  );
  const [orderNote, setOrderNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Manual visit logger
  const [showVisitForm, setShowVisitForm] = useState(false);
  const [visitAmount, setVisitAmount] = useState<string>('');
  const [buyerLabel, setBuyerLabel] = useState('');
  const [savingVisit, setSavingVisit] = useState(false);

  // Hidden Gem story form
  const [showGemForm, setShowGemForm] = useState(false);
  const [gemAuthor, setGemAuthor] = useState('');
  const [gemRole, setGemRole] = useState('Warga Sekitar');
  const [gemNote, setGemNote] = useState('');
  const [savingGem, setSavingGem] = useState(false);

  const [showSponsor, setShowSponsor] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const selectedItems = useMemo(() => {
    return warung.menus
      .filter((m) => (quantities[m.id] || 0) > 0)
      .map((item) => ({ item, qty: quantities[item.id] }));
  }, [warung.menus, quantities]);

  const estimatedTotal = useMemo(() => {
    return selectedItems.reduce((sum, x) => sum + x.item.price * x.qty, 0);
  }, [selectedItems]);

  const featured = isSponsorshipActive(warung);

  function adjustQty(menu: MenuItem, delta: number) {
    if (!menu.available) return;
    setQuantities((prev) => {
      const next = Math.max(0, (prev[menu.id] || 0) + delta);
      return { ...prev, [menu.id]: next };
    });
  }

  async function handleCopyWaMessage() {
    const msg = buildOrderWaMessage(warung, selectedItems);
    try {
      await navigator.clipboard.writeText(msg);
      logWarungInteraction(warung.id, 'wa');
      onToast('Pesan WhatsApp disalin! Tinggal tempel di chat penjual.');
    } catch {
      onToast('Gagal menyalin otomatis, silakan klik tombol Pesan via WhatsApp.');
    }
  }

  async function handleCreatePickupOrder(e: React.FormEvent) {
    e.preventDefault();
    if (selectedItems.length === 0) {
      onToast('Pilih minimal 1 menu di atas terlebih dahulu.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const order = await createPickupOrder({
        warungId: warung.id,
        buyerName: orderBuyerName.trim() || 'Warga Sekitar',
        pickupEta: orderEta,
        paymentMethod: orderPayment,
        note: orderNote.trim(),
        items: selectedItems.map((x) => ({ menuId: x.item.id, qty: x.qty })),
      });
      setQuantities({});
      onOrderCreated(order);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat tiket pesanan.');
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function handleConfirmVisit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(visitAmount) || estimatedTotal || 15000;
    if (numericAmount < 1000) {
      onToast('Nominal jajan minimal Rp 1.000.');
      return;
    }
    setSavingVisit(true);
    try {
      const itemsSummary =
        selectedItems.length > 0
          ? selectedItems.map((x) => `${x.item.name} ×${x.qty}`).join(', ')
          : `Jajan langsung di ${warung.name}`;

      const res = await logVisit({
        warungId: warung.id,
        amount: numericAmount,
        itemsSummary,
        buyerLabel: buyerLabel.trim() || 'Warga Sekitar',
      });
      onWarungUpdated(res.warung);
      setShowVisitForm(false);
      setQuantities({});
      onVisitLogged(
        `Terima kasih! ${formatRupiah(res.directAmount)} utuh ke ${warung.ownerName} → memutar ±${formatRupiah(res.multiplierAmount)} di ekonomi lokal (1,8×)!`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mencatat kunjungan.');
    } finally {
      setSavingVisit(false);
    }
  }

  async function handleAddGem(e: React.FormEvent) {
    e.preventDefault();
    if (gemNote.trim().length < 5) {
      onToast('Tulis cerita rasa / tips singkat minimal 5 karakter.');
      return;
    }
    setSavingGem(true);
    try {
      const updated = await addHiddenGemStory(warung.id, {
        authorName: gemAuthor.trim() || 'Warga Sekitar',
        authorRole: gemRole,
        note: gemNote.trim(),
      });
      onWarungUpdated(updated);
      setShowGemForm(false);
      setGemNote('');
      onToast(`💎 ${warung.name} ditandai sebagai Hidden Gem!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan rekomendasi.');
    } finally {
      setSavingGem(false);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        onClick={onClose}
      >
        <div
          className="surface-card w-full sm:max-w-2xl max-h-[88vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3 bg-[var(--bg-elevated)]/50">
            <div className="flex items-start gap-3.5 min-w-0">
              {warung.photoDataUrl ? (
                <img
                  src={warung.photoDataUrl}
                  alt={warung.name}
                  className="w-16 h-16 rounded-2xl object-cover border border-[var(--border-subtle)] flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl surface-card flex items-center justify-center text-3xl flex-shrink-0">
                  {warung.emoji || '🍢'}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      warung.status === 'open'
                        ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20'
                        : warung.status === 'low_stock'
                        ? 'bg-amber-500/10 text-amber-700 border-amber-500/25'
                        : 'bg-slate-500/10 text-slate-500 border-slate-500/20'
                    }`}
                  >
                    {warung.status === 'open'
                      ? '🟢 Buka Sekarang'
                      : warung.status === 'low_stock'
                      ? '🟡 Hampir Habis'
                      : '🔴 Tutup'}
                  </span>
                  {featured && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-accent-500/10 text-accent-600 border border-accent-500/25">
                      ✨ Sorotan Warga · {warung.sponsorship?.sponsorName}
                    </span>
                  )}
                </div>
                <h2 className="font-sans font-extrabold text-lg sm:text-xl text-main leading-snug">
                  {warung.name}
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Penjual: <strong className="text-sub">{warung.ownerName}</strong> · Jam {warung.openHours}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl surface-card text-muted hover:text-main flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5 flex-1">
            {/* Story & Location */}
            <div className="space-y-3">
              <p className="text-sm text-sub leading-relaxed border-l-2 border-brand-500 pl-3.5">
                "{warung.ownerStory}"
              </p>

              <div className="surface-elevated rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-main flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-brand-600 flex-shrink-0" />
                    <span>{warung.landmark}</span>
                  </div>
                  <div className="text-xs text-muted flex flex-wrap items-center gap-3 pl-5">
                    <span className="inline-flex items-center gap-1 text-brand-600 font-mono font-medium">
                      <Footprints className="w-3.5 h-3.5" />
                      {formatWalkTime(distanceMeters)} ({formatDistance(distanceMeters)})
                    </span>
                    <span>Bayar di warung: {warung.paymentMethods.join(' / ')}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <a
                    href={buildGoogleMapsWalkUrl(warung.lat, warung.lng, userCoords)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => logWarungInteraction(warung.id, 'direction')}
                    className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Arah Jalan Kaki
                  </a>
                  {warung.googleMapsUrl && (
                    <a
                      href={warung.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl surface-card hover:border-brand-500 text-sub text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
                    >
                      📍 Google Maps
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Menu List */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="font-sans font-bold text-sm uppercase tracking-wide text-main">
                  Daftar Menu (Harga Asli Warung)
                </h3>
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700">
                  Rp 0 Markup
                </span>
              </div>

              <div className="space-y-2">
                {warung.menus.map((menu) => {
                  const qty = quantities[menu.id] || 0;
                  return (
                    <div
                      key={menu.id}
                      className={`p-3 rounded-xl surface-elevated flex items-center justify-between gap-3 ${
                        !menu.available ? 'opacity-50' : ''
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-main flex items-center gap-2">
                          <span>{menu.name}</span>
                          {!menu.available && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-red-500/10 text-red-600">
                              Habis
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono font-semibold text-brand-600 mt-0.5">
                          {formatRupiah(menu.price)}
                        </div>
                      </div>

                      {menu.available && (
                        <div className="flex items-center gap-2">
                          {qty > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => adjustQty(menu, -1)}
                                className="w-8 h-8 rounded-lg surface-card flex items-center justify-center text-sub hover:border-brand-500"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-5 text-center font-mono text-sm font-bold text-main">
                                {qty}
                              </span>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => adjustQty(menu, 1)}
                            className="w-8 h-8 rounded-lg bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Zero-Commission Transparency Box */}
              <div className="mt-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1 text-xs">
                <div className="flex justify-between text-sub">
                  <span>Estimasi belanja (bayar langsung di warung)</span>
                  <strong className="font-mono text-main">
                    {estimatedTotal > 0 ? formatRupiah(estimatedTotal) : 'Pilih menu di atas (+)'}
                  </strong>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Komisi platform Mampir</span>
                  <strong className="font-mono">Rp 0 (100% utuh ke {warung.ownerName})</strong>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Ongkos kirim (ambil jalan kaki)</span>
                  <strong className="font-mono">Rp 0 (Hemat ±Rp 15.000)</strong>
                </div>
              </div>

              {/* In-App Pickup Order Panel when >= 1 menu selected */}
              {selectedItems.length > 0 && (
                <form
                  onSubmit={handleCreatePickupOrder}
                  className="mt-3 p-4 rounded-2xl border-2 border-brand-500/40 bg-brand-500/5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-brand-700 flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4" />
                      Titip Siapkan & Ambil Sendiri (Langsung di Aplikasi)
                    </div>
                    <span className="text-[11px] font-mono font-bold text-main">
                      {formatRupiah(estimatedTotal)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={orderBuyerName}
                      onChange={(e) => setOrderBuyerName(e.target.value)}
                      placeholder="Nama Anda (mis: Nanda)"
                      className="px-3 py-2 rounded-xl surface-card text-xs text-main focus:outline-none focus:border-brand-500"
                    />
                    <select
                      value={orderEta}
                      onChange={(e) => setOrderEta(e.target.value)}
                      className="px-3 py-2 rounded-xl surface-card text-xs text-main focus:outline-none focus:border-brand-500"
                    >
                      <option value="Jalan kaki ±5 menit">Sampai ±5 menit</option>
                      <option value="10 menit lagi">Sampai 10 menit lagi</option>
                      <option value="15–20 menit lagi">Sampai 15–20 menit</option>
                    </select>
                    <select
                      value={orderPayment}
                      onChange={(e) => setOrderPayment(e.target.value)}
                      className="px-3 py-2 rounded-xl surface-card text-xs text-main focus:outline-none focus:border-brand-500"
                    >
                      {warung.paymentMethods.map((pm) => (
                        <option key={pm} value={`${pm} di Warung`}>
                          {pm} di Warung
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    placeholder="Catatan opsional (mis: sambal dipisah, tidak pakai seledri)"
                    className="w-full px-3 py-2 rounded-xl surface-card text-xs text-main focus:outline-none focus:border-brand-500"
                  />

                  <button
                    type="submit"
                    disabled={submittingOrder}
                    className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    {submittingOrder
                      ? 'Mengirim ke Warung...'
                      : `Buat Tiket Ambil Sendiri (${formatRupiah(estimatedTotal)})`}
                  </button>
                </form>
              )}

              {/* Direct WA & Quick Visit Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
                <div className="flex gap-1.5">
                  <a
                    href={buildOrderWaLink(warung, selectedItems)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => logWarungInteraction(warung.id, 'wa')}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Pesan / Tanya via WA
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyWaMessage}
                    title="Salin teks pesan WA"
                    className="px-3 rounded-xl surface-elevated text-sub hover:border-brand-500"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setVisitAmount(String(estimatedTotal || 15000));
                    setShowVisitForm((v) => !v);
                  }}
                  className="py-2.5 px-4 rounded-xl surface-elevated hover:border-brand-500 text-main font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand-600" />
                  Catat Sudah Jajan
                </button>
              </div>

              {/* Manual Visit Logger */}
              {showVisitForm && (
                <form
                  onSubmit={handleConfirmVisit}
                  className="mt-3 p-4 rounded-2xl surface-elevated space-y-3"
                >
                  <div className="text-xs font-bold text-brand-700">
                    Catat Belanjaanmu — Hitung Perputaran Uang Kampung (1,8×)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-muted mb-1">Total Belanja (Rp)</label>
                      <input
                        type="number"
                        min={1000}
                        step={500}
                        required
                        value={visitAmount}
                        onChange={(e) => setVisitAmount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl surface-card text-main text-sm font-mono focus:outline-none focus:border-brand-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-muted mb-1">Nama / Sapaan</label>
                      <input
                        type="text"
                        value={buyerLabel}
                        onChange={(e) => setBuyerLabel(e.target.value)}
                        placeholder="Misal: Warga Gang Mawar"
                        className="w-full px-3 py-2 rounded-xl surface-card text-main text-sm focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[10000, 15000, 20000, 30000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setVisitAmount(String(preset))}
                        className="px-2.5 py-1 rounded-lg surface-card text-xs font-mono text-sub hover:border-brand-500"
                      >
                        {formatRupiah(preset)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={savingVisit}
                    className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs transition-colors disabled:opacity-50"
                  >
                    {savingVisit ? 'Mencatat...' : 'Simpan Catatan Jajan'}
                  </button>
                </form>
              )}
            </div>

            {/* Community Curation (Hidden Gem — NO STAR RATINGS) */}
            <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-sans font-bold text-sm uppercase tracking-wide text-main">
                    💎 Cerita Warga & Hidden Gem
                  </h3>
                  <p className="text-[11px] text-muted">
                    Tanpa rating bintang. Hanya rekomendasi tulus & tips jam datang dari warga.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGemForm((v) => !v)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/10 text-sky-600 border border-sky-500/25 hover:bg-sky-500/20"
                  >
                    + Tulis Cerita
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowShare(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold surface-elevated text-sub hover:border-brand-500 inline-flex items-center gap-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Bagikan
                  </button>
                </div>
              </div>

              {showGemForm && (
                <form onSubmit={handleAddGem} className="p-3.5 rounded-2xl surface-elevated space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={gemAuthor}
                      onChange={(e) => setGemAuthor(e.target.value)}
                      placeholder="Nama Anda (misal: Mbak Sari)"
                      className="px-3 py-2 rounded-xl surface-card text-main text-xs focus:outline-none focus:border-brand-500"
                    />
                    <select
                      value={gemRole}
                      onChange={(e) => setGemRole(e.target.value)}
                      className="px-3 py-2 rounded-xl surface-card text-main text-xs focus:outline-none focus:border-brand-500"
                    >
                      <option value="Warga Sekitar">Warga Sekitar</option>
                      <option value="Karyawan / Anak Kos">Karyawan / Anak Kos</option>
                      <option value="Pecinta Kuliner Lokal">Pecinta Kuliner Lokal</option>
                      <option value="Pelajar / Mahasiswa">Pelajar / Mahasiswa</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={gemNote}
                    onChange={(e) => setGemNote(e.target.value)}
                    placeholder="Contoh: Datang sebelum jam 8 pagi, sambal kacangnya juara dan porsinya pas!"
                    className="w-full px-3 py-2 rounded-xl surface-card text-main text-xs focus:outline-none focus:border-brand-500"
                  />
                  <button
                    type="submit"
                    disabled={savingGem}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {savingGem ? 'Menyimpan...' : 'Simpan Rekomendasi Hidden Gem'}
                  </button>
                </form>
              )}

              {warung.hiddenGemStories.length === 0 ? (
                <p className="text-xs text-muted italic">
                  Belum ada cerita warga. Jadilah yang pertama menandai warung ini sebagai Hidden Gem!
                </p>
              ) : (
                <div className="space-y-2">
                  {warung.hiddenGemStories.map((story) => (
                    <div key={story.id} className="p-3 rounded-xl surface-elevated text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-main">
                          {story.authorName}{' '}
                          <span className="text-muted font-normal">· {story.authorRole}</span>
                        </span>
                        <span className="text-[10px] font-mono text-muted">
                          {formatRelativeTime(story.createdAt)}
                        </span>
                      </div>
                      <p className="text-sub leading-relaxed">"{story.note}"</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Community Patronage + Private Direct Feedback */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[var(--border-subtle)]">
              <div className="p-3.5 rounded-2xl bg-accent-500/10 border border-accent-500/20 space-y-2">
                <div className="text-xs font-bold text-accent-600 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Dukung Warung Favoritmu
                </div>
                <p className="text-[11px] text-sub leading-relaxed">
                  Traktir <strong>Sorotan Warga</strong> agar {warung.name} tampil teratas di peta —
                  100% gratis untuk penjual.
                </p>
                <button
                  type="button"
                  onClick={() => setShowSponsor(true)}
                  className="w-full py-2 rounded-xl bg-accent-500 hover:bg-accent-600 text-white font-bold text-xs transition-colors"
                >
                  Traktir Sorotan Warga
                </button>
              </div>

              <div className="p-3.5 rounded-2xl surface-elevated space-y-2">
                <div className="text-xs font-bold text-main flex items-center gap-1.5">
                  <HeartHandshake className="w-4 h-4 text-brand-600" />
                  Punya Saran untuk {warung.ownerName}?
                </div>
                <p className="text-[11px] text-muted leading-relaxed">
                  Mampir tidak memakai rating publik. Sampaikan masukan langsung secara sopan dan
                  pribadi lewat WA.
                </p>
                <a
                  href={buildPrivateFeedbackWaLink(warung)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 rounded-xl surface-card text-sub hover:border-brand-500 font-semibold text-xs flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  Kirim Saran Privat (WA)
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showSponsor && (
        <SponsorModal
          warung={warung}
          onClose={() => setShowSponsor(false)}
          onSuccess={(updated) => {
            onWarungUpdated(updated);
            setShowSponsor(false);
            onToast(`✨ Sorotan Warga aktif untuk ${updated.name}!`);
          }}
        />
      )}

      {showShare && (
        <ShareModal
          warung={warung}
          onClose={() => setShowShare(false)}
          onCopied={() => onToast('Teks Hidden Gem disalin! Siap disebar ke grup tetangga.')}
        />
      )}
    </>
  );
}
