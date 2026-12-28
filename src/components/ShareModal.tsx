import { useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import type { Warung } from '../types/jajanz';
import { buildShareHiddenGemText } from '../lib/geo';
import { logWarungInteraction } from '../lib/api';

interface ShareModalProps {
  warung: Warung;
  onClose: () => void;
  onCopied: () => void;
}

export function ShareModal({ warung, onClose, onCopied }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const shareText = buildShareHiddenGemText(warung, window.location.origin);
  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      logWarungInteraction(warung.id, 'share');
      onCopied();
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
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

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 text-sky-600 text-xs font-semibold mb-3">
          <Share2 className="w-3.5 h-3.5" />
          Kurasi Komunitas · 10× Dampak Organik
        </div>

        <h3 className="font-sans font-bold text-xl text-main">Bagikan Hidden Gem Ini</h3>
        <p className="text-xs text-muted mt-1">
          Satu rekomendasi tulus dari Anda membantu tetangga menemukan warung asli — tanpa biaya
          iklan.
        </p>

        <pre className="mt-4 p-3.5 rounded-xl surface-elevated text-xs text-sub whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto">
          {shareText}
        </pre>

        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <button
            type="button"
            onClick={handleCopy}
            className="py-2.5 px-3 rounded-xl surface-elevated text-main text-sm font-semibold flex items-center justify-center gap-1.5 hover:border-brand-500"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Tersalin!' : 'Salin Teks'}
          </button>
          <a
            href={waShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => logWarungInteraction(warung.id, 'share')}
            className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            Bagikan ke WA
          </a>
        </div>
      </div>
    </div>
  );
}
