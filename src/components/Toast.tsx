import { CheckCircle2, X } from 'lucide-react';

interface ToastProps {
  message: string | null;
  onDismiss: () => void;
}

export function Toast({ message, onDismiss }: ToastProps) {
  if (!message) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-md w-[calc(100%-2rem)]">
      <div className="surface-card border-brand-500/50 shadow-xl rounded-2xl px-4 py-3 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-brand-600 flex-shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-main font-medium leading-snug flex-1">{message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="text-muted hover:text-main p-0.5 flex-shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
