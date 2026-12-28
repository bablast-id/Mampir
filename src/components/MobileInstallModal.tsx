import { useEffect, useState } from 'react';
import { Check, Copy, Download, Globe, RefreshCw, Smartphone, Wifi, X } from 'lucide-react';
import { fetchMobileInfo, type MobileInfo } from '../lib/api';
import type { BeforeInstallPromptEvent } from './InstallAppBanner';

interface MobileInstallModalProps {
  deferredPrompt: BeforeInstallPromptEvent | null;
  onClose: () => void;
  onInstalled: () => void;
  onToast: (message: string) => void;
}

export function MobileInstallModal({
  deferredPrompt,
  onClose,
  onInstalled,
  onToast,
}: MobileInstallModalProps) {
  const [info, setInfo] = useState<MobileInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'https' | 'lan'>('https');
  const [copied, setCopied] = useState(false);

  async function loadInfo() {
    setLoading(true);
    try {
      const data = await fetchMobileInfo();
      setInfo(data);
      setMode(data.tunnelUrl ? 'https' : 'lan');
    } catch {
      onToast('Gagal memuat info QR mobile.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeUrl = mode === 'https' && info?.tunnelUrl ? info.tunnelUrl : info?.lanUrl || '';
  const activeSvg = mode === 'https' && info?.tunnelQrSvg ? info.tunnelQrSvg : info?.lanQrSvg || '';

  async function handleCopy() {
    if (!activeUrl) return;
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      onToast('Link HP disalin! Bisa langsung dikirim ke WhatsApp Anda sendiri.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handleInstallHere() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      onInstalled();
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="surface-card rounded-3xl max-w-md w-full p-6 relative shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-xl surface-elevated text-muted hover:text-main"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/10 text-brand-700 text-xs font-semibold">
          <Smartphone className="w-3.5 h-3.5" />
          Tes Langsung di HP (Android & iPhone)
        </div>

        <div>
          <h3 className="font-sans font-extrabold text-xl text-main">Scan QR di Kamera HP Anda</h3>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            Buka lewat HP lalu tekan <strong>Install Aplikasi</strong> agar Mampir terpasang di
            layar utama HP seperti aplikasi native (tanpa Play Store).
          </p>
        </div>

        {/* Toggle HTTPS vs LAN */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl surface-elevated">
          <button
            type="button"
            onClick={() => setMode('https')}
            disabled={!info?.tunnelUrl}
            className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 ${
              mode === 'https' && info?.tunnelUrl
                ? 'bg-brand-600 text-white'
                : 'text-sub hover:text-main'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            HTTPS Publik
          </button>
          <button
            type="button"
            onClick={() => setMode('lan')}
            className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
              mode === 'lan' || !info?.tunnelUrl
                ? 'bg-brand-600 text-white'
                : 'text-sub hover:text-main'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            Wi-Fi Lokal
          </button>
        </div>

        {/* QR Code Box */}
        <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col items-center gap-3">
          {loading ? (
            <div className="h-[220px] flex items-center justify-center text-xs text-slate-500">
              Menyiapkan QR Code...
            </div>
          ) : (
            <div
              className="w-[220px] h-[220px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: activeSvg }}
            />
          )}

          <div className="w-full flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={activeUrl}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-mono border border-slate-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>
        </div>

        {!info?.tunnelUrl && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 leading-relaxed flex items-start justify-between gap-2">
            <span>
              Link HTTPS publik belum aktif. Jalankan <code>jalankan-di-hp.bat</code> atau{' '}
              <code>npm.cmd run mobile</code> untuk mengaktifkan HTTPS + GPS di HP.
            </span>
            <button
              type="button"
              onClick={loadInfo}
              className="p-1.5 rounded-lg bg-white/80 text-amber-800 hover:bg-white flex-shrink-0"
              title="Cek ulang tunnel"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstallHere}
            className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Install Aplikasi di Perangkat Ini
          </button>
        )}

        <div className="p-3.5 rounded-2xl surface-elevated text-xs text-sub space-y-1.5 leading-relaxed">
          <div className="font-bold text-main">Cara Pasang ke Layar Utama HP:</div>
          <div>
            • <strong>Android (Chrome):</strong> Scan QR → ketuk tombol{' '}
            <strong>"Install Aplikasi"</strong> di bagian atas (atau menu ⋮ → <em>Install app</em>).
          </div>
          <div>
            • <strong>iPhone (Safari):</strong> Scan QR → ketuk ikon <strong>Share (⬆️)</strong> →{' '}
            <em>Add to Home Screen</em>.
          </div>
        </div>
      </div>
    </div>
  );
}
