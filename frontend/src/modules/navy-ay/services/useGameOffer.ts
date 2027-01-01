/**
 * Is the game /jeu/ offered to the signed-in account (NAVY-CC-05)? Reads the stores already
 * filled by NavyProfileSync, NavyDriverLiveSync and NavyParcelSync: no request.
 */
import { useAppStore } from '../../../stores/appStore';
import { canOfferGame, GAME_PATH } from '../utils/gameRules';
import { useDriverState } from './driverService';
import { useNavyProfile } from './navyProfileStore';
import { useParcels } from './parcelService';

export function useGameOffer(): boolean {
  const userId = useAppStore((s) => s.user?.id);
  const profile = useNavyProfile();
  const driver = useDriverState();
  const parcels = useParcels();
  return canOfferGame({ userId, profile, driver, parcels });
}

/** Full page, same tab, in the Android app too. */
export function openGame() {
  window.location.assign(GAME_PATH);
}
