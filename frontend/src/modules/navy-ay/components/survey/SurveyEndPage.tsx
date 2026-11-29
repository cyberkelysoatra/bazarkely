/**
 * /navy/releve/fin/:id (NAVY-CC-01): summary of a survey (passages, per hour, share of full
 * bajajs, distribution 0 to 3), optional note, "Enregistrer", "Reprendre le pointage".
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Play, Save } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import { openSession, resumeSession, saveSessionNote, useSurvey } from '../../services/surveyService';
import { fr1, mgDate, mgHm, pct, sessionSummary } from '../../utils/surveyRules';
import { btnAccent, btnSecondary, inputCls, labelCls, NavyCard, NavyNotice, NavyPage, NavyPageTitle } from '../ui/NavyUi';
import { BackLink, Bars, BigFigures } from './SurveyUi';

export default function SurveyEndPage() {
  const { id } = useParams();
  const userId = useAppStore((s) => s.user?.id) as string;
  const s = useSurvey();
  const navigate = useNavigate();
  const session = s.sessions.find((x) => x.id === id) ?? null;
  const post = session ? s.posts.find((p) => p.id === session.postId) : null;
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session) setNote(session.note ?? '');
  }, [session?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) {
    return (
      <NavyPage>
        <BackLink />
        <NavyNotice>Relevé introuvable sur ce téléphone.</NavyNotice>
      </NavyPage>
    );
  }

  const sum = sessionSummary(session, s.counts, Date.now());
  const other = openSession(s);
  const canResume = !other || other.id === session.id;

  return (
    <NavyPage>
      <BackLink />
      <NavyPageTitle icon={CheckCircle2} title={session.endedAt ? 'Relevé terminé' : 'Relevé en cours'} />
      <NavyCard className="p-4">
        <p className="font-bold">{post?.name ?? 'Poste'}</p>
        <p className="text-sm text-navyay-charcoal/80">
          {mgDate(session.startedAt)}, {mgHm(session.startedAt)} à {session.endedAt ? mgHm(session.endedAt) : 'maintenant'}
        </p>
      </NavyCard>
      <NavyCard className="p-4 space-y-4">
        <BigFigures
          items={[
            { value: String(sum.n), label: 'passages', testId: 'sum-n' },
            { value: sum.rate === null ? '…' : fr1(sum.rate), label: 'par heure', testId: 'sum-rate' },
            { value: pct(sum.fullShare), label: 'pleins', testId: 'sum-full' },
          ]}
        />
        <div>
          <p className="text-sm font-bold mb-1">Places libres</p>
          <Bars values={sum.dist} labels={['0', '1', '2', '3']} dark ariaLabel="Répartition des places libres de 0 à 3" />
        </div>
      </NavyCard>
      <NavyCard className="p-4">
        <label className={labelCls}>
          Note (facultatif)
          <input className={inputCls} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Ex. pluie, jour de marché" data-testid="sum-note" />
        </label>
      </NavyCard>
      <button
        type="button"
        className={`${btnAccent} w-full`}
        disabled={busy}
        data-testid="sum-save"
        onClick={async () => {
          setBusy(true);
          await saveSessionNote(userId, session.id, note);
          navigate('/navy/releve');
        }}
      >
        <Save className="w-5 h-5" aria-hidden="true" />
        Enregistrer
      </button>
      {canResume ? (
        <button
          type="button"
          className={`${btnSecondary} w-full`}
          disabled={busy}
          data-testid="sum-resume"
          onClick={async () => {
            setBusy(true);
            await resumeSession(userId, session.id);
            navigate('/navy/releve/pointage');
          }}
        >
          <Play className="w-5 h-5" aria-hidden="true" />
          Reprendre le pointage
        </button>
      ) : (
        <Link to="/navy/releve/pointage" className={`${btnSecondary} w-full`}>
          Un autre relevé est en cours : y aller
        </Link>
      )}
    </NavyPage>
  );
}
