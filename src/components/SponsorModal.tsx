import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { Warung } from '../types/jajanz';
import { sponsorWarung } from '../lib/api';
import { formatRupiah } from '../lib/geo';

interface SponsorModalProps {
  warung: Warung;
  onClose: () => void;
  onSuccess: (updated: Warung) => void;
}

const PACKAGES = [
  { days: 7, amount: 10000, label: '7 Hari · Rp 10.000' },
  { days: 14, amount: 18000, label: '14 Hari · Rp 18.000' },
  { days: 30, amount: 30000, label: '30 Hari · Rp 30.000' },
];

export function SponsorModal({ warung, onClose, onSuccess }: SponsorModalProps) {
  const [sponsorName, setSponsorName] = useState('');
  const [message, setMessage] = useState(`Semoga ${warung.name} makin ramai dikenal tetangga!`);
  const [selectedPkg, setSelectedPkg] = useState(PACKAGES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const updated = await sponsorWarung(warung.id, {
        sponsorName: sponsorName.trim() || 'Tetangga Baik',
        durationDays: selectedPkg.days,
        amount: selectedPkg.amount,
        message: message.trim(),
      });
      onSuccess(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengaktifkan Sorotan Warga.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-card rounded-2xl max-w-md w-full p-6 relative shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg surface-elevated text-muted hover:text-main"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-500/10 text-accent-600 text-xs font-semibold mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          Lapak Unggulan · Gratis untuk Penjual
        </div>

        <h3 className="font-sans font-bold text-xl text-main">
          Traktir Sorotan Warga untuk {warung.ownerName}
        </h3>
        <p className="text-xs text-muted mt-1.5 leading-relaxed">
          Di Mampir, penjual micro tidak pernah dipungut biaya iklan. Pembeli dapat secara sukarela
          menraktir badge <strong>Sorotan Warga</strong> agar warung favorit tampil di urutan
          teratas peta sekitar.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-sub mb-1.5">
              Pilih Durasi Sorotan (Simulasi MVP)
            </label>
            <div className="grid grid-cols-1 gap-2">
              {PACKAGES.map((pkg) => (
                <button
                  key={pkg.days}
                  type="button"
                  onClick={() => setSelectedPkg(pkg)}
                  className={`px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold border transition-all flex items-center justify-between ${
                    selectedPkg.days === pkg.days
                      ? 'bg-accent-500/10 border-accent-500 text-accent-600'
                      : 'surface-elevated text-sub hover:border-accent-500/40'
                  }`}
                >
                  <span>{pkg.label}</span>
                  <span className="font-mono text-xs">Gratis bagi penjual</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-sub mb-1">Nama Anda / Inisial</label>
            <input
              type="text"
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              placeholder="Contoh: Mas Rafi · Tebet"
              className="w-full px-3.5 py-2.5 rounded-xl surface-elevated text-main text-sm focus:outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-sub mb-1">
              Pesan Semangat untuk Penjual
            </label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl surface-elevated text-main text-sm focus:outline-none focus:border-brand-500"
            />
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-accent-500 hover:bg-accent-600 text-white font-bold text-sm transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Mengaktifkan...'
              : `Aktifkan Sorotan (${formatRupiah(selectedPkg.amount)} · Demo MVP)`}
          </button>
        </form>
      </div>
    </div>
  );
}
