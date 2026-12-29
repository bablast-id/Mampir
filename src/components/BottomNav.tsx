import { BarChart3, Compass, ShoppingBag, Truck, UtensilsCrossed } from 'lucide-react';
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
  { id: 'fleet', label: 'Armada', icon: Truck },
  { id: 'seller', label: 'Lapak', icon: UtensilsCrossed },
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
        mobilePreview
          ? 'shrink-0 w-full'
          : 'lg:hidden fixed bottom-0 left-0 right-0 z-50'
      } bg-[var(--bg-card)] border-t border-[var(--border-subtle)] shadow-[0_-4px_18px_rgba(15,23,42,0.08)] px-2 pt-1.5 safe-bottom`}
    >
      <div className="grid grid-cols-5 gap-1 max-w-lg mx-auto">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all ${
                active
                  ? 'text-brand-600 bg-brand-500/12 font-bold'
                  : 'text-muted hover:text-sub'
              }`}
            >
              {active && (
                <span className="absolute top-0.5 w-6 h-0.5 rounded-full bg-brand-600" />
              )}
              <div className="relative mt-0.5">
                <Icon className="w-5 h-5" />
                {item.id === 'orders' && activeOrdersCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-accent-500 text-white text-[9px] font-mono font-bold flex items-center justify-center">
                    {activeOrdersCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
