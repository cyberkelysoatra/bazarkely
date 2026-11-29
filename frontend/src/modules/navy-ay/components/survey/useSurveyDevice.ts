/**
 * Phone features of the survey screens (NAVY-CC-01):
 * - useSurveyGps: high-accuracy watchPosition ONLY while the screen is shown (cleared on
 *   leave); the last fix is kept in a ref (read at each key press, no re-render needed);
 * - useWakeLock: screen kept on (navigator.wakeLock), asked again when the screen comes
 *   back to the front, silent when the API is missing or refused.
 */
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Fix } from '../../utils/surveyRules';
import { FIX_MAX_ACCURACY_M } from '../../utils/surveyRules';
import type { GpsInfo } from './SurveyUi';

export function useSurveyGps(): { fixRef: MutableRefObject<Fix | null>; fix: Fix | null; gps: GpsInfo } {
  const fixRef = useRef<Fix | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setFailed(true);
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const f: Fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, at: pos.timestamp || Date.now() };
        fixRef.current = f;
        setFix(f);
        setFailed(false);
      },
      () => setFailed(true),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => {
      navigator.geolocation.clearWatch(id);
      window.clearInterval(t);
    };
  }, []);

  const fresh = fix && now - fix.at < 30000;
  const gps: GpsInfo = fresh
    ? { state: fix.accuracy <= FIX_MAX_ACCURACY_M ? 'ok' : 'weak', accuracy: fix.accuracy }
    : failed || fix
      ? { state: 'none' }
      : { state: 'waiting' };
  return { fixRef, fix, gps };
}

export function useWakeLock(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let lock: { release: () => Promise<void>; addEventListener?: (t: string, cb: () => void) => void } | null = null;
    let stopped = false;
    const ask = async () => {
      try {
        const wl = (navigator as any).wakeLock;
        if (!wl || document.visibilityState !== 'visible') return;
        lock = await wl.request('screen');
        if (stopped) {
          await lock?.release();
          return;
        }
        setOn(true);
        lock?.addEventListener?.('release', () => setOn(false));
      } catch {
        setOn(false);
      }
    };
    void ask();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void ask();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);
  return on;
}
