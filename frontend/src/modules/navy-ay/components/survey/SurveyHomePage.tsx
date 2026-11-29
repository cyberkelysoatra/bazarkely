/**
 * /navy/releve (NAVY-CC-01): survey in progress or "Commencer un relevé", today's count,
 * links to the map and to the history. Administrator only (NavySurveyRoute).
 */
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ChartColumn, ChevronRight, CloudUpload, History, Map as MapIcon, Play } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import { endSession, openSession, pendingCounts, syncSurvey, useSurvey } from '../../services/surveyService';
import { FORGOTTEN_OPEN_MS, isValid, mgDayKey, mgHm } from '../../utils/surveyRules';
import { btnAccent, btnPrimary, NavyCard, NavyHelp, NavyNotice, NavyPage, NavyPageTitle } from '../ui/NavyUi';

export default function SurveyHomePage() {
  const userId = useAppStore((s) => s.user?.id) as string;
  const s = useSurvey();
  const navigate = useNavigate();
  const open = openSession(s);
  const post = open ? s.posts.find((p) => p.id === open.postId) : null;
  const today = mgDayKey(Date.now());
  const todayCount = s.counts.filter((c) => isValid(c) && mgDayKey(c.tappedAt) === today).length;
  const { pending, rejected } = pendingCounts(s);
  const forgotten = open && Date.now() - Date.parse(open.startedAt) > FORGOTTEN_OPEN_MS;

  useEffect(() => {
    void syncSurvey(userId);
  }, [userId]);

  return (
    <NavyPage>
      <NavyPageTitle icon={ChartColumn} title="Relevé d’occupation" subtitle="Compter les bajajs qui passent et leurs places libres." />

      {open ? (
        <NavyCard className="p-4 space-y-3 border-2 !border-navyay-yellow">
          <div>
            <p className="font-bold">Relevé en cours</p>
            <p className="text-sm text-navyay-charcoal/80">
              {post?.name ?? 'Poste'}, depuis {mgHm(open.startedAt)}
            </p>
          </div>
          {forgotten && (
            <NavyNotice tone="warn" icon={AlertTriangle}>
              Ce relevé est ouvert depuis plus de 4 heures. S’il est fini, terminez-le.
            </NavyNotice>
          )}
          <Link to="/navy/releve/pointage" className={`${btnAccent} w-full`}>
            <Play className="w-5 h-5" aria-hidden="true" />
            Reprendre le pointage
          </Link>
          {forgotten && (
            <button
              type="button"
              className={`${btnPrimary} w-full`}
              onClick={async () => {
                await endSession(userId, open.id);
                navigate(`/navy/releve/fin/${open.id}`);
              }}
            >
              Terminer ce relevé
            </button>
          )}
        </NavyCard>
      ) : (
        <Link to="/navy/releve/nouveau" className={`${btnAccent} w-full !min-h-[56px] text-lg`}>
          <Play className="w-5 h-5" aria-hidden="true" />
          Commencer un relevé
        </Link>
      )}

      <NavyCard className="p-4">
        <p className="font-bold">Aujourd’hui</p>
        <p className="text-sm text-navyay-charcoal/80" data-testid="today-count">
          {todayCount} pointage{todayCount > 1 ? 's' : ''} enregistré{todayCount > 1 ? 's' : ''}
        </p>
        {(pending > 0 || rejected > 0) && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-navyay-charcoal/80" data-testid="pending-info">
            <CloudUpload className="w-4 h-4" aria-hidden="true" />
            {pending > 0 ? `${pending} élément${pending > 1 ? 's' : ''} pas encore envoyé${pending > 1 ? 's' : ''} (gardé${pending > 1 ? 's' : ''} sur le téléphone)` : ''}
            {rejected > 0 ? ` ${rejected} refusé${rejected > 1 ? 's' : ''} par le serveur` : ''}
          </p>
        )}
      </NavyCard>

      <Link to="/navy/releve/carte" className="flex items-center gap-3 rounded-2xl bg-white border border-navyay-charcoal/10 p-4 hover:bg-navyay-yellow/10">
        <span className="w-11 h-11 rounded-xl bg-navyay-yellow flex items-center justify-center flex-shrink-0">
          <MapIcon className="w-5 h-5" aria-hidden="true" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold">Voir sur la carte</span>
          <span className="block text-sm text-navyay-charcoal/75">Passages et places libres par poste</span>
        </span>
        <ChevronRight className="w-5 h-5" aria-hidden="true" />
      </Link>
      <Link to="/navy/releve/historique" className="flex items-center gap-3 rounded-2xl bg-white border border-navyay-charcoal/10 p-4 hover:bg-navyay-yellow/10">
        <span className="w-11 h-11 rounded-xl bg-navyay-yellow flex items-center justify-center flex-shrink-0">
          <History className="w-5 h-5" aria-hidden="true" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold">Historique et export</span>
          <span className="block text-sm text-navyay-charcoal/75">
            {s.sessions.length} relevé{s.sessions.length > 1 ? 's' : ''}, export CSV pour l’analyse
          </span>
        </span>
        <ChevronRight className="w-5 h-5" aria-hidden="true" />
      </Link>

      <NavyHelp title="Comment faire un relevé">
        <p>Postez-vous au bord de la route. Touchez « Commencer un relevé », choisissez le poste le plus proche ou créez-en un, puis nommez les deux sens de passage.</p>
        <p>Pour chaque bajaj qui passe, touchez une seule touche : le nombre de places restées libres sur 3 (0 = plein, 3 = vide). L’heure et la position s’enregistrent toutes seules.</p>
        <p>Sans réseau, les pointages restent sur le téléphone et partent seuls au retour du réseau. Sans GPS précis, la position du poste est utilisée et le pointage est marqué « approximatif ».</p>
        <p>Un poste est « probant » sur un créneau à partir de 20 pointages.</p>
      </NavyHelp>
    </NavyPage>
  );
}
