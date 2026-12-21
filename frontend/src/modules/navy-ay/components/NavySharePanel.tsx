/**
 * NAVY-CC-02: sharing panel used when the phone's share sheet is not available (Android
 * app, computer). Everything is computed on the device, so it also works offline.
 *
 * WhatsApp and SMS go through window.location.href (never window.open): in the Android
 * app Capacitor hands an address outside allowNavigation to the phone.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, MessageCircle, MessageSquare, X } from 'lucide-react';
import { shareText, smsUrl, whatsappUrl } from '../utils/shareRules';
import { NavyHelp, btnAccent, btnSecondary } from './ui/NavyUi';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch {
      done = false;
    }
    area.remove();
    return done;
  }
}

export default function NavySharePanel({ url, onClose }: { url: string; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');
  const [qrFailed, setQrFailed] = useState(false);
  const text = shareText(url);

  useEffect(() => {
    let cancelled = false;
    import('qrcode')
      .then(async ({ default: QRCode }) => {
        if (cancelled || !canvas.current) return;
        await QRCode.toCanvas(canvas.current, url, {
          width: 180,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#2E2E2E', light: '#FFFFFF' },
        });
      })
      .catch(() => {
        if (!cancelled) setQrFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (copy !== 'done') return;
    const timer = window.setTimeout(() => setCopy('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copy]);

  // "dropdown-menu" keeps the header's outside-click handler from closing the menu (and
  // this panel with it) while the panel is being used.
  return createPortal(
    <div
      className="dropdown-menu fixed inset-0 z-[70] flex items-end justify-center bg-navyay-charcoal/60 p-3 sm:items-center"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="navy-share-title"
        className="w-full max-w-sm max-h-[92vh] overflow-y-auto rounded-3xl bg-white text-navyay-charcoal shadow-2xl selection:bg-navyay-yellow selection:text-navyay-charcoal"
      >
        <div className="h-1.5 bg-navyay-yellow" aria-hidden="true" />
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="navy-share-title" className="text-lg font-bold">
              Partager NAVY ay
            </h2>
            <button
              ref={closeButton}
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl hover:bg-navyay-yellow/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-yellow"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <button type="button" className={`${btnAccent} w-full`} onClick={() => (window.location.href = whatsappUrl(text))}>
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            WhatsApp
          </button>
          <button type="button" className={`${btnSecondary} w-full`} onClick={() => (window.location.href = smsUrl(text))}>
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
            SMS
          </button>
          <button type="button" className={`${btnSecondary} w-full`} onClick={() => void copyText(url).then((ok) => setCopy(ok ? 'done' : 'failed'))}>
            <Copy className="h-5 w-5" aria-hidden="true" />
            <span aria-live="polite">{copy === 'done' ? 'Lien copié' : 'Copier le lien'}</span>
          </button>
          {copy === 'failed' && (
            <p role="alert" className="text-sm font-medium">
              Copie impossible : sélectionnez le lien ci-dessous.
            </p>
          )}

          {!qrFailed && (
            <div className="flex flex-col items-center pt-1">
              <canvas ref={canvas} width={180} height={180} role="img" aria-label="QR code du lien NAVY ay" />
              <p className="mt-1 text-center text-sm text-navyay-charcoal/75">Ou faites scanner ce code sur votre écran</p>
            </div>
          )}
          <p className="select-all break-all rounded-xl bg-navyay-yellow/15 px-3 py-2 text-center text-sm font-medium">{url}</p>

          <NavyHelp title="À quoi sert ce lien ?">
            <p>
              Envoyez ce lien à quelqu’un : il pourra s’inscrire et envoyer ses colis. Si vous êtes épicier ou chauffeur,
              l’inscription est comptée comme votre parrainage.
            </p>
          </NavyHelp>
        </div>
      </div>
    </div>,
    document.body
  );
}
