/**
 * Guard of the "Relevé d'occupation" screens (NAVY-CC-01, decision D3).
 * - access kept on the phone from an earlier server answer (navy_is_admin = true): open,
 *   offline included; the server is asked again in the background;
 * - refusal ONLY on a server answer of this session ("Réservé à l'administrateur");
 * - otherwise a loader while the server answers, or a clear message (offline / no answer),
 *   never a refusal decided on an unconfirmed state.
 *
 * SECURITY NOTE: UI only. The data are protected by the server (RLS select policy with
 * navy_is_admin(), no direct write, navy_survey_push / navy_survey_pull refuse others).
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lock, RefreshCw, WifiOff } from 'lucide-react';
import useOnlineStatus from '../../../../hooks/useOnlineStatus';
import { useAppStore } from '../../../../stores/appStore';
import { refreshSurveyAdmin, useSurvey } from '../../services/surveyService';
import { btnPrimary, btnSecondary, NavyCard, NavyLoader, NavyNotice, NavyPage } from '../ui/NavyUi';

export function SurveyDenied() {
  return (
    <NavyPage>
      <NavyCard className="p-6 text-center space-y-3 mt-4">
        <Lock className="w-10 h-10 mx-auto text-navyay-charcoal/75" aria-hidden="true" />
        <h2 className="text-xl font-bold">Réservé à l’administrateur</h2>
        <p className="text-sm text-navyay-charcoal/80 leading-relaxed">Cette fonction n’est pas ouverte à ce compte.</p>
        <Link to="/navy" className={`${btnPrimary} w-full`}>
          Retour à NAVY ay
        </Link>
      </NavyCard>
    </NavyPage>
  );
}

export default function NavySurveyRoute({ children }: { children: ReactNode }) {
  const userId = useAppStore((s) => s.user?.id);
  const s = useSurvey();
  const isOnline = useOnlineStatus();

  if (!userId || s.userId !== userId) return <NavyLoader label="Vérification de l’accès" />;
  if (s.isAdmin === true) return s.loaded ? <>{children}</> : <NavyLoader label="Chargement du relevé" />;
  if (s.adminChecked && s.isAdmin === false) return <SurveyDenied />;
  if (s.adminChecking) return <NavyLoader label="Vérification de l’accès" />;
  if (!isOnline && !navigator.onLine) {
    return (
      <NavyPage>
        <NavyNotice icon={WifiOff}>Hors ligne : l’accès à cet écran n’a pas encore été vérifié sur ce téléphone. Reconnectez-vous une fois.</NavyNotice>
      </NavyPage>
    );
  }
  if (s.adminFailed) {
    return (
      <NavyPage>
        <NavyNotice icon={WifiOff}>L’accès n’a pas pu être vérifié. Vérifiez la connexion puis réessayez.</NavyNotice>
        <button type="button" className={btnSecondary} onClick={() => void refreshSurveyAdmin(userId)}>
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Réessayer
        </button>
      </NavyPage>
    );
  }
  return <NavyLoader label="Vérification de l’accès" />;
}
