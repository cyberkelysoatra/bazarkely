import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.unmock('react-router-dom');
// Same reason as NavySurveyRoute.test.tsx: the budget database cannot be built under the Dexie stub.
vi.mock('../../../../lib/database', () => ({ db: {} }));
const assign = vi.hoisted(() => vi.fn());
vi.mock('../../services/useGameOffer', async (original) => ({ ...(await original<object>()), openGame: assign }));
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAppStore } from '../../../../stores/appStore';
import { resetNavyProfile, setNavyProfile } from '../../services/navyProfileStore';
import type { NavyParcelRow } from '../../types/parcel';
import NavyUserMenu from '../NavyUserMenu';
import WaitingGameCard from './WaitingGameCard';

const ME = '11111111-1111-4111-8111-111111111111';
const parcel = { status: 'pris_en_charge', sender_id: ME, payment_method: 'orange_money', payment_status: 'paye' } as NavyParcelRow;
const driver = [{ kind: 'chauffeur', status: 'approved', id: 'd', user_id: ME }] as any;

describe('ways to the game', () => {
  beforeEach(() => {
    useAppStore.setState({ user: { id: ME } as any });
    resetNavyProfile(ME);
    assign.mockClear();
  });
  afterEach(cleanup);

  it('parcel tracking: the card appears once the account is known, and opens the game', () => {
    render(<WaitingGameCard parcel={parcel} userId={ME} justCreated={false} />);
    expect(screen.queryByText('En attendant votre colis')).toBeNull();
    act(() => setNavyProfile({ partnersKnown: true }));
    expect(screen.getByText('Une course dans les rues de Hell-Ville ?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Jouer' }));
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it('parcel tracking: no card when a payment is expected, nor for a driver in an unknown state', () => {
    setNavyProfile({ partnersKnown: true });
    const { rerender } = render(<WaitingGameCard parcel={{ ...parcel, status: 'commande', payment_status: 'refuse' }} userId={ME} justCreated={false} />);
    expect(screen.queryByRole('button', { name: 'Jouer' })).toBeNull();
    act(() => setNavyProfile({ partners: driver }));
    rerender(<WaitingGameCard parcel={parcel} userId={ME} justCreated={false} />);
    expect(screen.queryByRole('button', { name: 'Jouer' })).toBeNull();
  });

  it('account menu: « Jouer » right after « Partager NAVY ay », absent for a driver in an unknown state', () => {
    setNavyProfile({ partnersKnown: true });
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <NavyUserMenu displayName="Test" isAdmin={false} updateAvailable={false} onClose={onClose} onLogout={() => {}} />
      </MemoryRouter>
    );
    const labels = screen.getAllByRole('menuitem').map((e) => e.textContent);
    expect(labels.indexOf('Jouer')).toBe(labels.indexOf('Partager NAVY ay') + 1);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Jouer' }));
    expect(onClose).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledTimes(1);
    act(() => setNavyProfile({ partners: driver }));
    expect(screen.queryByRole('menuitem', { name: 'Jouer' })).toBeNull();
  });
});
