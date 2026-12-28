import { useState } from 'react';
import { ArrowRight, ExternalLink, RefreshCw, Sparkles, Store, Wallet } from 'lucide-react';
import type { ImpactSummary } from '../types/jajanz';
import { formatRelativeTime, formatRupiah } from '../lib/geo';

interface ImpactPageProps {
  impact: ImpactSummary | null;
  onRefresh: () => void;
}

export function ImpactPage({ impact, onRefresh }: ImpactPageProps) {
  const [dailyBuyers, setDailyBuyers] = useState(50);
  const [avgSpend, setAvgSpend] = useState(15000);

  const dailyDirect = dailyBuyers * avgSpend;
  const dailyMaterials = Math.round(dailyDirect * 0.6);
  const dailyMultiplier = Math.round(dailyDirect * 1.8);
  const monthlyMultiplier = dailyMultiplier * 30;
  const monthlyOngkirSaved = dailyBuyers * 15000 * 30;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 pb-28 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-brand-600 font-semibold">
            Ekonomi Sirkuler · Uang Berputar di Sekitar Kita
          </span>
          <h1 className="font-sans font-extrabold text-2xl sm:text-3xl text-main tracking-tight mt-0.5">
            Dampak Ekonomi Lokal
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="px-3.5 py-2 rounded-xl surface-elevated text-xs font-semibold text-sub hover:border-brand-500 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Segarkan
          </button>
          <a
            href="/manifesto.html"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            Baca Manifesto
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="surface-card rounded-2xl p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Komisi Platform
          </div>
          <div className="font-mono font-extrabold text-3xl text-brand-600 mt-2">
            {formatRupiah(impact?.totalCommission ?? 0)}
          </div>
          <div className="text-xs text-sub mt-1">Selamanya. Bukan promo sementara.</div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Uang Utuh ke Penjual
          </div>
          <div className="font-mono font-extrabold text-2xl sm:text-3xl text-emerald-600 mt-2">
            {formatRupiah(impact?.totalDirectToSellers ?? 0)}
          </div>
          <div className="text-xs text-sub mt-1">
            Dari {impact?.totalVisits ?? 0} kunjungan warga tercatat
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Perputaran Lokal (1,8×)
          </div>
          <div className="font-mono font-extrabold text-2xl sm:text-3xl text-accent-600 mt-2">
            {formatRupiah(impact?.totalLocalMultiplier ?? 0)}
          </div>
          <div className="text-xs text-sub mt-1">Berputar ke sembako & tetangga</div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Ongkir Dihemat Warga
          </div>
          <div className="font-mono font-extrabold text-2xl sm:text-3xl text-sky-600 mt-2">
            {formatRupiah(impact?.totalOngkirSaved ?? 0)}
          </div>
          <div className="text-xs text-sub mt-1">Dibanding delivery Rp 15rb/order</div>
        </div>
      </div>

      {/* Interactive Multiplier Simulator */}
      <div className="surface-card rounded-3xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-brand-600 font-semibold">
              Simulator Efek Multiplier Komunitas
            </span>
            <h2 className="font-sans font-extrabold text-xl sm:text-2xl text-main mt-0.5">
              Bagaimana Satu Transaksi Berputar di Kampung
            </h2>
          </div>
          <div className="text-xs font-mono text-muted">
            {impact?.activeWarungsCount ?? 0} dari {impact?.totalWarungsCount ?? 0} warung sedang
            buka
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 surface-elevated rounded-2xl p-4">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-sub font-semibold">Warga jajan langsung per hari</span>
              <strong className="font-mono text-brand-700">{dailyBuyers} warga/hari</strong>
            </div>
            <input
              type="range"
              min={10}
              max={300}
              step={10}
              value={dailyBuyers}
              onChange={(e) => setDailyBuyers(Number(e.target.value))}
              className="w-full accent-teal-600"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-sub font-semibold">Rata-rata belanja per kunjungan</span>
              <strong className="font-mono text-brand-700">{formatRupiah(avgSpend)}</strong>
            </div>
            <input
              type="range"
              min={5000}
              max={50000}
              step={2500}
              value={avgSpend}
              onChange={(e) => setAvgSpend(Number(e.target.value))}
              className="w-full accent-teal-600"
            />
          </div>
        </div>

        {/* 5-step flow */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center">
          <div className="p-4 rounded-2xl surface-elevated text-center">
            <div className="text-2xl mb-1">👜</div>
            <div className="font-mono text-[10px] text-muted">1. PEMBELI</div>
            <div className="font-mono font-bold text-lg text-emerald-600 mt-1">
              {formatRupiah(dailyDirect)}
            </div>
            <div className="text-[11px] text-sub">Belanja per hari</div>
          </div>

          <div className="p-4 rounded-2xl surface-elevated text-center">
            <div className="text-2xl mb-1">🍢</div>
            <div className="font-mono text-[10px] text-muted">2. MAMPIR</div>
            <div className="font-mono font-bold text-lg text-brand-600 mt-1">Rp 0</div>
            <div className="text-[11px] text-sub">Tidak ambil komisi</div>
          </div>

          <div className="p-4 rounded-2xl surface-elevated text-center">
            <div className="text-2xl mb-1">🍜</div>
            <div className="font-mono text-[10px] text-muted">3. WARUNG</div>
            <div className="font-mono font-bold text-lg text-accent-600 mt-1">
              {formatRupiah(dailyDirect)}
            </div>
            <div className="text-[11px] text-sub">Diterima 100% utuh</div>
          </div>

          <div className="p-4 rounded-2xl surface-elevated text-center">
            <div className="text-2xl mb-1">🥩</div>
            <div className="font-mono text-[10px] text-muted">4. BAHAN BAKU RT</div>
            <div className="font-mono font-bold text-lg text-sky-600 mt-1">
              {formatRupiah(dailyMaterials)}
            </div>
            <div className="text-[11px] text-sub">Beli dari tetangga</div>
          </div>

          <div className="p-4 rounded-2xl bg-brand-500/10 border border-brand-500/25 text-center">
            <div className="text-2xl mb-1">🏘️</div>
            <div className="font-mono text-[10px] text-brand-700 font-semibold">
              5. BEREDAR LOKAL
            </div>
            <div className="font-mono font-extrabold text-lg text-brand-700 mt-1">
              {formatRupiah(dailyMultiplier)}
            </div>
            <div className="text-[11px] text-sub">Efek multiplier 1,8×/hari</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2 text-main">
            <Wallet className="w-4 h-4 text-brand-600" />
            <span>
              Dalam 1 bulan, perputaran ekonomi di 1 RW saja mencapai{' '}
              <strong className="text-brand-700 font-mono">{formatRupiah(monthlyMultiplier)}</strong>
            </span>
          </div>
          <span className="text-emerald-700 font-mono font-semibold text-xs">
            + Warga hemat {formatRupiah(monthlyOngkirSaved)} ongkir/bulan
          </span>
        </div>
      </div>

      {/* Live Community Feed + 3-Class Bridge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 surface-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-sans font-bold text-lg text-main">Jejak Jajan Warga Terbaru</h2>
            <span className="font-mono text-[11px] text-emerald-600 font-semibold">● Live</span>
          </div>

          <div className="space-y-2.5">
            {(impact?.recentActivities || []).map((act) => (
              <div
                key={act.id}
                className="p-3.5 rounded-2xl surface-elevated flex items-start justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <span className="text-base mt-0.5">
                    {act.type === 'visit'
                      ? '🪙'
                      : act.type === 'hidden_gem'
                      ? '💎'
                      : act.type === 'sponsor'
                      ? '✨'
                      : act.type === 'new_warung'
                      ? '🏪'
                      : '🟢'}
                  </span>
                  <span className="text-sub leading-relaxed">{act.message}</span>
                </div>
                <span className="font-mono text-[10px] text-muted whitespace-nowrap">
                  {formatRelativeTime(act.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 surface-card rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="font-sans font-bold text-lg text-main">Tiga Kelas, Satu Jembatan</h2>
          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
              <div className="font-bold text-emerald-700 flex items-center gap-1.5">
                🌾 Pembeli Kelas Bawah
              </div>
              <p className="text-sub leading-relaxed">
                Hemat ongkir Rp 15.000/transaksi dengan jalan kaki 3 menit ke warung terdekat. Harga
                asli tanpa markup.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-accent-500/10 border border-accent-500/20 space-y-1">
              <div className="font-bold text-accent-600 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Pembeli Kelas Menengah
              </div>
              <p className="text-sub leading-relaxed">
                Jangkar transaksi harian & dapat secara sukarela menraktir{' '}
                <strong>Sorotan Warga</strong> untuk warung favorit.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20 space-y-1">
              <div className="font-bold text-sky-700 flex items-center gap-1.5">
                🏛️ Pembeli Kelas Atas
              </div>
              <p className="text-sub leading-relaxed">
                Menemukan keaslian rasa & menjadi kurator organik lewat fitur{' '}
                <strong>Hidden Gem</strong> (1 kunjungan = 10 pelanggan baru).
              </p>
            </div>

            <div className="pt-2 flex items-center justify-between text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-brand-600" />
                {impact?.totalHiddenGems ?? 0} Hidden Gem · {impact?.totalSponsored ?? 0} Sorotan
                Warga
              </span>
              <a
                href="/manifesto.html"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-600 hover:underline inline-flex items-center gap-1 font-semibold"
              >
                Manifesto <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
