import {
  BarChart3,
  Compass,
  FileText,
  Monitor,
  Moon,
  QrCode,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
  UtensilsCrossed,
} from 'lucide-react';
import type { AppRoute } from '../types/jajanz';

interface HeaderProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  activeOrdersCount: number;
  mobilePreview: boolean;
  onToggleMobilePreview: () => void;
  onOpenMobileQr: () => void;
}

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: typeof Compass }> = [
  { id: 'explore', label: 'Jelajah', icon: Compass },
  { id: 'orders', label: 'Pesanan', icon: ShoppingBag },
  { id: 'register', label: 'Buka Lapak', icon: Store },
  { id: 'seller', label: 'Lapak Saya', icon: UtensilsCrossed },
  { id: 'impact', label: 'Dampak', icon: BarChart3 },
];

export function Header({
  route,
  onNavigate,
  theme,
  onToggleTheme,
  activeOrdersCount,
  mobilePreview,
  onToggleMobilePreview,
  onOpenMobileQr,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 backdrop-blur-md border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/90">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('explore')}
          className="flex items-center gap-2.5 text-left group"
        >
          <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center shadow-sm shadow-brand-600/25 group-hover:bg-brand-700 transition-colors overflow-hidden">
            <img src="/icon.svg" alt="Mampir" className="w-9 h-9" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-sans font-extrabold text-lg tracking-tight leading-none text-main">
                Mampir
              </span>
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-brand-500/10 text-brand-600 border border-brand-500/20">
                MVP
              </span>
            </div>
            <div className="text-[11px] text-muted hidden sm:block">
              Warung lokal · Rp 0 komisi & ongkir
            </div>
          </div>
        </button>

        {!mobilePreview && (
          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all ${
                    active
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                      : 'text-sub hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.id === 'orders' && activeOrdersCount > 0 && (
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full leading-none ${
                        active ? 'bg-white text-brand-700' : 'bg-accent-500 text-white'
                      }`}
                    >
                      {activeOrdersCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMobileQr}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-accent-500 hover:bg-accent-600 text-white shadow-sm transition-colors"
            title="Scan QR & Install Mampir di HP Anda"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Tes di HP</span>
          </button>

          <button
            type="button"
            onClick={onToggleMobilePreview}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              mobilePreview
                ? 'bg-brand-600 text-white border-brand-600'
                : 'surface-elevated text-sub hover:border-brand-500/50'
            }`}
            title="Uji tampilan seperti aplikasi HP di desktop"
          >
            {mobilePreview ? (
              <>
                <Monitor className="w-3.5 h-3.5" />
                <span>Mode Web</span>
              </>
            ) : (
              <>
                <Smartphone className="w-3.5 h-3.5 text-brand-600" />
                <span>Mode HP</span>
              </>
            )}
          </button>

          <a
            href="/manifesto.html"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium surface-elevated text-sub hover:border-brand-500/50 transition-colors"
            title="Baca Manifesto Mampir"
          >
            <FileText className="w-3.5 h-3.5 text-muted" />
            <span>Manifesto</span>
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-xl surface-elevated text-sub hover:border-brand-500/50 transition-colors"
            title={theme === 'light' ? 'Ganti ke Mode Gelap' : 'Ganti ke Mode Terang'}
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4 text-slate-600" />
            ) : (
              <Sun className="w-4 h-4 text-amber-400" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
