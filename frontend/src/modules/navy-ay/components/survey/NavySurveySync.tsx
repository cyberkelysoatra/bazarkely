/**
 * Invisible (NAVY-CC-01): asks the server once per session whether the account is the
 * NAVY administrator (navy_is_admin), then, for the administrator ONLY, sends the survey
 * rows kept on the phone and brings back the server copy: at start, when the network
 * comes back, and every 15 s while a survey is open. Nothing else for other accounts.
 * Also shows the "Relevé en cours" banner (administrator, survey open on this phone).
 */
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChartColumn, ChevronRight } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import useOnlineStatus from '../../../../hooks/useOnlineStatus';
import { getSurvey, initSurvey, openSession, refreshSurveyAdmin, syncSurvey, useSurvey } from '../../services/surveyService';

const OPEN_SYNC_MS = 15000;

export default function NavySurveySync() {
  const userId = useAppStore((s) => s.user?.id);
  const isOnline = useOnlineStatus();
  const s = useSurvey();
  const admin = s.userId === userId && s.isAdmin === true;
  const open = admin ? openSession(s) : null;

  useEffect(() => {
    if (userId) void initSurvey(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const back = () => {
      const cur = getSurvey();
      if (cur.userId !== userId) return;
      if (!cur.adminChecked) void refreshSurveyAdmin(userId);
      else if (cur.isAdmin) void syncSurvey(userId);
    };
    if (isOnline) back();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [userId, isOnline]);

  const openId = open?.id;
  useEffect(() => {
    if (!userId || !openId) return;
    const t = window.setInterval(() => void syncSurvey(userId), OPEN_SYNC_MS);
    return () => window.clearInterval(t);
  }, [userId, openId]);

  return null;
}

/** "Relevé en cours à <poste> : reprendre", everywhere in NAVY ay except the counting screen. */
export function NavySurveyBanner() {
  const userId = useAppStore((s) => s.user?.id);
  const s = useSurvey();
  const { pathname } = useLocation();
  const visible = !!userId && s.userId === userId && s.isAdmin === true && !!openSession(s) && !pathname.startsWith('/navy/releve/pointage');
  // Full-screen map pages (NAVY home, sending): the map stage is fixed under the header and
  // carries its own pills at the top; the banner then floats, compact, below them.
  const [stageTop, setStageTop] = useState<number | null>(null);
  useEffect(() => {
    if (!visible) return;
    const measure = () => {
      const stage = document.querySelector<HTMLElement>('[data-navy-stage]');
      setStageTop(stage ? Math.round(stage.getBoundingClientRect().top) : null);
    };
    measure();
    const t = window.setInterval(measure, 1000);
    return () => window.clearInterval(t);
  }, [visible, pathname]);
  if (!visible) return null;
  const open = openSession(s)!;
  const post = s.posts.find((p) => p.id === open.postId);
  const label = `Relevé en cours à ${post?.name ?? 'un poste'} : reprendre`;
  if (stageTop !== null) {
    return (
      <Link
        to="/navy/releve/pointage"
        data-testid="survey-banner"
        aria-label={label}
        style={{ top: stageTop + 52 }}
        className="fixed left-3 z-[45] flex max-w-[calc(100vw-5.5rem)] items-center gap-2 rounded-full border-2 border-navyay-charcoal bg-navyay-yellow py-2 pl-3 pr-2 text-sm font-bold text-navyay-charcoal shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-charcoal"
      >
        <ChartColumn className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">Relevé en cours : reprendre</span>
        <ChevronRight className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
      </Link>
    );
  }
  return (
    <div className="relative z-10 max-w-2xl mx-auto px-4 pt-2">
      <Link
        to="/navy/releve/pointage"
        data-testid="survey-banner"
        className="flex items-center gap-3 rounded-2xl border-2 border-navyay-yellow bg-white px-4 py-3 text-sm font-semibold text-navyay-charcoal hover:bg-navyay-yellow/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-charcoal"
      >
        <ChartColumn className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-0">{label}</span>
        <ChevronRight className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
      </Link>
    </div>
  );
}
