import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crosshair,
  Link2,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import type { UserCoords, Warung, WarungCategory } from '../types/jajanz';
import { CATEGORIES, getCategoryMeta } from '../lib/categories';
import { createWarung } from '../lib/api';
import {
  buildRegisterViaWaLink,
  buildShareHiddenGemText,
  formatDistance,
  haversineMeters,
  parseGoogleMapsUrl,
  reverseGeocodeCoords,
} from '../lib/geo';
import { WarungMap } from '../components/WarungMap';

interface RegisterWarungPageProps {
  theme: 'dark' | 'light';
  userCoords: UserCoords;
  existingWarungs: Warung[];
  onRequestGps: () => void;
  onWarungCreated: (warung: Warung) => void;
  onGoExplore: () => void;
  onGoSeller: (warungId: string) => void;
  onToast: (message: string) => void;
}

const HOUR_PRESETS = [
  { label: 'Subuh (05:00–10:00)', value: '05:00–10:00' },
  { label: 'Siang (10:00–17:00)', value: '10:00–17:00' },
  { label: 'Malam (17:00–23:00)', value: '17:00–23:00' },
  { label: 'Seharian (07:00–21:00)', value: '07:00–21:00' },
];

export function RegisterWarungPage({
  theme,
  userCoords,
  existingWarungs,
  onRequestGps,
  onWarungCreated,
  onGoExplore,
  onGoSeller,
  onToast,
}: RegisterWarungPageProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [category, setCategory] = useState<WarungCategory>('sarapan');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  const [gmapsInput, setGmapsInput] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string | null>(null);
  const [landmark, setLandmark] = useState('');
  const [area, setArea] = useState(userCoords.label || 'Bogor Barat, Kota Bogor');
  const [coords, setCoords] = useState({ lat: userCoords.lat, lng: userCoords.lng });
  const [hasManualPin, setHasManualPin] = useState(false);
  const [openHours, setOpenHours] = useState('07:00–20:00');

  // Auto-sync pin to user's real live GPS unless user manually pinned/pasted Google Maps
  useEffect(() => {
    if (!hasManualPin && userCoords.isLiveGps) {
      setCoords({ lat: userCoords.lat, lng: userCoords.lng });
      if (userCoords.label) setArea(userCoords.label);
    }
  }, [userCoords.lat, userCoords.lng, userCoords.label, userCoords.isLiveGps, hasManualPin]);

  const nearestExisting = useMemo(() => {
    if (existingWarungs.length === 0) return null;
    let best: { warung: Warung; dist: number } | null = null;
    for (const w of existingWarungs) {
      const dist = haversineMeters(coords, { lat: w.lat, lng: w.lng });
      if (!best || dist < best.dist) best = { warung: w, dist };
    }
    return best;
  }, [existingWarungs, coords]);

  function handleApplyGoogleMapsLink() {
    const parsed = parseGoogleMapsUrl(gmapsInput);
    if (!parsed) {
      onToast('Link Google Maps belum terbaca. Pastikan menyalin URL lengkap dari Google Maps.');
      return;
    }
    setCoords({ lat: parsed.lat, lng: parsed.lng });
    setHasManualPin(true);
    setGoogleMapsUrl(gmapsInput.trim().startsWith('http') ? gmapsInput.trim() : null);
    if (parsed.placeName && !name.trim()) {
      setName(parsed.placeName);
    }
    reverseGeocodeCoords(parsed.lat, parsed.lng).then((geo) => {
      if (geo) setArea(geo.area);
    });
    onToast(
      `📍 Titik Google Maps ditemukan (${parsed.lat}, ${parsed.lng})${parsed.placeName ? ` · ${parsed.placeName}` : ''}!`
    );
  }
  const [paymentMethods, setPaymentMethods] = useState<string[]>(['Tunai', 'QRIS']);
  const [ownerStory, setOwnerStory] = useState('');

  const [menus, setMenus] = useState<Array<{ name: string; price: string }>>([
    { name: '', price: '' },
    { name: '', price: '' },
  ]);
  const [pin, setPin] = useState('1234');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdWarung, setCreatedWarung] = useState<Warung | null>(null);

  function togglePayment(method: string) {
    setPaymentMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.78));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleUseGps() {
    onRequestGps();
    if (!navigator.geolocation) {
      onToast('GPS tidak tersedia di browser ini. Klik langsung di peta.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });
        setHasManualPin(false);
        reverseGeocodeCoords(lat, lng).then((geo) => {
          if (geo) setArea(geo.area);
        });
        onToast('Pin lokasi warung dipasang tepat di posisi GPS HP Anda!');
      },
      () => onToast('Gagal mengambil GPS. Silakan klik langsung titik warung di peta.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function nextStep() {
    setError('');
    if (step === 1) {
      if (!name.trim() || !ownerName.trim() || !whatsapp.trim()) {
        setError('Mohon isi Nama Warung, Nama Penjual, dan Nomor WhatsApp aktif.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!landmark.trim()) {
        setError('Mohon isi Patokan Lokasi atau nama gang agar tetangga mudah menemukan.');
        return;
      }
      setStep(3);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const validMenus = menus
      .map((m) => ({ name: m.name.trim(), price: Number(m.price) || 0, available: true }))
      .filter((m) => m.name.length > 0 && m.price >= 500);

    if (validMenus.length === 0) {
      setError('Tambahkan minimal 1 menu andalan beserta harga asli (minimal Rp 500).');
      return;
    }

    setSubmitting(true);
    try {
      const catMeta = getCategoryMeta(category);
      const warung = await createWarung({
        name: name.trim(),
        ownerName: ownerName.trim(),
        ownerStory: ownerStory.trim(),
        whatsapp: whatsapp.trim(),
        category,
        emoji: catMeta.emoji,
        photoDataUrl,
        lat: coords.lat,
        lng: coords.lng,
        googleMapsUrl,
        landmark: landmark.trim(),
        area: area.trim() || 'Sekitar Anda',
        openHours: openHours.trim() || '07:00–17:00',
        paymentMethods: paymentMethods.length ? paymentMethods : ['Tunai'],
        pin: pin.trim() || '1234',
        menus: validMenus,
      });

      try {
        const stored = JSON.parse(localStorage.getItem('jajanz_my_warung_ids') || '[]');
        const nextIds = Array.isArray(stored)
          ? [warung.id, ...stored.filter((x) => x !== warung.id)]
          : [warung.id];
        localStorage.setItem('jajanz_my_warung_ids', JSON.stringify(nextIds));
      } catch {
        // ignore
      }

      setCreatedWarung(warung);
      onWarungCreated(warung);
      onToast(`🎉 ${warung.name} sudah LIVE di peta Mampir! Gratis selamanya.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftarkan warung.');
    } finally {
      setSubmitting(false);
    }
  }

  if (createdWarung) {
    const shareText = buildShareHiddenGemText(createdWarung, window.location.origin);
    return (
      <div className="max-w-xl mx-auto px-4 py-8 pb-28">
        <div className="surface-card rounded-3xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-20 h-20 rounded-3xl bg-brand-500/10 border border-brand-500/25 flex items-center justify-center text-4xl mx-auto">
            {createdWarung.emoji}
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            Warung Sudah Live di Peta!
          </div>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main">
            Selamat Datang di Mampir, {createdWarung.ownerName}!
          </h1>
          <p className="text-sm text-sub leading-relaxed">
            <strong>{createdWarung.name}</strong> kini sudah terlihat oleh warga sekitar di peta.
            Tidak ada potongan komisi, tidak ada rating publik — 100% uang belanja langsung ke
            tangan Anda.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onGoExplore}
              className="py-3.5 px-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm"
            >
              🗺️ Lihat di Peta Sekarang
            </button>
            <button
              type="button"
              onClick={() => onGoSeller(createdWarung.id)}
              className="py-3.5 px-4 rounded-2xl surface-elevated hover:border-brand-500 text-main font-bold text-sm"
            >
              🏪 Buka Panel Lapak Saya
            </button>
          </div>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            Bagikan Info Warung ke Grup WA Tetangga
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-28 space-y-5">
      <div className="space-y-1.5">
        <span className="font-mono text-xs uppercase tracking-wider text-brand-600 font-semibold">
          Onboarding 90 Detik · Gratis Selamanya
        </span>
        <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main tracking-tight">
          Buka Lapak Warungmu
        </h1>
        <p className="text-sm text-muted">
          Dirancang ramah untuk penjual micro usia 50+. Tidak perlu foto HD, tidak perlu akun
          rumit, Rp 0 komisi selamanya.
        </p>
      </div>

      {/* Alternative WA registration */}
      <div className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-emerald-500/25">
        <div className="text-xs sm:text-sm text-sub">
          <strong className="text-main block">Lebih nyaman mendaftar lewat chat?</strong>
          Cukup kirim nama warung & patokan gang lewat WhatsApp biasa.
        </div>
        <a
          href={buildRegisterViaWaLink()}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 flex-shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          Daftar via Chat WA
        </a>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { num: 1, title: '1. Kenalan' },
          { num: 2, title: '2. Lokasi & Jam' },
          { num: 3, title: '3. Menu Asli' },
        ].map((item) => (
          <div
            key={item.num}
            className={`px-3 py-2.5 rounded-xl text-center text-xs sm:text-sm font-bold border transition-colors ${
              step === item.num
                ? 'bg-brand-600 text-white border-brand-600'
                : step > item.num
                ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25'
                : 'surface-card text-muted'
            }`}
          >
            {item.title}
          </div>
        ))}
      </div>

      {/* Wizard Form */}
      <form onSubmit={handleSubmit} className="surface-card rounded-3xl p-5 sm:p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-main mb-1.5">
                Nama Warung / Gerobak *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Nasi Uduk Mak Ijah"
                className="w-full px-4 py-3.5 rounded-2xl surface-elevated text-base text-main focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-main mb-1.5">Nama Penjual *</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Contoh: Mak Ijah"
                  className="w-full px-4 py-3.5 rounded-2xl surface-elevated text-base text-main focus:outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-main mb-1.5">
                  Nomor WhatsApp Aktif *
                </label>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-4 py-3.5 rounded-2xl surface-elevated text-base font-mono text-main focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-main mb-2">Jualan Apa?</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      category === cat.id
                        ? 'bg-brand-500/10 border-brand-600 text-main'
                        : 'surface-elevated text-sub hover:border-brand-500/40'
                    }`}
                  >
                    <div className="text-2xl mb-1">{cat.emoji}</div>
                    <div className="text-xs font-bold">{cat.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-main mb-1">
                Foto Warung (Opsional — Tidak Wajib!)
              </label>
              <p className="text-xs text-muted mb-2">
                Tidak butuh foto HD. Boleh lewati saja dan pakai ikon makanan.
              </p>
              <div className="flex items-center gap-3">
                <label className="px-4 py-2.5 rounded-xl surface-elevated text-xs font-semibold text-sub hover:border-brand-500 cursor-pointer inline-flex items-center gap-2">
                  <Camera className="w-4 h-4 text-brand-600" />
                  Pilih Foto dari HP
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {photoDataUrl && (
                  <div className="flex items-center gap-2">
                    <img
                      src={photoDataUrl}
                      alt="Pratinjau"
                      className="w-12 h-12 rounded-xl object-cover border border-brand-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(null)}
                      className="text-xs text-red-500 underline"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {/* Optional Paste Google Maps Link */}
            <div className="p-3.5 rounded-2xl bg-brand-500/5 border border-brand-500/25 space-y-2">
              <label className="text-xs font-bold text-brand-700 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                Punya Link Google Maps Warung? Tempel di Sini (Opsional)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={gmapsInput}
                  onChange={(e) => setGmapsInput(e.target.value)}
                  placeholder="https://www.google.com/maps/place/..."
                  className="flex-1 px-3 py-2 rounded-xl surface-card text-xs text-main focus:outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  onClick={handleApplyGoogleMapsLink}
                  className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex-shrink-0"
                >
                  Ambil Titik
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-main mb-1.5">
                Patokan Gang / Lokasi Warung *
              </label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="Contoh: Depan Musholla Al-Ikhlas, Gang Mawar 3"
                className="w-full px-4 py-3.5 rounded-2xl surface-elevated text-base text-main focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-main mb-1.5">Area / Kelurahan</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Contoh: Tebet Timur"
                  className="w-full px-4 py-3.5 rounded-2xl surface-elevated text-sm text-main focus:outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-main mb-1.5">Jam Buka</label>
                <input
                  type="text"
                  value={openHours}
                  onChange={(e) => setOpenHours(e.target.value)}
                  placeholder="Contoh: 05:00–10:00"
                  className="w-full px-4 py-3.5 rounded-2xl surface-elevated text-sm font-mono text-main focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {HOUR_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setOpenHours(p.value)}
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    openHours === p.value
                      ? 'bg-brand-600 text-white border-brand-600 font-semibold'
                      : 'surface-elevated text-sub'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Map pin picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-bold text-main">
                  Titik Lokasi di Peta (Klik untuk Geser)
                </label>
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="px-3 py-1.5 rounded-xl surface-elevated text-xs font-semibold text-brand-600 inline-flex items-center gap-1 hover:border-brand-500"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Pakai GPS Saya
                </button>
              </div>
              <WarungMap
                center={coords}
                theme={theme}
                warungs={existingWarungs}
                pickerMode
                pickedCoords={coords}
                onPickLocation={(c) => {
                  setCoords(c);
                  setHasManualPin(true);
                }}
                className="h-60 w-full rounded-2xl"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted">
                <span>
                  Koordinat: {coords.lat}, {coords.lng}
                </span>
                {nearestExisting && (
                  <span className="text-brand-700 font-semibold">
                    📍 {formatDistance(nearestExisting.dist)} dari {nearestExisting.warung.name}
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-main mb-2">
                Cara Bayar Langsung yang Diterima
              </label>
              <div className="flex flex-wrap gap-2">
                {['Tunai', 'QRIS', 'Transfer'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => togglePayment(m)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
                      paymentMethods.includes(m)
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700'
                        : 'surface-elevated text-muted'
                    }`}
                  >
                    {paymentMethods.includes(m) ? '✓ ' : ''}
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-main mb-1.5">
                Cerita Singkat Warung (Opsional)
              </label>
              <textarea
                rows={2}
                value={ownerStory}
                onChange={(e) => setOwnerStory(e.target.value)}
                placeholder="Contoh: Sambal kacangnya resep turun-temurun, masak hangat setiap subuh."
                className="w-full px-4 py-3 rounded-2xl surface-elevated text-sm text-main focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-main">Menu Andalan & Harga Asli Warung</h2>
              <p className="text-xs text-muted">
                Masukkan harga asli tanpa perlu dinaikkan — Mampir tidak mengambil komisi sepeser
                pun.
              </p>
            </div>

            <div className="space-y-2.5">
              {menus.map((row, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => {
                      const next = [...menus];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setMenus(next);
                    }}
                    placeholder={`Menu ${idx + 1} (misal: Nasi Uduk Komplit)`}
                    className="flex-1 px-3.5 py-3 rounded-xl surface-elevated text-sm text-main focus:outline-none focus:border-brand-500"
                  />
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={row.price}
                    onChange={(e) => {
                      const next = [...menus];
                      next[idx] = { ...next[idx], price: e.target.value };
                      setMenus(next);
                    }}
                    placeholder="Harga (Rp)"
                    className="w-32 px-3 py-3 rounded-xl surface-elevated text-sm font-mono text-main focus:outline-none focus:border-brand-500"
                  />
                  {menus.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMenus(menus.filter((_, i) => i !== idx))}
                      className="p-2.5 rounded-xl surface-elevated text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMenus([...menus, { name: '', price: '' }])}
              className="px-4 py-2.5 rounded-xl surface-elevated text-xs font-bold text-brand-600 inline-flex items-center gap-1.5 hover:border-brand-500"
            >
              <Plus className="w-4 h-4" />
              Tambah Menu Lain
            </button>

            <div className="pt-2 border-t border-[var(--border-subtle)]">
              <label className="block text-xs font-semibold text-sub mb-1">
                PIN Sederhana 4 Digit (Opsional, default 1234 untuk kelola lapak)
              </label>
              <input
                type="text"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-40 px-3.5 py-2.5 rounded-xl surface-elevated text-sm font-mono text-main focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600">
            {error}
          </div>
        )}

        {/* Navigation buttons */}
        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="px-4 py-3 rounded-2xl surface-elevated text-sm font-bold text-sub inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={nextStep}
              className="px-6 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors"
            >
              Lanjut Langkah {step + 1}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 sm:flex-none px-6 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Menerbitkan...' : '🍢 Terbitkan Warung Sekarang (Gratis!)'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
