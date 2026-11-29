/**
 * NAVY ay - "Relevé d'occupation" (NAVY-CC-01), administrator only.
 * Rows kept on the phone (NavyAyDB v3) and mirrored on the server tables navy_survey_*.
 * Every id is created on the phone (crypto.randomUUID) and reused at every send.
 */

/** pending = not on the server yet (or changed since); sent = the server has this version; rejected = refused for good. */
export type SurveySync = 'pending' | 'sent' | 'rejected';

interface SurveyLocalMeta {
  /** Account that owns the row (a shared phone never mixes two accounts). */
  ownerUserId: string;
  sync: SurveySync;
  /** Increased on every local change: a send only marks "sent" the version it carried. */
  rev: number;
  /** Server reason when sync = 'rejected'. */
  rejectReason?: string | null;
}

export interface SurveyPostLocal extends SurveyLocalMeta {
  id: string;
  name: string;
  lat: number;
  lng: number;
  createdAt: string;
}

export interface SurveySessionLocal extends SurveyLocalMeta {
  id: string;
  postId: string;
  startedAt: string;
  /** null = survey still open. */
  endedAt: string | null;
  dirA: string;
  dirB: string;
  note: string | null;
}

export type FreeSeats = 0 | 1 | 2 | 3;

export interface SurveyCountLocal extends SurveyLocalMeta {
  id: string;
  sessionId: string;
  postId: string;
  tappedAt: string;
  /** Position stored with the count (the post's position when approximate); null = none. */
  lat: number | null;
  lng: number | null;
  /** GPS accuracy of the stored position (null when the post's position is used). */
  accuracyM: number | null;
  freeSeats: FreeSeats;
  /** 0 = dirA, 1 = dirB. */
  direction: 0 | 1;
  approx: boolean;
  /** Cancelled ("Annuler"): out of every total, never deleted. */
  voidedAt: string | null;
}
