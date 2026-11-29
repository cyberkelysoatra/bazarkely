/**
 * Small shared pieces of the "Relevé d'occupation" screens (NAVY-CC-01).
 * The 4 keys keep the prototype colours (red full, orange, dark yellow, green empty),
 * always doubled by the number and the 3 seats drawn: colour is never alone.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Crosshair, MapPinOff, SignalLow } from 'lucide-react';
import type { FreeSeats } from '../../types/survey';
import { SLOT_ORDER, SLOTS, type SurveySlot } from '../../utils/surveyRules';

export const FREE_STYLE: Record<FreeSeats, { bg: string; fg: string }> = {
  0: { bg: '#C8452F', fg: '#FFFFFF' },
  1: { bg: '#E07B2C', fg: '#FFFFFF' },
  2: { bg: '#C9A100', fg: '#1F1F1F' },
  3: { bg: '#2E9E5B', fg: '#FFFFFF' },
};

/** 3 seats: filled = taken, outlined = free. */
export function Seats({ free, size = 13, className = '' }: { free: number; size?: number; className?: string }) {
  return (
    <span className={`inline-flex gap-[3px] ${className}`} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="block rounded-[4px] border-2 border-current"
          style={{ width: size, height: size, background: i < 3 - free ? 'currentColor' : 'transparent' }}
        />
      ))}
    </span>
  );
}

export function BackLink({ to = '/navy/releve', children = 'Relevé d’occupation' }: { to?: string; children?: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-navyay-charcoal/80 hover:text-navyay-charcoal min-h-[44px]">
      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
      {children}
    </Link>
  );
}

export interface GpsInfo {
  state: 'waiting' | 'ok' | 'weak' | 'none';
  accuracy?: number;
}

export function GpsChip({ gps }: { gps: GpsInfo }) {
  const base = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap';
  if (gps.state === 'ok')
    return (
      <span className={`${base} bg-emerald-100 text-emerald-900`} data-gps="ok">
        <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
        GPS précis {Math.round(gps.accuracy ?? 0)} m
      </span>
    );
  if (gps.state === 'weak')
    return (
      <span className={`${base} bg-orange-100 text-orange-900`} data-gps="weak">
        <SignalLow className="w-3.5 h-3.5" aria-hidden="true" />
        GPS faible {Math.round(gps.accuracy ?? 0)} m
      </span>
    );
  if (gps.state === 'waiting')
    return (
      <span className={`${base} bg-navyay-charcoal/10 text-navyay-charcoal`} data-gps="waiting">
        <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
        GPS en recherche
      </span>
    );
  return (
    <span className={`${base} bg-red-100 text-red-900`} data-gps="none">
      <MapPinOff className="w-3.5 h-3.5" aria-hidden="true" />
      GPS absent
    </span>
  );
}

export function SlotChips({ value, onChange }: { value: SurveySlot; onChange: (s: SurveySlot) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Créneau">
      {SLOT_ORDER.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          data-slot={k}
          onClick={() => onChange(k)}
          className={`min-h-[44px] rounded-full px-3.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-navyay-yellow ${
            value === k ? 'bg-navyay-charcoal text-white' : 'bg-navyay-charcoal/10 text-navyay-charcoal hover:bg-navyay-yellow/25'
          }`}
        >
          {SLOTS[k].label}
        </button>
      ))}
    </div>
  );
}

/** Three big figures side by side. */
export function BigFigures({ items }: { items: { value: string; label: string; testId?: string }[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <div className="text-2xl font-extrabold tabular-nums leading-tight" data-testid={it.testId}>
            {it.value}
          </div>
          <div className="text-xs text-navyay-charcoal/75 leading-snug">{it.label}</div>
        </div>
      ))}
    </div>
  );
}

/** Bar chart (no library): heights relative to the largest value. */
export function Bars({ values, labels, dark = false, ariaLabel }: { values: number[]; labels: string[]; dark?: boolean; ariaLabel: string }) {
  const max = Math.max(1, ...values);
  return (
    <figure className="space-y-1" aria-label={ariaLabel}>
      <div className="flex items-end gap-1 h-[72px]">
        {values.map((v, i) => (
          <div key={labels[i]} className="flex-1 flex flex-col justify-end h-full" title={`${labels[i]} : ${v}`}>
            <div className={`rounded-t ${dark ? 'bg-navyay-charcoal' : 'bg-navyay-yellow'}`} style={{ height: `${Math.max(3, Math.round((v / max) * 100))}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1 text-[11px] text-navyay-charcoal/75 tabular-nums">
        {labels.map((l, i) => (
          <span key={l} className="flex-1 text-center truncate">
            {l}
            {values.length <= 6 ? ` : ${values[i]}` : ''}
          </span>
        ))}
      </div>
    </figure>
  );
}

export function ProbantPill({ probant, label }: { probant: boolean; label: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${probant ? 'bg-emerald-100 text-emerald-900' : 'bg-orange-100 text-orange-900'}`} data-testid="probant">
      {label}
    </span>
  );
}
