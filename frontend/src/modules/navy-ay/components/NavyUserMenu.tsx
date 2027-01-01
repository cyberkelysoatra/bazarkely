/**
 * NAVY ay (phase 3B, finishing touches): content of the top-right menu inside NAVY ay.
 * One entry = one line, left-aligned, icon + label, width adapted to the screen. Nothing
 * that only concerns the budget ("Sauvegarde Cloud", PWA install): in the Android app
 * there is nothing to install; on the site "Installer l'appli NAVY ay" leads to /navy/app.
 * Rendered by the shared Header ONLY when the NAVY module is active.
 */
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChartColumn, Gamepad2, LogOut, RefreshCw, Settings, Share2, Shield, Smartphone, SlidersHorizontal, Store, User, UserPlus } from 'lucide-react';
import { APP_VERSION } from '../../../constants/appVersion';
import { useAppStore } from '../../../stores/appStore';
import { useSurvey } from '../services/surveyService';
import { hasNavyNative, isNativeApp } from '../services/nativeApp';
import { NAVY_APP_PAGE } from '../utils/nativeAppRules';
import { useNavyProfile } from '../services/navyProfileStore';
import { NAVY_SETUP_PATH } from './app/NavyAppBackground';
import { useNavyAppUpdate } from '../services/navyAppUpdate';
import { useNavyRoles } from '../context/useNavyRoles';
import { shareText, shareUrl } from '../utils/shareRules';
import useOnlineStatus from '../../../hooks/useOnlineStatus';
import { loadMyReferral, useMyReferral } from '../services/referralService';
import { canAddReferrer } from '../utils/referralRules';
import { openGame, useGameOffer } from '../services/useGameOffer';
import NavySharePanel from './NavySharePanel';

// Loaded on demand: it carries the QR scanner, too heavy for the shared header.
const NavyReferrerPanel = lazy(() => import('./NavyReferrerPanel'));

interface Props {
  displayName: string;
  isAdmin: boolean;
  updateAvailable: boolean;
  onClose: () => void;
  onLogout: () => void;
}

interface Entry {
  key: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
  label: string;
  onClick: () => void;
  trailing?: string;
  dot?: boolean;
  danger?: boolean;
}

export default function NavyUserMenu({ displayName, isAdmin, updateAvailable, onClose, onLogout }: Props) {
  const navigate = useNavigate();
  const profile = useNavyProfile();
  // Phase 3C: a new Android app also puts the dot on "Mise à jour" (inside the app only).
  const appUpdate = useNavyAppUpdate();
  const appUpdateAvailable = appUpdate.inApp && (appUpdate.status === 'available' || appUpdate.status === 'required');
  const survey = useSurvey();
  const userId = useAppStore((s) => s.user?.id);
  const approvedDriver = profile.partners.some((p) => p.kind === 'chauffeur' && p.status === 'approved');
  const go = (path: string) => () => {
    onClose();
    navigate(path);
  };

  // NAVY-CC-02: native share sheet on the web, own panel elsewhere (the Android WebView
  // has no navigator.share).
  const { activeRole, held } = useNavyRoles();
  // NAVY-CC-03: a team account never shares a partner page. Anything not known yet (null)
  // counts as team, so a trial profile is never sent by mistake.
  const isTeamAccount =
    isAdmin ||
    survey.userId !== userId ||
    survey.isAdmin !== false ||
    profile.userId !== userId ||
    profile.isOperator !== false ||
    held.includes('operatrice');
  const [sharePanel, setSharePanel] = useState<string | null>(null);
  const share = async () => {
    const url = shareUrl(profile.partners, userId, activeRole, isTeamAccount);
    if (typeof navigator.share === 'function' && !isNativeApp()) {
      try {
        await navigator.share({ title: 'NAVY ay', text: shareText(url), url });
        onClose();
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return;
      }
    }
    setSharePanel(url);
  };

  // NAVY-CC-04: a new account without referrer can still name the partner who invited it.
  // Already answered in this session = no request.
  const online = useOnlineStatus();
  const mine = useMyReferral();
  const [referrerPanel, setReferrerPanel] = useState(false);
  useEffect(() => {
    if (userId && online) void loadMyReferral(userId);
  }, [userId, online]);
  const canName = online && mine.userId === userId && canAddReferrer(mine.referral);

  // NAVY-CC-05: never for a driver whose position is being sent (see gameRules).
  const gameOffered = useGameOffer();

  const entries: Entry[] = [{ key: 'grocer', icon: Store, label: 'Mon épicerie de retrait', onClick: go('/navy/mon-epicerie') }];
  entries.push({ key: 'share', icon: Share2, label: 'Partager NAVY ay', onClick: () => void share() });
  if (gameOffered) {
    entries.push({
      key: 'game',
      icon: Gamepad2,
      label: 'Jouer',
      onClick: () => {
        onClose();
        openGame();
      },
    });
  }
  if (canName) entries.push({ key: 'referrer', icon: UserPlus, label: 'Qui m’a invité ?', onClick: () => setReferrerPanel(true) });
  if (isNativeApp() && hasNavyNative() && approvedDriver) {
    entries.push({ key: 'setup', icon: SlidersHorizontal, label: 'Réglages de l’appli', onClick: go(NAVY_SETUP_PATH) });
  }
  if (!isNativeApp()) {
    entries.push({ key: 'app', icon: Smartphone, label: 'Installer l’appli NAVY ay', onClick: go(NAVY_APP_PAGE) });
  }
  entries.push({ key: 'version', icon: RefreshCw, label: 'Mise à jour', onClick: go('/app-version'), trailing: `v${APP_VERSION}`, dot: updateAvailable || appUpdateAvailable });
  entries.push({ key: 'settings', icon: Settings, label: 'Paramètres', onClick: go('/settings') });
  // NAVY-CC-01: occupation survey, only for the account the server confirmed as NAVY admin.
  if (survey.isAdmin === true && survey.userId === userId) {
    entries.push({ key: 'survey', icon: ChartColumn, label: 'Relevé d’occupation', onClick: go('/navy/releve') });
  }
  if (isAdmin) entries.push({ key: 'admin', icon: Shield, label: 'Administration', onClick: go('/admin') });
  entries.push({ key: 'logout', icon: LogOut, label: 'Déconnexion', onClick: onLogout, danger: true });

  return (
    <div
      className="dropdown-menu absolute top-full right-0 mt-2 z-50 w-max min-w-[15rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-navyay-charcoal bg-navyay-charcoal p-2 shadow-xl shadow-navyay-charcoal/30"
      role="menu"
      aria-label="Menu du compte"
    >
      <div className="mb-1 flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5">
        <User className="w-5 h-5 flex-shrink-0 text-navyay-yellow" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs text-white/70">Compte actif</p>
          <p className="truncate text-sm font-semibold text-white">{displayName}</p>
        </div>
      </div>
      <ul className="flex flex-col">
        {entries.map((e) => {
          const Icon = e.icon;
          return (
            <li key={e.key}>
              <button
                type="button"
                role="menuitem"
                onClick={(ev) => {
                  ev.stopPropagation();
                  e.onClick();
                }}
                className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-yellow ${
                  e.danger ? 'text-white/90 hover:bg-red-500/25' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <Icon className="w-[18px] h-[18px] flex-shrink-0 text-navyay-yellow" aria-hidden="true" />
                <span className="flex-1">{e.label}</span>
                {e.trailing && <span className="text-xs text-white/60 tabular-nums">{e.trailing}</span>}
                {e.dot && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse motion-reduce:animate-none" role="img" aria-label="Nouvelle version disponible" />}
              </button>
            </li>
          );
        })}
      </ul>
      {sharePanel && <NavySharePanel url={sharePanel} onClose={onClose} />}
      {referrerPanel && userId && (
        <Suspense fallback={null}>
          <NavyReferrerPanel userId={userId} onClose={onClose} />
        </Suspense>
      )}
    </div>
  );
}
