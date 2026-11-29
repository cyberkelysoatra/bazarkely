/**
 * /navy/releve/pointage (NAVY-CC-01): one key per bajaj (0, 1, 2 or 3 free seats out of 3).
 * - each key press is written on the phone at once (confirmation + 30 ms vibration), with
 *   the time and the last GPS fix (younger than 15 s, 50 m or better), otherwise the post's
 *   position marked approximate;
 * - "Annuler" for 8 seconds, and in the list of the last counts (cancelled = out of every
 *   total, never deleted);
 * - direction switch kept until changed; screen kept on (wakeLock) while shown;
 * - no text to type.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloudUpload, Square, SunMedium, Undo2 } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import useOnlineStatus from '../../../../hooks/useOnlineStatus';
import { endSession, openSession, tapCount, voidCount, useSurvey } from '../../services/surveyService';
import type { FreeSeats } from '../../types/survey';
import { distribution, freeLabel, freeLong, isValid, mgHm, mgTime, UNDO_MS } from '../../utils/surveyRules';
import { btnAccent, btnPrimary, NavyHelp, NavyPage } from '../ui/NavyUi';
import { FREE_STYLE, GpsChip, Seats } from './SurveyUi';
import { useSurveyGps, useWakeLock } from './useSurveyDevice';

export default function SurveyTapPage() {
  const userId = useAppStore((s) => s.user?.id) as string;
  const s = useSurvey();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const session = openSession(s);
  const post = session ? s.posts.find((p) => p.id === session.postId) ?? null : null;
  const { fixRef, gps } = useSurveyGps();
  const wake = useWakeLock();
  const [direction, setDirection] = useState<0 | 1>(0);
  const [toast, setToast] = useState<{ id: string; text: string } | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const toastTimer = useRef<number | null>(null);

  // The direction chosen is kept for the whole survey (and when coming back to this screen).
  const dirKey = session ? `navy_survey_dir_${session.id}` : null;
  useEffect(() => {
    if (!dirKey) return;
    try {
      setDirection(sessionStorage.getItem(dirKey) === '1' ? 1 : 0);
    } catch {
      /* private mode */
    }
  }, [dirKey]);
  const chooseDirection = (d: 0 | 1) => {
    setDirection(d);
    try {
      if (dirKey) sessionStorage.setItem(dirKey, String(d));
    } catch {
      /* private mode */
    }
  };

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.clearInterval(t);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  if (!session || !post) {
    return (
      <NavyPage>
        <p className="pt-4 text-sm text-navyay-charcoal/80">Aucun relevé en cours.</p>
        <Link to="/navy/releve/nouveau" className={`${btnAccent} w-full`}>
          Commencer un relevé
        </Link>
      </NavyPage>
    );
  }

  const mine = s.counts.filter((c) => c.sessionId === session.id);
  const valid = mine.filter(isValid);
  const dist = distribution(valid.map((c) => c.freeSeats));
  const last10 = valid.filter((c) => Date.parse(c.tappedAt) > now - 600000).length;
  const pending = mine.filter((c) => c.sync === 'pending').length;
  const recent = [...mine].sort((a, b) => Date.parse(b.tappedAt) - Date.parse(a.tappedAt)).slice(0, 5);
  const minutes = Math.max(0, Math.round((now - Date.parse(session.startedAt)) / 60000));
  const dirName = (d: 0 | 1) => (d === 0 ? session.dirA : session.dirB);

  const tap = (f: FreeSeats) => {
    const at = Date.now();
    setFlash(f);
    window.setTimeout(() => setFlash((x) => (x === f ? null : x)), 120);
    try {
      navigator.vibrate?.(30);
    } catch {
      /* no vibration */
    }
    void tapCount(userId, session, post, f, direction, fixRef.current, at).then((row) => {
      setToast({ id: row.id, text: `Pointé : ${freeLabel(f)}, ${mgTime(row.tappedAt)}${row.approx ? ' (position approximative)' : ''}` });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), UNDO_MS);
    });
  };

  const undo = (id: string) => {
    void voidCount(userId, id);
    if (toast?.id === id) setToast(null);
  };

  return (
    <NavyPage>
      <div className="flex items-start justify-between gap-2 pt-2">
        <div className="min-w-0">
          <p className="font-bold leading-tight truncate" data-testid="tap-post">{post.name}</p>
          <p className="text-xs text-navyay-charcoal/75">
            Depuis {mgHm(session.startedAt)} ({minutes} min)
            {wake && (
              <span className="ml-1.5 inline-flex items-center gap-0.5" data-testid="wake-on">
                <SunMedium className="w-3 h-3" aria-hidden="true" /> écran allumé
              </span>
            )}
          </p>
        </div>
        <GpsChip gps={gps} />
      </div>

      {(!isOnline || pending > 0) && (
        <p className="flex items-center gap-1.5 rounded-xl bg-navyay-yellow/20 px-3 py-1.5 text-xs font-semibold" role="status" data-testid="tap-pending">
          <CloudUpload className="w-4 h-4" aria-hidden="true" />
          {!isOnline ? 'Hors ligne : ' : ''}
          {pending} pointage{pending > 1 ? 's' : ''} gardé{pending > 1 ? 's' : ''} sur le téléphone
        </p>
      )}

      <div className="flex gap-1 rounded-2xl bg-navyay-charcoal/10 p-1" role="radiogroup" aria-label="Sens du bajaj">
        {([0, 1] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={direction === d}
            data-dir={d}
            onClick={() => chooseDirection(d)}
            className={`flex-1 min-h-[48px] rounded-xl px-2 text-sm font-semibold truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-yellow ${direction === d ? 'bg-navyay-charcoal text-white' : 'text-navyay-charcoal'}`}
          >
            {dirName(d)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5" data-testid="tap-grid">
        {([0, 1, 2, 3] as FreeSeats[]).map((f) => (
          <button
            key={f}
            type="button"
            data-tap={f}
            aria-label={`${freeLong(f)}, sens ${dirName(direction)}`}
            onClick={() => tap(f)}
            className={`flex min-h-[128px] flex-col items-center justify-center gap-0.5 rounded-[20px] font-extrabold shadow-sm transition-transform duration-75 select-none active:scale-95 motion-reduce:transition-none focus:outline-none focus-visible:ring-4 focus-visible:ring-navyay-charcoal ${flash === f ? 'scale-95' : ''}`}
            style={{ background: FREE_STYLE[f].bg, color: FREE_STYLE[f].fg, touchAction: 'manipulation' }}
          >
            <span className="text-[54px] leading-none tabular-nums">{f}</span>
            <span className="text-sm font-bold">{f === 0 ? 'plein' : f === 3 ? 'vide' : f === 1 ? 'libre' : 'libres'}</span>
            <Seats free={f} className="mt-1" />
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-navyay-charcoal/10 px-4 py-2.5" data-testid="tap-counter">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-bold tabular-nums" data-testid="tap-total">
            {valid.length} passage{valid.length > 1 ? 's' : ''}
          </span>
          <span className="text-xs text-navyay-charcoal/75">{last10} ces 10 dernières min</span>
        </div>
        <p className="text-xs text-navyay-charcoal/75 tabular-nums" data-testid="tap-dist">
          Pleins {dist[0]} | 1 libre {dist[1]} | 2 libres {dist[2]} | vides {dist[3]}
        </p>
      </div>

      {toast && (
        <div className="fixed left-3 right-3 bottom-24 z-50 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-navyay-charcoal px-4 py-3 text-sm text-white shadow-lg" role="status" data-testid="tap-toast">
          <span className="min-w-0">{toast.text}</span>
          <button type="button" onClick={() => undo(toast.id)} className="flex-shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-2 font-bold text-navyay-yellow focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-yellow" data-testid="toast-undo">
            <Undo2 className="w-4 h-4" aria-hidden="true" />
            Annuler
          </button>
        </div>
      )}

      {recent.length > 0 && (
        <section className="rounded-2xl bg-white border border-navyay-charcoal/10 px-3 py-1" aria-label="Derniers pointages">
          <ul className="divide-y divide-navyay-charcoal/10">
            {recent.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-1.5 text-sm" data-count={c.id}>
                <span className="tabular-nums w-[4.6rem] flex-shrink-0">{mgTime(c.tappedAt)}</span>
                <span className={`flex-1 min-w-0 truncate ${c.voidedAt ? 'line-through text-navyay-charcoal/60' : ''}`}>
                  {freeLabel(c.freeSeats)}, {dirName(c.direction)}
                  {c.approx ? ' (approx.)' : ''}
                  {c.sync === 'pending' ? ' (en attente)' : ''}
                </span>
                {c.voidedAt ? (
                  <span className="text-xs text-navyay-charcoal/75">annulé</span>
                ) : (
                  <button type="button" onClick={() => undo(c.id)} className="min-h-[40px] rounded-lg px-2 text-xs font-bold underline underline-offset-2" data-undo={c.id}>
                    Annuler
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <button
        type="button"
        className={`${btnPrimary} w-full`}
        data-testid="end-survey"
        onClick={async () => {
          await endSession(userId, session.id);
          navigate(`/navy/releve/fin/${session.id}`);
        }}
      >
        <Square className="w-4 h-4" aria-hidden="true" />
        Terminer le relevé
      </button>

      <NavyHelp title="Comment pointer">
        <p>Un bajaj = une touche, selon les places restées libres sur 3 : 0 = plein, 3 = vide. Un bajaj chargé se pointe selon les places réellement libres.</p>
        <p>Choisissez le sens du bajaj avec l’interrupteur au-dessus des touches : il reste choisi tant que vous ne le changez pas.</p>
        <p>Touche ratée : « Annuler » pendant 8 secondes, ou dans la liste des derniers pointages. Le pointage annulé sort des calculs.</p>
        <p>L’écran reste allumé pendant le pointage. Sans réseau, tout reste sur le téléphone et part seul au retour du réseau.</p>
      </NavyHelp>
    </NavyPage>
  );
}
