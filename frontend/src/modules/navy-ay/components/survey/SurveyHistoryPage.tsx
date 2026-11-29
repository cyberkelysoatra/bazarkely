/**
 * /navy/releve/historique (NAVY-CC-01): surveys from the most recent, and the CSV export
 * (one line per valid count, Madagascar date and time, cancelled counts left out):
 * downloaded in Chrome; in the NAVY ay Android app (no download in the WebView) copied to
 * the clipboard with a message.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCopy, Download, History, RefreshCw } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import { isNativeApp } from '../../services/nativeApp';
import { pendingCounts, syncSurvey, useSurvey } from '../../services/surveyService';
import { buildCsv, csvFileName, isValid, mgDate, mgHm } from '../../utils/surveyRules';
import { btnAccent, btnSecondary, NavyCard, NavyNotice, NavyPage, NavyPageTitle } from '../ui/NavyUi';
import { BackLink } from './SurveyUi';

export default function SurveyHistoryPage() {
  const userId = useAppStore((s) => s.user?.id) as string;
  const s = useSurvey();
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const inApp = isNativeApp();
  const { pending } = pendingCounts(s);

  useEffect(() => {
    void syncSurvey(userId);
  }, [userId]);

  const sessions = [...s.sessions].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const validTotal = s.counts.filter(isValid).length;

  const exportCsv = async () => {
    setMsg(null);
    const csv = buildCsv(s.counts, s.sessions, s.posts);
    const lines = csv.trim().split('\r\n').length - 1;
    if (inApp) {
      try {
        await navigator.clipboard.writeText(csv);
        setMsg({ tone: 'ok', text: `${lines} pointage${lines > 1 ? 's' : ''} copié${lines > 1 ? 's' : ''} dans le presse-papiers. Collez-les dans un message (WhatsApp, e-mail) pour l’analyse.` });
      } catch {
        setMsg({ tone: 'error', text: 'La copie a échoué. Ouvrez 1sakely.org dans Chrome pour télécharger le fichier.' });
      }
      return;
    }
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = csvFileName(Date.now());
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    setMsg({ tone: 'ok', text: `Fichier enregistré : ${a.download} (${lines} pointage${lines > 1 ? 's' : ''}).` });
  };

  return (
    <NavyPage>
      <BackLink />
      <NavyPageTitle icon={History} title="Historique et export" subtitle={`${sessions.length} relevé${sessions.length > 1 ? 's' : ''}, ${validTotal} pointage${validTotal > 1 ? 's' : ''} valides`} />

      <button type="button" className={`${btnAccent} w-full`} onClick={() => void exportCsv()} data-testid="export-csv">
        {inApp ? <ClipboardCopy className="w-5 h-5" aria-hidden="true" /> : <Download className="w-5 h-5" aria-hidden="true" />}
        {inApp ? 'Copier les données (CSV)' : 'Exporter en CSV'}
      </button>
      {msg && (
        <NavyNotice tone={msg.tone}>
          <span data-testid="export-msg">{msg.text}</span>
        </NavyNotice>
      )}
      {pending > 0 && (
        <NavyNotice>
          {pending} élément{pending > 1 ? 's' : ''} pas encore envoyé{pending > 1 ? 's' : ''} au serveur : l’export contient tout ce qui est sur ce téléphone.
        </NavyNotice>
      )}
      <button type="button" className={`${btnSecondary} w-full`} onClick={() => void syncSurvey(userId)} disabled={s.syncing}>
        <RefreshCw className={`w-4 h-4 ${s.syncing ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
        Actualiser
      </button>

      {!sessions.length && <p className="text-sm text-navyay-charcoal/80">Aucun relevé pour l’instant.</p>}
      <ul className="space-y-2" data-testid="history-list">
        {sessions.map((x) => {
          const counts = s.counts.filter((c) => c.sessionId === x.id);
          const n = counts.filter(isValid).length;
          const voided = counts.length - n;
          const post = s.posts.find((p) => p.id === x.postId);
          const waiting = x.sync === 'pending' || counts.some((c) => c.sync === 'pending');
          return (
            <li key={x.id}>
              <Link to={x.endedAt ? `/navy/releve/fin/${x.id}` : '/navy/releve/pointage'} className="block">
                <NavyCard className="p-3 hover:bg-navyay-yellow/10">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold truncate">{post?.name ?? 'Poste'}</span>
                    <span className="text-sm text-navyay-charcoal/80 whitespace-nowrap tabular-nums">
                      {n} passage{n > 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-sm text-navyay-charcoal/75">
                    {mgDate(x.startedAt)}, {mgHm(x.startedAt)} à {x.endedAt ? mgHm(x.endedAt) : 'en cours'}
                    {voided ? `, ${voided} annulé${voided > 1 ? 's' : ''}` : ''}
                    {waiting ? ', en attente d’envoi' : ''}
                  </p>
                  {x.note && <p className="text-sm text-navyay-charcoal/80 italic">{x.note}</p>}
                </NavyCard>
              </Link>
            </li>
          );
        })}
      </ul>
    </NavyPage>
  );
}
