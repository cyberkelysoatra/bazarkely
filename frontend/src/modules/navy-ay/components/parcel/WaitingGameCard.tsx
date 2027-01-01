/** "En attendant votre colis" (NAVY-CC-05): small way to the game /jeu/ on the parcel tracking. */
import { Gamepad2 } from 'lucide-react';
import type { NavyParcelRow } from '../../types/parcel';
import { openGame, useGameOffer } from '../../services/useGameOffer';
import { showGameCard } from '../../utils/gameRules';
import { btnSecondary, NavyCard } from '../ui/NavyUi';

export default function WaitingGameCard({ parcel, userId, justCreated }: { parcel: NavyParcelRow; userId: string; justCreated: boolean }) {
  const offered = useGameOffer();
  if (!offered || !showGameCard(parcel, userId, justCreated)) return null;
  return (
    <NavyCard className="p-4 flex items-center gap-3">
      <Gamepad2 className="w-6 h-6 flex-shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <h3 className="font-semibold">En attendant votre colis</h3>
        <p className="text-sm text-navyay-charcoal/75 text-pretty">Une course dans les rues de Hell-Ville ?</p>
      </div>
      <button type="button" className={btnSecondary} onClick={openGame}>
        Jouer
      </button>
    </NavyCard>
  );
}
