import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// src/test/setup.ts replaces react-router-dom by a stub: these tests need the real router.
vi.unmock('react-router-dom');
// The account menu reaches the budget database through the NAVY roles (parcels -> sync
// reconcile). Under the global Dexie stub of setup.ts that class cannot be built.
vi.mock('../../../../lib/database', () => ({ db: {} }));
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useAppStore } from '../../../../stores/appStore';
import { __setSurveyStateForTests } from '../../services/surveyService';
import type { SurveySessionLocal } from '../../types/survey';
import NavySurveyRoute from './NavySurveyRoute';
import { NavySurveyBanner } from './NavySurveySync';
import NavyUserMenu from '../NavyUserMenu';

const USER = '11111111-1111-4111-8111-111111111111';
const openSession: SurveySessionLocal = {
  id: 's1',
  postId: 'p1',
  startedAt: new Date().toISOString(),
  endedAt: null,
  dirA: 'A',
  dirB: 'B',
  note: null,
  ownerUserId: USER,
  sync: 'pending',
  rev: 1,
};

function guard() {
  return render(
    <MemoryRouter initialEntries={['/navy/releve']}>
      <NavySurveyRoute>
        <p>écran du relevé</p>
      </NavySurveyRoute>
    </MemoryRouter>
  );
}

function menu() {
  return render(
    <MemoryRouter>
      <NavyUserMenu displayName="Test" isAdmin={false} updateAvailable={false} onClose={() => {}} onLogout={() => {}} />
    </MemoryRouter>
  );
}

describe('occupation survey access (C6)', () => {
  beforeEach(() => {
    useAppStore.setState({ user: { id: USER } as any, isOnline: true });
  });
  afterEach(() => {
    cleanup();
    __setSurveyStateForTests({ userId: null, isAdmin: null, adminChecked: false, adminChecking: false, adminFailed: false, loaded: false, sessions: [], posts: [], counts: [] });
  });

  it('while the server has not answered: a loader, never the refusal', () => {
    __setSurveyStateForTests({ userId: USER, isAdmin: null, adminChecked: false, adminChecking: true });
    guard();
    expect(screen.getByRole('status', { name: /Vérification/ })).toBeTruthy();
    expect(screen.queryByText(/Réservé à l’administrateur/)).toBeNull();
    expect(screen.queryByText('écran du relevé')).toBeNull();
  });

  it('a non-admin answer kept from an earlier session is not enough to refuse: loader while checking', () => {
    __setSurveyStateForTests({ userId: USER, isAdmin: false, adminChecked: false, adminChecking: true });
    guard();
    expect(screen.queryByText(/Réservé à l’administrateur/)).toBeNull();
  });

  it('server answer "not admin": "Réservé à l’administrateur"', () => {
    __setSurveyStateForTests({ userId: USER, isAdmin: false, adminChecked: true, adminChecking: false });
    guard();
    expect(screen.getByText('Réservé à l’administrateur')).toBeTruthy();
    expect(screen.queryByText('écran du relevé')).toBeNull();
  });

  it('administrator: the screen opens', () => {
    __setSurveyStateForTests({ userId: USER, isAdmin: true, adminChecked: true, loaded: true });
    guard();
    expect(screen.getByText('écran du relevé')).toBeTruthy();
  });

  it('non-admin: no menu entry and no banner, even with a survey row on the phone', () => {
    __setSurveyStateForTests({ userId: USER, isAdmin: false, adminChecked: true, loaded: true, sessions: [openSession] });
    menu();
    expect(screen.queryByText('Relevé d’occupation')).toBeNull();
    render(
      <MemoryRouter initialEntries={['/navy']}>
        <NavySurveyBanner />
      </MemoryRouter>
    );
    expect(screen.queryByTestId('survey-banner')).toBeNull();
  });

  it('administrator: menu entry, and the banner when a survey is open', () => {
    __setSurveyStateForTests({ userId: USER, isAdmin: true, adminChecked: true, loaded: true, sessions: [openSession] });
    menu();
    expect(screen.getByText('Relevé d’occupation')).toBeTruthy();
    render(
      <MemoryRouter initialEntries={['/navy']}>
        <NavySurveyBanner />
      </MemoryRouter>
    );
    expect(screen.getByTestId('survey-banner').textContent).toMatch(/Relevé en cours à .* : reprendre/);
  });
});
