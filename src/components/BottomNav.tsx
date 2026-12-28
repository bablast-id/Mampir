import { BarChart3, Compass, ShoppingBag, Store, UtensilsCrossed } from 'lucide-react';
import type { AppRoute } from '../types/jajanz';

interface BottomNavProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  activeOrdersCount: number;
  mobilePreview?: boolean;
}

const ITEMS: Array<{ id: AppRoute; label: string; icon: typeof Compass }> = [
  { id: 'explore', label: 'Jelajah', icon: Compass },
  { id: 'orders', label: 'Pesanan', icon: ShoppingBag },
  { id: 'register', label: 'Buka Lapak', icon: Store },
  { id: 'seller', label: 'Lapak Saya', icon: UtensilsCrossed },
  { id: 'impact', label: 'Dampak', icon: BarChart3 },
];

export function BottomNav({
  route,
  onNavigate,
  activeOrdersCount,
  mobilePreview = false,
}: BottomNavProps) {
  return (
    <nav
      className={`${
        mobilePreview ? 'sticky bottom-0' : 'md:hidden fixed bottom-0 left-0 right-0'
      } z-40 bg-[var(--bg-card)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] px-1.5 pt-1.5 safe-bottom`}
    >
      <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors ${
                active ? 'text-brand-600 bg-brand-500/10 font-bold' : 'text-muted hover:text-sub'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5 mb-0.5" />
                {item.id === 'orders' && activeOrdersCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-accent-500 text-white text-[9px] font-mono font-bold flex items-center justify-center">
                    {activeOrdersCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
