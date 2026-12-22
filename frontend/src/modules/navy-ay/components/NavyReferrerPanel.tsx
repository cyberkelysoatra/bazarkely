/**
 * NAVY-CC-04: "Qui m'a invité ?". For 7 days after sign-up, an account without referrer
 * names the partner who invited it: scan of the partner's QR, or pasted link. The server
 * decides (navy_record_referral); a text that is not a partner link never reaches it.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, ScanLine, X } from 'lucide-react';
import { submitReferrer } from '../services/partnerService';
import { partnerIdFromLink } from '../utils/referralRules';
import { NavyQrScanner, partnerIdFromQr } from './parcel/ParcelUi';
import { btnAccent, btnPrimary, btnSecondary, inputCls, labelCls, NavyHelp, NavyNotice } from './ui/NavyUi';

const NOT_A_LINK = 'Ce n’est pas le lien d’un partenaire NAVY ay. Il commence par https://1sakely.org/navy/p/';
const NOT_A_QR = 'Ce QR n’est pas celui d’un partenaire NAVY ay.';
const REFUSED = 'Ce lien ne peut pas être utilisé (partenaire non validé, délai de 7 jours dépassé ou parrain déjà enregistré).';
const FAILED = 'Pas de réponse du serveur. Vérifiez votre réseau, puis réessayez.';

export default function NavyReferrerPanel({ userId, onClose }: { userId: string; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const [scanning, setScanning] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async (partnerId: string | null, invalid: string) => {
    if (busy) return;
    if (!partnerId) {
      setError(invalid);
      return;
    }
    setError(null);
    setBusy(true);
    const outcome = await submitReferrer(userId, partnerId);
    setBusy(false);
    if (outcome.kind === 'recorded') {
      setDone(outcome.name ? `Merci ! ${outcome.name} est enregistré comme votre parrain.` : 'Merci ! Votre parrain est enregistré.');
    } else {
      setError(outcome.kind === 'refused' ? REFUSED : FAILED);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(partnerIdFromLink(link), NOT_A_LINK);
  };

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
        aria-labelledby="navy-referrer-title"
        className="w-full max-w-sm max-h-[92vh] overflow-y-auto rounded-3xl bg-white text-navyay-charcoal shadow-2xl selection:bg-navyay-yellow selection:text-navyay-charcoal"
      >
        <div className="h-1.5 bg-navyay-yellow" aria-hidden="true" />
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="navy-referrer-title" className="text-lg font-bold">
              Qui m’a invité ?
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

          {done ? (
            <>
              <NavyNotice tone="ok">
                <span className="break-words">{done}</span>
              </NavyNotice>
              <button type="button" className={`${btnPrimary} w-full`} onClick={onClose}>
                Fermer
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`${btnAccent} w-full`}
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setScanning(true);
                }}
              >
                <ScanLine className="h-5 w-5" aria-hidden="true" />
                Scanner son QR
              </button>

              <form onSubmit={submit} noValidate className="space-y-3">
                <label className={labelCls}>
                  ou collez son lien
                  <input
                    type="text"
                    inputMode="url"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className={inputCls}
                    placeholder="https://1sakely.org/navy/p/…"
                    value={link}
                    aria-invalid={error ? true : undefined}
                    onChange={(e) => {
                      setLink(e.target.value);
                      setError(null);
                    }}
                  />
                </label>
                <button type="submit" className={`${btnSecondary} w-full`} disabled={busy || !link.trim()}>
                  {busy && <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                  {busy ? 'Enregistrement…' : 'Enregistrer mon parrain'}
                </button>
              </form>

              {error && (
                <NavyNotice tone="error">
                  <span className="break-words">{error}</span>
                </NavyNotice>
              )}

              <NavyHelp title="À quoi ça sert ?">
                <p>
                  Un épicier ou un chauffeur vous a fait connaître NAVY ay ? Indiquez-le ici : votre inscription sera
                  comptée pour lui.
                </p>
                <p>
                  Scannez le QR affiché chez lui, ou collez le lien qu’il vous a envoyé. C’est possible pendant les 7 jours
                  qui suivent votre inscription, une seule fois.
                </p>
              </NavyHelp>
            </>
          )}
        </div>
      </div>

      {scanning && (
        <NavyQrScanner
          title="Scanner le QR du partenaire"
          hint="Visez le QR NAVY ay de la personne qui vous a invité."
          fallback="Collez plutôt son lien."
          onClose={() => setScanning(false)}
          onResult={(text) => {
            setScanning(false);
            void send(partnerIdFromQr(text), NOT_A_QR);
          }}
        />
      )}
    </div>,
    document.body
  );
}
