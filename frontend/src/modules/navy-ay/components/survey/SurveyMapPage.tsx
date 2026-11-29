/**
 * /navy/releve/carte (NAVY-CC-01): the NAVY map with one pastille per post (mean of free
 * seats in the pastille, colour doubling it, size growing with the number of counts), a
 * slot filter that recomputes everything, the grocers switch, the sheet of a post, and
 * the flow of a trip when two posts are touched (the smaller of the two rates).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapIcon, Store, X } from 'lucide-react';
import NavyMap from '../map/NavyMap';
import type { NavyMapApi, NavyMapShop } from '../map/navyMapTypes';
import { loadOpenGrocers } from '../../services/parcelService';
import { useSurvey } from '../../services/surveyService';
import { fr1, meanColor, pct, pointRadius, postStats, SLOTS, tripRate, type SurveySlot } from '../../utils/surveyRules';
import { NavyCard, NavyPage, NavyPageTitle } from '../ui/NavyUi';
import { BackLink, Bars, BigFigures, ProbantPill, SlotChips } from './SurveyUi';

export default function SurveyMapPage() {
  const s = useSurvey();
  const [slot, setSlot] = useState<SurveySlot>('all');
  const [sel, setSel] = useState<string[]>([]);
  const [showShops, setShowShops] = useState(false);
  const [shops, setShops] = useState<NavyMapShop[]>([]);
  const apiRef = useRef<NavyMapApi | null>(null);
  const framed = useRef(false);
  const now = Date.now();

  const stats = useMemo(() => new Map(s.posts.map((p) => [p.id, postStats(p.id, s.counts, s.sessions, slot, now)])), [s.posts, s.counts, s.sessions, slot]); // eslint-disable-line react-hooks/exhaustive-deps

  const points = s.posts.map((p) => {
    const st = stats.get(p.id)!;
    return {
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      value: st.mean === null ? '?' : fr1(st.mean),
      color: meanColor(st.mean),
      radius: Math.round(pointRadius(st.n)),
      selected: sel.includes(p.id),
      name: p.name,
    };
  });

  useEffect(() => {
    if (!showShops) return;
    void loadOpenGrocers()
      .then(({ list }) => setShops(list.map((g) => ({ id: g.id, lat: g.lat, lng: g.lng, name: g.shop_name }))))
      .catch(() => setShops([]));
  }, [showShops]);

  const frame = () => {
    if (framed.current || !apiRef.current || !s.posts.length) return;
    framed.current = true;
    apiRef.current.fitPoints(
      s.posts.map((p) => [p.lat, p.lng] as [number, number]),
      { top: 50, bottom: 50, left: 50, right: 50 },
      15,
      0
    );
  };
  useEffect(frame, [s.posts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) =>
    setSel((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      const next = [...cur, id];
      return next.length > 2 ? next.slice(1) : next;
    });

  const name = (id: string) => s.posts.find((p) => p.id === id)?.name ?? 'Poste';

  return (
    <NavyPage>
      <BackLink />
      <NavyPageTitle icon={MapIcon} title="Carte du relevé" subtitle="Moyenne de places libres sur 3 par poste (rouge : plein, vert : vide)." />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={showShops}
          onClick={() => setShowShops((v) => !v)}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${showShops ? 'bg-navyay-charcoal text-white' : 'bg-navyay-charcoal/10 text-navyay-charcoal'}`}
          data-testid="toggle-shops"
        >
          <Store className="w-4 h-4" aria-hidden="true" />
          Épiceries
        </button>
      </div>
      <SlotChips value={slot} onChange={setSlot} />
      <div className="isolate z-0">
        <NavyMap
          ariaLabel="Carte des postes du relevé d’occupation"
          surveyPoints={points}
          onSurveyPointTap={toggle}
          shops={showShops ? shops : []}
          obstacles="none"
          heightClass="h-[50vh] min-h-[300px] max-h-[480px]"
          onReady={(api) => {
            apiRef.current = api;
            frame();
          }}
        />
      </div>
      {!s.posts.length && <p className="text-sm text-navyay-charcoal/80">Aucun poste pour l’instant : commencez un relevé.</p>}
      {s.posts.length > 0 && !sel.length && <p className="text-sm text-navyay-charcoal/80">Touchez un poste pour lire sa fiche, ou deux pour estimer un trajet.</p>}

      {sel.length === 1 && <PostSheet title={name(sel[0])} st={stats.get(sel[0])!} slot={slot} onClose={() => setSel([])} />}
      {sel.length === 2 && (
        <NavyCard className="p-4 space-y-2" >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-bold">Trajet</h3>
            <CloseBtn onClose={() => setSel([])} />
          </div>
          <p className="text-sm">
            {name(sel[0])} et {name(sel[1])}
          </p>
          <p data-testid="trip">
            <span className="text-3xl font-extrabold tabular-nums" data-testid="trip-rate">
              {fr1(tripRate(stats.get(sel[0])!.rate, stats.get(sel[1])!.rate))}
            </span>{' '}
            <span className="text-sm text-navyay-charcoal/80">bajajs par heure qui passent aux deux postes (estimation prudente : le plus petit des deux débits)</span>
          </p>
          <p className="text-xs text-navyay-charcoal/75">
            {SLOTS[slot].label}. {name(sel[0])} : {fr1(stats.get(sel[0])!.rate)} par heure ; {name(sel[1])} : {fr1(stats.get(sel[1])!.rate)} par heure.
          </p>
        </NavyCard>
      )}
    </NavyPage>
  );
}

function CloseBtn({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-sm font-semibold" aria-label="Fermer la fiche">
      <X className="w-4 h-4" aria-hidden="true" />
      Fermer
    </button>
  );
}

function PostSheet({ title, st, slot, onClose }: { title: string; st: ReturnType<typeof postStats>; slot: SurveySlot; onClose: () => void }) {
  const hours = Object.keys(st.byHour).map(Number).sort((a, b) => a - b);
  return (
    <NavyCard className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-lg font-bold truncate" data-testid="sheet-title">{title}</h3>
          <p className="text-xs text-navyay-charcoal/75">{SLOTS[slot].label}</p>
        </div>
        <CloseBtn onClose={onClose} />
      </div>
      {!st.n ? (
        <p className="text-sm" data-testid="sheet-empty">Aucun pointage sur ce créneau.</p>
      ) : (
        <>
          <BigFigures
            items={[
              { value: fr1(st.rate), label: 'bajajs par heure', testId: 'sheet-rate' },
              { value: fr1(st.mean), label: 'places libres (moyenne)', testId: 'sheet-mean' },
              { value: pct(st.fullShare), label: 'pleins', testId: 'sheet-full' },
            ]}
          />
          <ProbantPill probant={st.probant} label={st.probantLabel} />
          <div>
            <p className="text-sm font-bold mb-1">Passages par heure de la journée</p>
            <Bars values={hours.map((h) => st.byHour[h])} labels={hours.map((h) => `${h} h`)} ariaLabel="Histogramme des passages par heure" />
          </div>
          <p className="text-xs text-navyay-charcoal/75">
            {st.n} pointage{st.n > 1 ? 's' : ''} sur {fr1(st.hours)} h de relevé.
          </p>
        </>
      )}
    </NavyCard>
  );
}
