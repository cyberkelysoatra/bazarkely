/**
 * /navy/releve/nouveau (NAVY-CC-01): choose the post (known posts by distance, or a new
 * post here: GPS position, otherwise a pin placed on the NAVY map) and name the two
 * directions. The survey starts even without GPS (counts then approximate).
 */
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { MapPin, Play, Plus } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import NavyMap from '../map/NavyMap';
import { createPost, openSession, startSession, useSurvey } from '../../services/surveyService';
import { distanceM, FIX_MAX_ACCURACY_M, formatDistance, inNosyBe } from '../../utils/surveyRules';
import { btnAccent, btnSecondary, inputCls, labelCls, NavyCard, NavyNotice, NavyPage, NavyPageTitle } from '../ui/NavyUi';
import { BackLink, GpsChip } from './SurveyUi';
import { useSurveyGps } from './useSurveyDevice';

export default function SurveyNewPage() {
  const userId = useAppStore((s) => s.user?.id) as string;
  const s = useSurvey();
  const navigate = useNavigate();
  const { fix, gps } = useSurveyGps();
  const [choice, setChoice] = useState<string | 'new' | null>(null);
  const [newName, setNewName] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [dirA, setDirA] = useState('');
  const [dirB, setDirB] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const posts = useMemo(() => {
    const list = s.posts.map((p) => ({ p, d: fix ? distanceM(fix.lat, fix.lng, p.lat, p.lng) : null }));
    return list.sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity) || a.p.name.localeCompare(b.p.name, 'fr'));
  }, [s.posts, fix]);

  // Default choice: the nearest post within 150 m, else nothing (or "new" when no post exists).
  useEffect(() => {
    if (choice !== null) return;
    const near = posts[0];
    if (!s.posts.length) setChoice('new');
    else if (near && near.d !== null && near.d < 150) setChoice(near.p.id);
  }, [posts, s.posts.length, choice]);

  // Directions: those of the last survey at the chosen post.
  useEffect(() => {
    if (!choice || choice === 'new') return;
    const last = s.sessions.filter((x) => x.postId === choice).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
    if (last) {
      setDirA(last.dirA);
      setDirB(last.dirB);
    }
  }, [choice]); // eslint-disable-line react-hooks/exhaustive-deps

  const preciseFix = fix && fix.accuracy <= FIX_MAX_ACCURACY_M && Date.now() - fix.at < 60000 ? fix : null;
  const newPos = pin ?? (preciseFix ? { lat: preciseFix.lat, lng: preciseFix.lng } : null);

  if (openSession(s)) return <Navigate to="/navy/releve/pointage" replace />;

  const start = async () => {
    setError(null);
    let postId = choice;
    if (!postId) return setError('Choisissez un poste, ou créez-en un.');
    if (postId === 'new') {
      if (!newName.trim()) return setError('Donnez un nom au nouveau poste.');
      if (!newPos) return setError('Position introuvable : touchez la carte à l’endroit du poste.');
      if (!inNosyBe(newPos.lat, newPos.lng)) return setError('Ce point est hors de Nosy Be : touchez la carte à l’endroit du poste.');
    }
    setBusy(true);
    try {
      if (postId === 'new') postId = (await createPost(userId, newName, newPos!.lat, newPos!.lng)).id;
      await startSession(userId, postId, dirA || 'Sens 1', dirB || 'Sens 2');
      navigate('/navy/releve/pointage', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Le relevé n’a pas pu démarrer.');
      setBusy(false);
    }
  };

  return (
    <NavyPage>
      <BackLink />
      <NavyPageTitle icon={MapPin} title="Nouveau relevé" />

      <NavyCard className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="font-bold">1. Où êtes-vous ?</p>
          <GpsChip gps={gps} />
        </div>
        <p className="text-sm text-navyay-charcoal/80">La position est prise toute seule. Choisissez le poste proche, ou créez-en un.</p>
        <div className="space-y-2" role="radiogroup" aria-label="Poste">
          {posts.map(({ p, d }) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={choice === p.id}
              onClick={() => setChoice(p.id)}
              className={`block w-full min-h-[48px] rounded-xl border-2 px-3 py-2 text-left ${choice === p.id ? 'border-navyay-charcoal bg-navyay-yellow/20' : 'border-navyay-charcoal/15 bg-white'}`}
            >
              <span className="block font-bold">{p.name}</span>
              <span className="block text-sm text-navyay-charcoal/75">{d === null ? 'distance inconnue (GPS)' : formatDistance(d)}</span>
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={choice === 'new'}
            onClick={() => setChoice('new')}
            data-testid="new-post"
            className={`flex w-full min-h-[48px] items-center gap-2 rounded-xl border-2 px-3 py-2 text-left font-bold ${choice === 'new' ? 'border-navyay-charcoal bg-navyay-yellow/20' : 'border-navyay-charcoal/15 bg-white'}`}
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            Nouveau poste ici
          </button>
        </div>
        {choice === 'new' && (
          <div className="space-y-3">
            <label className={labelCls}>
              Nom du poste
              <input className={inputCls} value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} placeholder="Ex. Arrêt du lycée" data-testid="post-name" />
            </label>
            {preciseFix && !pin ? (
              <p className="text-sm text-navyay-charcoal/80">Position du poste : votre position (à {Math.round(preciseFix.accuracy)} m près). Vous pouvez l’ajuster en touchant la carte.</p>
            ) : (
              <NavyNotice tone="warn">GPS absent ou imprécis : touchez la carte à l’endroit du poste.</NavyNotice>
            )}
            <NavyMap
              ariaLabel="Carte pour placer le poste"
              pin={newPos}
              onPinChange={(lat, lng) => setPin({ lat, lng })}
              fit={newPos ? 'pin' : 'island'}
              locate
              heightClass="h-[260px]"
              obstacles="none"
            />
          </div>
        )}
      </NavyCard>

      <NavyCard className="p-4 space-y-3">
        <p className="font-bold">2. Les deux sens de passage</p>
        <p className="text-sm text-navyay-charcoal/80">Pendant le relevé, un interrupteur indique le sens du bajaj.</p>
        <label className={labelCls}>
          Sens 1
          <input className={inputCls} value={dirA} maxLength={40} onChange={(e) => setDirA(e.target.value)} placeholder="Ex. Vers Hell-Ville" data-testid="dir-a" />
        </label>
        <label className={labelCls}>
          Sens 2
          <input className={inputCls} value={dirB} maxLength={40} onChange={(e) => setDirB(e.target.value)} placeholder="Ex. Vers Madirokely" data-testid="dir-b" />
        </label>
      </NavyCard>

      {error && <NavyNotice tone="error">{error}</NavyNotice>}
      {gps.state === 'none' && <p className="text-sm text-navyay-charcoal/80">GPS absent : le relevé démarre quand même, les pointages prendront la position du poste et seront marqués « approximatifs ».</p>}
      <button type="button" className={`${btnAccent} w-full !min-h-[56px] text-lg`} onClick={() => void start()} disabled={busy} data-testid="start-survey">
        <Play className="w-5 h-5" aria-hidden="true" />
        Démarrer le relevé
      </button>
      <button type="button" className={`${btnSecondary} w-full`} onClick={() => navigate('/navy/releve')}>
        Annuler
      </button>
    </NavyPage>
  );
}
