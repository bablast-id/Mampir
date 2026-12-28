import { useMemo, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallAppBannerProps {
  deferredPrompt: BeforeInstallPromptEvent | null;
  onInstalled: () => void;
  onOpenQrModal: () => void;
}

export function InstallAppBanner({
  deferredPrompt,
  onInstalled,
  onOpenQrModal,
}: InstallAppBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const isStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
    );
  }, []);

  const isIos = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  }, []);

  const isMobileUa = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  }, []);

  if (isStandalone || dismissed) return null;
  if (!deferredPrompt && !isMobileUa) return null;

  async function handleNativeInstall() {
    if (!deferredPrompt) {
      if (isIos) {
        setShowIosGuide((v) => !v);
      } else {
        onOpenQrModal();
      }
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      onInstalled();
    }
  }

  return (
    <div className="bg-brand-600 text-white px-4 py-2.5">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <Smartphone className="w-4 h-4 flex-shrink-0" />
          <span>
            <strong>Pasang Aplikasi Mampir di HP</strong> — tampil penuh tanpa address bar browser.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNativeInstall}
            className="px-3 py-1.5 rounded-lg bg-white text-brand-700 font-bold text-xs inline-flex items-center gap-1.5 hover:bg-brand-50 transition-colors"
          >
            {isIos && !deferredPrompt ? (
              <>
                <Share className="w-3.5 h-3.5" />
                Cara Pasang di iPhone
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                Install Aplikasi
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 rounded-lg hover:bg-white/15"
            aria-label="Tutup banner install"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showIosGuide && (
        <div className="max-w-7xl mx-auto mt-2 p-3 rounded-xl bg-brand-700/80 text-xs leading-relaxed">
          <strong>Cara pasang di iPhone (Safari):</strong> 1) Ketuk ikon <strong>Share (⬆️)</strong>{' '}
          di bagian bawah Safari → 2) Pilih <strong>"Add to Home Screen / Tambah ke Layar Utama"</strong>{' '}
          → 3) Ketuk <strong>Add</strong>. Ikon Mampir langsung muncul di layar utama HP Anda!
        </div>
      )}
    </div>
  );
}
