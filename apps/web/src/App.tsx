import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatUsd } from '../../../packages/design-system/src/index.ts';
import { MAP_INTERSECTIONS, MAP_SCANS, NEXT_SCAN, WEEKS, scanAsOf, top3 } from './timeline.ts';
import { DEMO_LEADS, OUTCOME_LABEL, isMissed, telHref, type Lead, type LeadOutcome } from './leads.ts';
import { MonthlyReport } from './report.tsx';
import { EDGE, usePhoneKit } from './phone.ts';
import { buildGrowthFacts } from './growth-facts.ts';

/* The demo store (and its validators) loads only when someone decides, asks or exports.
   First paint uses a prebuilt Demo Data snapshot, which keeps the first download small. */
const demoStore = () => import('../../../packages/db/src/browser-demo.ts');
const demoSnapshot = () => import('./demo-snapshot.ts').then((m) => m.default);

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
interface Approval { id: string; title: string; proposedDiff: string; authorityLevel: string; dryRunNotes: string; status: string; estimatedSpendDeltaUsd?: number; locationId?: string; createdAt?: string; decidedBy?: string }
interface LedgerEntry {
  id: string; pillar: string; hypothesis: string; approvedBy: string; actor?: string; authorityLevel: string; diffSummary: string;
  verificationTest: string; verificationPassed: boolean; outcome: string; outcomeStatus: string; limitations: string; rollbackPlan: string; deployedAt: string;
}
interface GrowthRoomData {
  tenant: { id: string; name: string; tier: string; retainerMonthlyUsd: number; directMediaSpendMonthlyUsd: number };
  workspace: { mode: string; lockedBaselineAt: string | null; lockedBaselineReport: { runId: string; collectedAt: string; summary: { broken: string } } | null } | null;
  locations?: Array<{ id: string; name: string; monthlyJobCapacity: number }>;
  executive5Questions: {
    growth: string;
    spendSplit: { pimentoRetainerMonthlyUsd: number; directMediaSpendMonthlyUsd: number; adSpendMarkupPct: number };
    completedWorkCount: number;
    pendingDecisions: Approval[];
    roiAndPriorities: { calibratedContributionMonthlyUsd: number; backtestSummary: string; topPriority: string };
  };
  approvals?: Approval[];
  growthLedger: ReadonlyArray<LedgerEntry>;
  pulseIncidents: Array<{ id: string; category: string; severity: string; title: string; detail: string; status: string; cooldownUntil: string; detectedAt?: string }>;
  weeklyBriefs: Array<{ id: string; periodStart: string; periodEnd: string; executiveSummary: { growthHeadline: string; topPriorityNextWeek: string } }>;
  businessTwin: { observedCloseRatePct: number; observedAvgJobValueUsd: number; observedContributionMarginPct: number; calibratedForecast: { bookedIncrementalJobs: number; isCapacityCapped: boolean; modeledContributionProfitMonthly: number } };
  forecastBacktest: { periodsEvaluated: number; jobsMae: number; contributionMaeUsd: number; contributionMapePct: number; biasDirection: string; accuracyBandNote: string; periods?: Array<{ monthKey: string; modeledContributionUsd: number; actualContributionUsd: number }> };
  atlasLayers: Array<{ id: string; region: string; layerType: string; source: string; freshnessIso: string; resolution: string; coveragePct: number; gapDisclosure: string; cells: Array<{ cellId: string; label: string; value: number | null; unit: string; hasGap: boolean }> }>;
  experiments: { total: number; won: number; failed: number; allVisible: Array<{ id: string; title: string; hypothesis: string; baselineMetric: string; controlWindow: string; attributionLimits: string; status: string; verifiedResult: string }> };
  multiLocation: { locationCount: number; totalMonthlyJobCapacity: number; cannibalizationAlerts: Array<{ locationAName: string; locationBName: string; overlapMiles: number; severity: string; recommendation: string }> };
  serviceCatalog: Record<string, unknown> | null;
  enterpriseIncentivePreview: { eligible: boolean; reason: string; baseRetainerMonthlyUsd: number; outcomeIncentiveUsd: number; totalMonthlyFeeUsd: number };
  activeAutomationCount?: number;
  automationCatalog?: ReadonlyArray<AutomationItem>;
  layerCExclusions?: ReadonlyArray<{ actionType: string; title: string; riskReason: string }>;
}
const TIER_RANK: Record<string, number> = { foundation_sprint: 1, growth: 2, expansion: 3, enterprise: 3 };
const GATE_WORDS = (a: AutomationItem) => (a.authority === 'L2_PREPARE' ? 'Waits for your OK' : a.authority === 'CRM_NATIVE' ? 'Runs inside your own CRM' : a.authority === 'L0_OBSERVE' ? 'Watches only' : 'Internal only, never sent to customers');
interface AutomationItem { id: string; number: string; title: string; category: string; layer: string; authority: string; authorityBadge: string; tier: string; tierLabel: string; trigger: string; action: string; humanGate: string; outcome: string; hipaaSafeMode: boolean }
interface ChatMsg { who: 'you' | 'bot'; text: string; cites?: Array<{ id: string; label: string }>; unknowns?: string[]; flag?: string; ai?: boolean }
interface EdgeAnswer { status: string; answer?: string; reason?: string; citations?: Array<{ id: string; label?: string }>; unknowns?: string[]; scope?: string }
interface AskAnswer { question: string; answer: string; citedEvidenceIds: string[]; citedLedgerIds: string[]; unknownsDisclosed: string[]; routedToApproval: boolean; blockedByPolicy: boolean; policyReason?: string; sources?: Array<{ id: string; label: string }> }
export type { GrowthRoomData, LedgerEntry };

const TENANT_ID = 't_peachtree_hvac';
const OWNER = 'owner@peachtreecomfort.example';
const params = new URLSearchParams(location.search);
const API_BASE = (params.get('api') || '').replace(/\/$/, '');
const HEADERS = { 'x-actor-tenant': TENANT_ID, 'x-actor-role': 'owner', 'Content-Type': 'application/json' };
const STUDIO_URL = document.documentElement.dataset.studio || '../studio/';
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const BACKTEST_MONTHS = [
  { monthKey: '2026-10', label: 'Oct', modeled: 13750, actual: 13125 },
  { monthKey: '2026-11', label: 'Nov', modeled: 15000, actual: 14375 }
];

const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', opts);
const vt = (fn: () => void) => {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !reduceMotion) d.startViewTransition(() => flushSync(fn));
  else fn();
};
const rankBand = (r: number) => (r <= 3 ? 'top' : r <= 6 ? 'mid' : 'low');

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */
function useCount(target: number, ms = 1000) {
  const [v, setV] = useState(reduceMotion ? target : 0);
  useEffect(() => {
    if (reduceMotion) { setV(target); return; }
    let raf = 0; const t0 = performance.now(); const from = 0;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(from + (target - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function Grid({ grid, compare }: { grid: number[]; compare?: number[] }) {
  return (
    <div className="mgrid" role="img" aria-label={`Map pack grid: top 3 at ${top3(grid)} of 25 intersections`}>
      {grid.map((r, i) => {
        const moved = compare ? compare[i] - r : 0;
        return (
          <span key={i} className={`mcell mcell--${rankBand(r)} ${i === 12 ? 'is-hq' : ''}`} style={{ ['--i' as string]: i }} title={`${MAP_INTERSECTIONS[i]}: #${r}`}>
            <b>{r}</b>
            {moved > 0 && <small>+{moved}</small>}
          </span>
        );
      })}
    </div>
  );
}

function Spark({ upto }: { upto: number }) {
  const W = 640; const H = 150; const pad = 18;
  const vals = WEEKS.map((w) => (w.trackedCalls === null ? null : (w.trackedCalls || 0) + (w.trackedForms || 0)));
  const max = Math.max(...vals.map((v) => v ?? 0), 1);
  const x = (i: number) => pad + (i * (W - pad * 2)) / (WEEKS.length - 1);
  const y = (v: number) => H - pad - (v / max) * (H - pad * 2);
  const pts = vals.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter(Boolean) as Array<readonly [number, number]>;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]} ${H - pad} L${pts[0][0]} ${H - pad} Z` : '';
  const events = [
    { date: '2026-09-18', label: 'Mobile fix + tracking' },
    { date: '2026-10-04', label: 'Listings synced' },
    { date: MAP_SCANS[1].date, label: 'Re-scan' }
  ];
  const xOf = (iso: string) => { const t = new Date(iso).getTime(); const a = new Date(WEEKS[0].weekOf).getTime(); const b = new Date(WEEKS[WEEKS.length - 1].weekOf).getTime(); return pad + ((t - a) / (b - a)) * (W - pad * 2); };
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Tracked calls and forms per week">
      <defs><linearGradient id="sparkG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5aa36d" stopOpacity=".45" /><stop offset="1" stopColor="#5aa36d" stopOpacity="0" /></linearGradient></defs>
      <rect x={pad} y={pad} width={Math.max(0, x(1) - pad - 6)} height={H - pad * 2} className="spark__dark" />
      <text x={pad + 4} y={H / 2} className="spark__darklbl">not measured</text>
      {area && <path d={area} fill="url(#sparkG)" />}
      {line && <path d={line} className="spark__line" />}
      {events.map((e, i) => (
        <g key={e.date} className="spark__ev"><line x1={xOf(e.date)} x2={xOf(e.date)} y1={pad} y2={H - pad} /><text x={xOf(e.date) + 4} y={pad + 10 + (i % 2) * 13}>{e.label}</text></g>
      ))}
      <line x1={x(upto)} x2={x(upto)} y1={pad - 6} y2={H - pad} className="spark__cursor" />
      {vals[upto] !== null && <circle cx={x(upto)} cy={y(vals[upto] as number)} r="6" className="spark__dot" />}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */
export function App() {
  const [data, setData] = useState<GrowthRoomData | null>(null);
  const [isStaticDemo, setIsStaticDemo] = useState(true);
  const [week, setWeek] = useState(WEEKS.length - 1);
  const [playing, setPlaying] = useState(false);
  const [toast, setToast] = useState('');
  const [openReceipt, setOpenReceipt] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [leadFilter, setLeadFilter] = useState<'all' | 'call' | 'form' | 'reply'>('all');
  const [leadMarks, setLeadMarks] = useState<Record<string, LeadOutcome>>(() => { try { return JSON.parse(localStorage.getItem('pw-gr-leads') || '{}'); } catch { return {}; } });
  const [autoFilter, setAutoFilter] = useState('all');
  const [reportOpen, setReportOpen] = useState(() => params.get('report') === '1');
  const [q, setQ] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragRef = useRef<{ x: number } | null>(null);
  const welcomeBiz = (params.get('biz') || '').trim().slice(0, 80);
  const fromStudio = params.get('from');

  const flash = (msg: string) => { setToast(msg); window.clearTimeout((flash as unknown as { t?: number }).t); (flash as unknown as { t?: number }).t = window.setTimeout(() => setToast(''), 2800); };
  const phone = usePhoneKit({ tenantId: TENANT_ID, flash });

  const storeLoaded = useRef(false);
  const loadOverview = async () => {
    if (API_BASE) {
      try {
        const res = await fetch(`${API_BASE}/api/growth-room/${TENANT_ID}/overview`, { headers: HEADERS });
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) throw new Error('unavailable');
        setData((await res.json()) as GrowthRoomData);
        setIsStaticDemo(false);
        return;
      } catch { /* fall back to labeled demo */ }
    }
    const store = storeLoaded.current ? await demoStore() : null;
    setData((store ? store.getBrowserGrowthRoomOverview(TENANT_ID) : await demoSnapshot()) as unknown as GrowthRoomData);
    setIsStaticDemo(true);
  };
  useEffect(() => { loadOverview(); }, []);

  /* Time machine autoplay */
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setWeek((w) => { if (w >= WEEKS.length - 1) { setPlaying(false); return w; } return w + 1; });
    }, 650);
    return () => window.clearInterval(t);
  }, [playing]);

  const needsReply = DEMO_LEADS.filter((l) => (leadMarks[l.id] || l.outcome) === 'new').length;
  const markLead = (id: string, outcome: LeadOutcome) => {
    setLeadMarks((m) => { const next = { ...m, [id]: outcome }; try { localStorage.setItem('pw-gr-leads', JSON.stringify(next)); } catch { /* ignore */ } return next; });
    flash(outcome === 'booked' ? 'Marked booked. It counts toward this month\'s results.' : `Marked ${OUTCOME_LABEL[outcome].toLowerCase()}.`);
  };
  const pending = useMemo(() => (data ? (data.approvals || data.executive5Questions.pendingDecisions).filter((a) => a.status === 'pending') : []), [data]);
  const baseline = MAP_SCANS[0];
  const latest = MAP_SCANS[MAP_SCANS.length - 1];
  const wk = WEEKS[week];
  const scan = scanAsOf(wk.weekOf);
  const lastWk = WEEKS[WEEKS.length - 1];
  const leadsNow = (lastWk.trackedCalls || 0) + (lastWk.trackedForms || 0);
  const top3Now = useCount(top3(latest.grid));
  const leadsCount = useCount(leadsNow);

  const decide = async (a: Approval, decision: 'approved' | 'rejected') => {
    if (isStaticDemo) {
      const { getBrowserDemoStore } = await demoStore();
      storeLoaded.current = true;
      getBrowserDemoStore().decideApproval({ actorTenantId: TENANT_ID, role: 'owner' }, TENANT_ID, a.id, decision, OWNER);
    } else {
      await fetch(`${API_BASE}/api/growth-room/${TENANT_ID}/approvals/${a.id}/decide`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ decision, decidedBy: OWNER }) });
    }
    vt(() => { setDrag(0); });
    await loadOverview();
    flash(decision === 'approved' ? `Approved. "${a.title.slice(0, 48)}..." is queued with its rollback plan.` : 'Rejected. Nothing changes, and the decision is logged.');
  };

  /* AI answers from the account records, on the edge Worker. Returns null to fall back to the
     built-in answers: no edge, AI switched off, daily budget reached, or the service is busy. */
  const askEdge = async (question: string): Promise<ChatMsg | null> => {
    if (!data) return null;
    const history: Array<{ q: string; a: string }> = [];
    chat.forEach((m, i) => { const next = chat[i + 1]; if (m.who === 'you' && next?.who === 'bot') history.push({ q: m.text, a: next.text }); });
    try {
      const res = await fetch(`${EDGE}/api/growth-ask`, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, facts: buildGrowthFacts(data, { isDemo: isStaticDemo, backtest: BACKTEST_MONTHS, leadMarks }), history: history.slice(-4) }),
        signal: AbortSignal.timeout(30_000)
      });
      const body = (await res.json()) as EdgeAnswer;
      if (body.status === 'declined') return { who: 'bot', text: body.reason || "That one is outside what your records can answer.", ai: true };
      if (!res.ok || body.status !== 'ok' || !body.answer) return null;
      return {
        who: 'bot',
        text: body.answer,
        ai: true,
        cites: (body.citations || []).map((c) => ({ id: c.id, label: c.label || c.id })),
        unknowns: body.scope === 'needs_human' ? [] : body.unknowns,
        flag: body.scope === 'needs_human' ? 'Read-only: I never change anything myself. Changes come to you in Decide.' : undefined
      };
    } catch {
      return null;
    }
  };

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text) return;
    setQ('');
    setChat((c) => [...c, { who: 'you', text }]);
    let reply: AskAnswer;
    setThinking(true);
    try {
      if (isStaticDemo) {
        const { runBrowserAskPimento } = await demoStore();
        storeLoaded.current = true;
        reply = runBrowserAskPimento(TENANT_ID, text) as AskAnswer;
        // Safety rules run on the device first: blocked prompts and change requests are answered here
        // and never reach the AI.
        const ai = EDGE && data && !reply.blockedByPolicy && !reply.routedToApproval ? await askEdge(text) : null;
        if (ai) { setThinking(false); setChat((c) => [...c, ai]); return; }
      } else {
        reply = (await (await fetch(`${API_BASE}/api/growth-room/${TENANT_ID}/ask`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ question: text }) })).json()) as AskAnswer;
      }
    } catch {
      setThinking(false);
      setChat((c) => [...c, { who: 'bot', text: "I couldn't reach your account just now, so I won't guess. Try again in a moment." }]);
      return;
    }
    setThinking(false);
    const labels = new Map((reply.sources || []).map((x) => [x.id, x.label]));
    const answerIsAboutGaps = reply.citedLedgerIds.length === 0 && /gap/i.test(reply.answer);
    setChat((c) => [...c, {
      who: 'bot',
      text: reply.answer,
      cites: [...(reply.citedLedgerIds || []), ...(reply.citedEvidenceIds || [])].map((id) => ({ id, label: labels.get(id) || id })),
      unknowns: answerIsAboutGaps || reply.blockedByPolicy ? [] : reply.unknownsDisclosed,
      flag: reply.blockedByPolicy ? 'Blocked for safety. Nothing was looked up.' : reply.routedToApproval ? 'Read-only: I never change anything myself.' : undefined
    }]);
  };

  const voice = () => {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!SR) { flash('Voice input is not supported in this browser.'); return; }
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev) => { const t = ev.results[0][0].transcript; ask(t); };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  };

  const briefText = () => {
    if (!data) return '';
    const b = data.weeklyBriefs[data.weeklyBriefs.length - 1];
    return [
      `Here is your week at ${data.tenant.name}.`,
      isStaticDemo ? 'This is a sample account, so these are demo numbers.' : '',
      `${data.growthLedger.length} changes are live and verified.`,
      `On the map, you are now in the top three at ${top3(latest.grid)} of 25 intersections, up from ${top3(baseline.grid)} at the locked baseline.`,
      `Last week brought ${lastWk.trackedCalls} tracked calls and ${lastWk.trackedForms} tracked form requests. Before September 18, none of these were being counted at all.`,
      pending.length ? `${pending.length} decisions are waiting for you. ${b?.executiveSummary.topPriorityNextWeek || ''}` : 'Nothing is waiting on you this week.',
      'Everything is in your Growth Room, and you can export all of it at any time.'
    ].filter(Boolean).join(' ');
  };
  const listen = () => {
    if (!('speechSynthesis' in window)) { flash('Audio is not supported in this browser.'); return; }
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(briefText());
    u.rate = 1.02;
    u.onend = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.speak(u);
  };

  const handleExport = async () => {
    const payload = isStaticDemo
      ? (await demoStore()).getBrowserDemoStore().exportClientData({ actorTenantId: TENANT_ID, role: 'owner' }, TENANT_ID)
      : await (await fetch(`${API_BASE}/api/growth-room/${TENANT_ID}/export`, { headers: HEADERS })).json();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${TENANT_ID}-pimento-export.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    flash(`Exported everything: ${payload.growthLedger?.length ?? 0} ledger entries, the locked baseline, reports and catalog.`);
  };

  const [refName, setRefName] = useState('');
  const referral = async () => {
    const name = refName.trim();
    const url = new URL(STUDIO_URL, location.href);
    url.searchParams.set('from', 'referral');
    if (name) url.searchParams.set('biz', name);
    const text = `I use Pimento Works for our local marketing. They put together a free private checkup${name ? ` for ${name}` : ''}, worth a look:`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) { try { await nav.share({ title: 'A private market checkup', text, url: url.toString() }); return; } catch { return; } }
    try { await navigator.clipboard.writeText(`${text} ${url}`); flash('Invite link copied. Thank you.'); } catch { flash(url.toString()); }
  };

  if (!data) return <div className="boot"><span className="boot__dot" />Opening your Growth Room</div>;

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const spendTotal = data.tenant.retainerMonthlyUsd + data.tenant.directMediaSpendMonthlyUsd;
  const brief = data.weeklyBriefs[data.weeklyBriefs.length - 1];
  const card = pending[0];
  const leads = DEMO_LEADS.map((l) => ({ ...l, outcome: leadMarks[l.id] || l.outcome }));
  const shown = leads.filter((l) => leadFilter === 'all' || (leadFilter === 'reply' ? l.outcome === 'new' : l.kind === leadFilter));
  const booked = leads.filter((l) => l.outcome === 'booked').length;
  const missed = leads.filter((l) => isMissed(l) && l.outcome === 'new').length;
  const exps = data.experiments.allVisible;
  const tierRank = TIER_RANK[data.tenant.tier] || 0;
  const autos = (data.automationCatalog || []).map((a) => ({ ...a, on: TIER_RANK[a.tier] <= tierRank }));
  const autoCats = [...new Set(autos.map((a) => a.category))];
  const autoCat = autoFilter; const setAutoCat = setAutoFilter;
  const maxBar = Math.max(...BACKTEST_MONTHS.map((m) => Math.max(m.modeled, m.actual))) * 1.1;

  const onDown = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button')) return; dragRef.current = { x: e.clientX }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: React.PointerEvent) => { if (dragRef.current) setDrag(e.clientX - dragRef.current.x); };
  const onUp = () => {
    if (!dragRef.current || !card) return;
    dragRef.current = null;
    if (drag > 120) decide(card, 'approved');
    else if (drag < -120) decide(card, 'rejected');
    else setDrag(0);
  };

  return (
    <>
      <header className="top">
        <a className="brand" href="../" aria-label="Pimento Works home">
          <svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#e25944" d="M50 94C27 77 6 62 6 39 6 23 18 13 31 13c8 0 14 3 19 9 5-6 11-10 20-10 14 0 24 11 24 26 0 23-21 39-44 56z" /><path fill="none" stroke="#6f9c62" strokeWidth="8" strokeLinecap="round" d="M50 27C47 13 53 6 64 3" /></svg>
          <span>pimento works<i>.</i></span>
        </a>
        <div className="top__mid">
          <span className="pill">{data.tenant.name}</span>
          <span className={`pill ${isStaticDemo ? 'pill--demo' : 'pill--live'}`}>{isStaticDemo ? 'Demo Data' : 'Live account'}</span>
        </div>
        <nav className="top__nav" aria-label="Growth Room">
          <a href="#decide">Decide{pending.length ? <b className="badge-n">{pending.length}</b> : null}</a>
          <a href="#leads">Leads{needsReply ? <b className="badge-n badge-n--quiet">{needsReply}</b> : null}</a>
          <a href="#machine" className="hide-sm">Results</a>
          <a href="#receipts" className="hide-sm">Receipts</a>
          <a href="#ask" className="hide-sm">Ask</a>
          <button type="button" className="chip" onClick={listen} aria-pressed={speaking} aria-label={speaking ? 'Stop' : 'Listen to this week'}>{speaking ? 'Stop' : <>&#9654;<span className="hide-sm"> Listen to this week</span></>}</button>
          <button type="button" className="chip chip--gold" onClick={() => setReportOpen(true)}><span className="hide-sm">Monthly report (PDF)</span><span className="show-sm">PDF</span></button>
        </nav>
      </header>

      {welcomeBiz && fromStudio && (
        <div className="welcome" role="note">
          <b>{fromStudio === 'claim' ? `Thanks, ${welcomeBiz}.` : `Hi ${welcomeBiz}.`}</b> This is a sample client's Growth Room. Yours opens on day one with your own checkup locked in as the baseline, so every result is measured against where you started.
        </div>
      )}

      <main className="wrap">
        {/* ============ HERO ============ */}
        <section className="hero" aria-labelledby="heroTitle">
          <p className="kicker mono">{greet}, {data.tenant.name.split(' ')[0]} · Week of {fmtDate(lastWk.weekOf)}</p>
          <h1 id="heroTitle">Here is what your money did.</h1>
          <div className="big3">
            <article className="b3">
              <span className="mono">Map top 3</span>
              <strong>{Math.round(top3Now)}<small>/25</small></strong>
              <p>Up from <b>{top3(baseline.grid)}</b> at the locked baseline on {fmtDate(baseline.date)}.</p>
            </article>
            <article className="b3">
              <span className="mono">Tracked leads last week</span>
              <strong>{Math.round(leadsCount)}</strong>
              <p>{lastWk.trackedCalls} calls and {lastWk.trackedForms} forms. Before Sep 18, <b>none were counted</b>.</p>
            </article>
            <article className="b3">
              <span className="mono">Verified changes live</span>
              <strong>{data.growthLedger.length}</strong>
              <p>Each with a test that passed and a one-click rollback plan.</p>
            </article>
          </div>
          {pending.length > 0 && (
            <a className="nudge" href="#decide"><span className="nudge__dot" />{pending.length} decision{pending.length > 1 ? 's' : ''} need you. About a minute.<span aria-hidden="true">&rarr;</span></a>
          )}
        </section>

        {/* ============ DECIDE ============ */}
        <section className="sec" id="decide" aria-labelledby="decideTitle">
          <header className="sec__head">
            <p className="kicker mono">01 · Your call</p>
            <h2 id="decideTitle">{pending.length ? 'Nothing goes live without you.' : 'You are all caught up.'}</h2>
            <p>Every change is dry-run checked first. Swipe right to approve, left to reject, or use the buttons.</p>
          </header>
          {card ? (
            <div className="deck">
              {pending.slice(1, 3).reverse().map((a, i) => <div key={a.id} className="deck__ghost" style={{ ['--n' as string]: pending.length - 1 - i }} aria-hidden="true" />)}
              <article
                className={`dcard ${drag > 60 ? 'is-yes' : drag < -60 ? 'is-no' : ''}`}
                style={{ transform: `translateX(${drag}px) rotate(${drag / 22}deg)`, viewTransitionName: 'dcard' } as React.CSSProperties}
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                aria-label={card.title}
              >
                <div className="dcard__stamp dcard__stamp--yes" aria-hidden="true">Approve</div>
                <div className="dcard__stamp dcard__stamp--no" aria-hidden="true">Reject</div>
                <span className="mono dcard__lvl">{card.authorityLevel.replace('_', ' ')} · {card.estimatedSpendDeltaUsd ? `${formatUsd(card.estimatedSpendDeltaUsd)} spend change` : '$0 spend change'}</span>
                <h3>{card.title}</h3>
                <div className="diff"><span className="mono">What changes</span><code>{card.proposedDiff}</code></div>
                <ul className="checks">
                  <li>Dry run passed: {card.dryRunNotes}</li>
                  <li>Rollback plan stored before anything ships</li>
                  <li>Logged to your Growth Ledger either way</li>
                </ul>
                <div className="dcard__btns">
                  <button type="button" className="btn btn--ghost" onClick={() => decide(card, 'rejected')}>Reject</button>
                  <button type="button" className="btn btn--go" onClick={() => decide(card, 'approved')}>Approve</button>
                </div>
              </article>
            </div>
          ) : (
            <div className="caught"><span className="caught__check">&#10003;</span><p>No decisions waiting. We will ping you when the next change is ready for review.</p></div>
          )}
          <div className="keep" aria-label="On your phone">
            <div className="keep__row">
              <span className="keep__icon" aria-hidden="true">&#128276;</span>
              <div><b>Get a buzz when a decision is waiting</b><p>One alert per decision, nothing else. No sales messages.</p></div>
              <button type="button" className={`btn ${phone.alerts === 'on' || phone.alerts === 'sample' ? 'btn--ghost' : 'btn--go'}`} onClick={phone.toggleAlerts} disabled={phone.alerts === 'blocked'} aria-pressed={phone.alerts === 'on' || phone.alerts === 'sample'}>
                {phone.alerts === 'on' ? 'Alerts on' : phone.alerts === 'sample' ? 'Sample on' : phone.alerts === 'blocked' ? 'Blocked in browser' : 'Turn on alerts'}
              </button>
            </div>
            {!phone.installed && (
              <div className="keep__row">
                <span className="keep__icon" aria-hidden="true">&#128241;</span>
                <div><b>Put the Growth Room on your home screen</b><p>{phone.ios ? 'In Safari, tap Share, then Add to Home Screen. Opens like an app.' : 'Opens like an app, straight to your decisions.'}</p></div>
                <button type="button" className="btn btn--ghost" onClick={phone.install}>{phone.canInstall ? 'Add to home screen' : 'How to add it'}</button>
              </div>
            )}
          </div>
        </section>

        {/* ============ LEADS ============ */}
        <section className="sec" id="leads" aria-labelledby="leadsTitle">
          <header className="sec__head">
            <p className="kicker mono">02 · Lead inbox</p>
            <h2 id="leadsTitle">Every call and form, as it came in.</h2>
            <p>Week of {fmtDate(lastWk.weekOf)}: {leads.length} leads, {booked} booked so far{missed ? `, ${missed} missed call${missed > 1 ? 's' : ''} to return` : ''}. Calls come in through your tracking lines; nothing is answered or texted by a bot.</p>
            <a className="btn btn--sm" href="../callback-desk/">Open callback desk</a>
          </header>
          {isStaticDemo ? (
            <>
              <div className="lfilter" role="tablist" aria-label="Show">
                {([['all', `All ${leads.length}`], ['call', `Calls ${leads.filter((l) => l.kind === 'call').length}`], ['form', `Forms ${leads.filter((l) => l.kind === 'form').length}`], ['reply', `Needs a reply ${needsReply}`]] as const).map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={leadFilter === k} className={`chip ${leadFilter === k ? 'is-on' : ''}`} onClick={() => setLeadFilter(k)}>{label}</button>
                ))}
              </div>
              <ol className="inbox">
                {shown.map((l: Lead) => (
                  <li key={l.id} className={`lead lead--${l.kind} ${isMissed(l) ? 'is-missed' : ''} lead--${l.outcome}`}>
                    <span className="lead__ico" aria-hidden="true">{l.kind === 'call' ? '\u260E' : '\u2709'}</span>
                    <div className="lead__main">
                      <p className="lead__top"><b>{l.who}</b><span>{l.service}</span></p>
                      {l.kind === 'form' ? <p className="lead__msg">"{l.message}"</p> : <p className="lead__msg">{isMissed(l) ? 'Missed call. No voicemail left.' : `Talked ${Math.floor((l.durationSec || 0) / 60)}m ${String((l.durationSec || 0) % 60).padStart(2, '0')}s`}</p>}
                      <p className="mono lead__meta">{new Date(l.at).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} · {l.source} · {l.location}</p>
                    </div>
                    <div className="lead__act">
                      {l.outcome === 'new'
                        ? <a className="btn btn--go btn--sm" href={telHref(l.phone)}>Call back</a>
                        : <span className={`lpill lpill--${l.outcome}`}>{OUTCOME_LABEL[l.outcome]}</span>}
                      <label className="sr-only" htmlFor={`o-${l.id}`}>Outcome for {l.who}</label>
                      <select id={`o-${l.id}`} value={l.outcome} onChange={(e) => markLead(l.id, e.target.value as LeadOutcome)}>
                        {(Object.keys(OUTCOME_LABEL) as LeadOutcome[]).map((o) => <option key={o} value={o}>{OUTCOME_LABEL[o]}</option>)}
                      </select>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mono muted small">Demo Data: fictional callers, 555-01xx numbers. Marks you make stay in this browser only.</p>
            </>
          ) : (
            <div className="caught"><p>Your lead inbox fills in once your call-tracking lines and website forms are connected. Until then, nothing is shown rather than guessed.</p></div>
          )}
        </section>

        {/* ============ TIME MACHINE ============ */}
        <section className="sec" id="machine" aria-labelledby="machineTitle">
          <header className="sec__head">
            <p className="kicker mono">03 · Time machine</p>
            <h2 id="machineTitle">Drag through your last {WEEKS.length} weeks.</h2>
            <p>Every number is tied to a date. The map only changes on real scan days; nothing is filled in between.</p>
          </header>
          <div className="tm">
            <div className="tm__map">
              <div className="tm__maphead"><span className="mono">{scan.label} · {fmtDate(scan.date)}</span><b>{top3(scan.grid)}/25 in top 3</b></div>
              <Grid grid={scan.grid} compare={scan.id === baseline.id ? undefined : baseline.grid} />
              <p className="mono muted tm__next">Next re-scan scheduled {fmtDate(NEXT_SCAN)}</p>
            </div>
            <div className="tm__side">
              <div className="tm__stats">
                <div className="st"><span className="mono">Tracked calls</span><strong>{wk.trackedCalls ?? 'Not measured'}</strong></div>
                <div className="st"><span className="mono">Tracked forms</span><strong>{wk.trackedForms ?? 'Not measured'}</strong></div>
                <div className={`st ${wk.mobileLcpSec > 2.5 ? 'st--bad' : 'st--good'}`}><span className="mono">Mobile load</span><strong>{wk.mobileLcpSec}s</strong></div>
                <div className={`st ${wk.napConflicts ? 'st--bad' : 'st--good'}`}><span className="mono">Listing conflicts</span><strong>{wk.napConflicts}</strong></div>
              </div>
              <Spark upto={week} />
              <div className="tm__scrub">
                <button type="button" className="play" onClick={() => { if (week >= WEEKS.length - 1) setWeek(0); setPlaying((p) => !p); }} aria-label={playing ? 'Pause' : 'Play the last weeks'}>{playing ? '❚❚' : '▶'}</button>
                <input type="range" min={0} max={WEEKS.length - 1} value={week} onChange={(e) => { setPlaying(false); setWeek(+e.target.value); }} aria-label="Week" aria-valuetext={`Week of ${fmtDate(wk.weekOf)}`} />
                <span className="mono">Week of {fmtDate(wk.weekOf)}</span>
              </div>
              <ol className="tm__events">
                {data.growthLedger.map((l) => (
                  <li key={l.id} className={new Date(l.deployedAt) <= new Date(new Date(wk.weekOf).getTime() + 6 * 86400000) ? 'is-past' : ''}>
                    <span className="mono">{fmtDate(l.deployedAt)}</span>{l.diffSummary.split(';')[0].split(',')[0]}
                  </li>
                ))}
                <li className={new Date(MAP_SCANS[1].date) <= new Date(new Date(wk.weekOf).getTime() + 6 * 86400000) ? 'is-past' : ''}><span className="mono">{fmtDate(MAP_SCANS[1].date)}</span>Map re-scan: {top3(MAP_SCANS[1].grid)}/25 in top 3</li>
              </ol>
            </div>
          </div>
        </section>

        {/* ============ MONEY ============ */}
        <section className="sec" id="money" aria-labelledby="moneyTitle">
          <header className="sec__head">
            <p className="kicker mono">04 · Follow the money</p>
            <h2 id="moneyTitle">What went in. What came back.</h2>
            <p>Your ad money goes straight to Google and Meta. We never touch it, mark it up, or blend it into our fee.</p>
          </header>
          <div className="money">
            <div className="split">
              <div className="split__bar" role="img" aria-label={`Monthly spend: retainer ${formatUsd(data.tenant.retainerMonthlyUsd)}, media ${formatUsd(data.tenant.directMediaSpendMonthlyUsd)}`}>
                <i style={{ flex: data.tenant.retainerMonthlyUsd }}><span>Pimento fee {formatUsd(data.tenant.retainerMonthlyUsd)}</span></i>
                <i style={{ flex: data.tenant.directMediaSpendMonthlyUsd }}><span>Ads, paid direct {formatUsd(data.tenant.directMediaSpendMonthlyUsd)}</span></i>
              </div>
              <p className="mono muted">{formatUsd(spendTotal)}/mo total · 0% markup on media · you own every ad account</p>
            </div>
            <div className="bars">
              {BACKTEST_MONTHS.map((m) => (
                <div className="bars__m" key={m.monthKey}>
                  <div className="bars__cols">
                    <span className="bar bar--model" style={{ ['--h' as string]: `${(m.modeled / maxBar) * 100}%` }}><em>{formatUsd(m.modeled)}</em></span>
                    <span className="bar bar--actual" style={{ ['--h' as string]: `${(m.actual / maxBar) * 100}%` }}><em>{formatUsd(m.actual)}</em></span>
                  </div>
                  <b>{m.label}</b>
                </div>
              ))}
              <div className="bars__legend mono"><span><i className="lg lg--model" />We forecast</span><span><i className="lg lg--actual" />Verified in your CRM</span></div>
            </div>
            <div className="honest">
              <h3>How close were our forecasts?</h3>
              <p className="honest__big">{data.forecastBacktest.contributionMapePct.toFixed(1)}%<small> average miss</small></p>
              <p>{data.forecastBacktest.accuracyBandNote}</p>
              <p className="muted">Calibrated from your CRM: {data.businessTwin.observedCloseRatePct.toFixed(0)}% close rate, {formatUsd(data.businessTwin.observedAvgJobValueUsd)} average job, {data.businessTwin.observedContributionMarginPct.toFixed(0)}% margin. Patient and customer details are stripped before anything is read.</p>
            </div>
          </div>
        </section>

        {/* ============ RECEIPTS ============ */}
        <section className="sec" id="receipts" aria-labelledby="recTitle">
          <header className="sec__head">
            <p className="kicker mono">05 · Receipts</p>
            <h2 id="recTitle">Every change, with proof.</h2>
            <p>Append-only. Nothing here can be edited or deleted, by us or anyone else.</p>
          </header>
          <div className="receipts">
            {[...data.growthLedger].reverse().map((l) => {
              const open = openReceipt === l.id;
              return (
                <article key={l.id} className={`rc ${open ? 'is-open' : ''}`}>
                  <button type="button" className="rc__head" onClick={() => vt(() => setOpenReceipt(open ? null : l.id))} aria-expanded={open}>
                    <span className="mono">{fmtDate(l.deployedAt, { month: 'short', day: 'numeric', year: 'numeric' })} · {l.id} · {l.pillar.toUpperCase()}</span>
                    <strong>{l.diffSummary}</strong>
                    <span className="rc__pass">{l.verificationPassed ? '✓ Check passed' : 'Check failed'}</span>
                  </button>
                  <div className="rc__outcome"><span className="mono">Outcome · {l.outcomeStatus === 'demo' ? 'Demo Data' : l.outcomeStatus}</span><p>{l.outcome}</p></div>
                  {open && (
                    <dl className="rc__body">
                      <dt>Why</dt><dd>{l.hypothesis}</dd>
                      <dt>Checked by</dt><dd>{l.verificationTest}</dd>
                      <dt>Approved</dt><dd>{l.approvedBy} · {l.authorityLevel.replace('_', ' ')}</dd>
                      <dt>Limits</dt><dd>{l.limitations}</dd>
                      <dt>Undo</dt><dd>{l.rollbackPlan}</dd>
                    </dl>
                  )}
                  <div className="rc__tear" aria-hidden="true" />
                </article>
              );
            })}
          </div>
        </section>

        {/* ============ EXPERIMENTS + PULSE ============ */}
        <section className="sec sec--split" aria-label="Experiments and alerts">
          <div>
            <header className="sec__head">
              <p className="kicker mono">06 · Experiments</p>
              <h2>We keep the losers visible.</h2>
              <p>{data.experiments.won} won, {data.experiments.failed} failed. Failed tests stay here so nobody pays for the same mistake twice.</p>
            </header>
            <div className="exps">
              {exps.map((x) => (
                <article key={x.id} className={`ex ex--${x.status}`}>
                  <span className="ex__tag mono">{x.status === 'won' ? 'Won' : x.status === 'failed' ? 'Failed, rolled back' : x.status}</span>
                  <h3>{x.title}</h3>
                  <p>{x.verifiedResult}</p>
                  <p className="muted small">Baseline: {x.baselineMetric}. Window: {x.controlWindow}. Caveat: {x.attributionLimits}</p>
                </article>
              ))}
            </div>
          </div>
          <div>
            <header className="sec__head">
              <p className="kicker mono">07 · Pulse</p>
              <h2>We watch so you don't have to.</h2>
              <p>Uptime, tracking tags, profile edits and reviews, checked around the clock.</p>
            </header>
            <div className="pulse">
              {data.pulseIncidents.map((p) => (
                <article key={p.id} className={`pi pi--${p.severity}`}>
                  <span className="pi__dot" aria-hidden="true" />
                  <div><h3>{p.title}</h3><p>{p.detail}</p><span className="mono muted">{p.status} · quiet until {fmtDate(p.cooldownUntil, { month: 'short', day: 'numeric', hour: 'numeric' })}</span></div>
                </article>
              ))}
              {['Website uptime', 'Call and form tags firing', 'Profile edits by others'].map((t) => (
                <article key={t} className="pi pi--ok"><span className="pi__dot" aria-hidden="true" /><div><h3>{t}</h3><p className="muted">All clear</p></div></article>
              ))}
            </div>
          </div>
        </section>

        {/* ============ ASK ============ */}
        <section className="sec" id="ask" aria-labelledby="askTitle">
          <header className="sec__head">
            <p className="kicker mono">08 · Ask Pimento</p>
            <h2 id="askTitle">Ask about your account. Get receipts.</h2>
            <p>Plain answers from your own records, with the receipts they came from. It can read, never change; anything you want changed comes back to you as a decision.</p>
          </header>
          <div className="askbox">
            <div className="log" aria-live="polite">
              {chat.length === 0 && <p className="muted">Try one of these, or ask out loud.</p>}
              {chat.map((m, i) => (
                <div key={i} className={`msg msg--${m.who}`}>
                  {m.ai && <span className="msg__ai mono">AI answer · only from your records</span>}
                  <p>{m.text}</p>
                  {m.cites && m.cites.length > 0 && <div className="cites"><span className="mono">Based on</span>{m.cites.map((c) => <a key={c.id} href="#receipts" className="cite" title={c.id}>{c.label}</a>)}</div>}
                  {m.unknowns && m.unknowns.length > 0 && <p className="unk">Not measured yet: {m.unknowns.join('; ')}.</p>}
                  {m.flag && <p className="flag">{m.flag}</p>}
                </div>
              ))}
              {thinking && <div className="msg msg--thinking"><p>Looking through your receipts...</p></div>}
            </div>
            <div className="chips">
              {['What changed on our website?', 'Why did map coverage improve?', 'What is still unavailable?', 'Increase budget on our AC repair ads'].map((s) => <button type="button" key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}
            </div>
            <form className="askf" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
              <label className="sr-only" htmlFor="askq">Question</label>
              <input id="askq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="What did we change in October?" autoComplete="off" />
              <button type="button" className={`mic ${listening ? 'is-on' : ''}`} onClick={voice} aria-label="Ask with your voice">&#127908;</button>
              <button type="submit" className="btn btn--go">Ask</button>
            </form>
          </div>
        </section>

        {/* ============ GROW: ATLAS, LOCATIONS, CATALOG ============ */}
        <section className="sec" aria-labelledby="atlasTitle">
          <header className="sec__head">
            <p className="kicker mono">09 · Where to grow next</p>
            <h2 id="atlasTitle">Demand, profit, and the gaps we admit.</h2>
          </header>
          <div className="atlas">
            {data.atlasLayers.map((layer) => {
              const max = Math.max(...layer.cells.map((c) => c.value ?? 0), 1);
              return (
                <article key={layer.id} className="al">
                  <header><h3>{layer.layerType === 'search_demand' ? 'Search demand' : 'Profit per job'}</h3><span className="mono muted">{layer.coveragePct}% coverage · {layer.source}</span></header>
                  {layer.cells.map((c) => (
                    <div key={c.cellId} className={`al__row ${c.hasGap ? 'is-gap' : ''}`}>
                      <span>{c.label}</span>
                      <i style={{ ['--w' as string]: c.value === null ? '0%' : `${(c.value / max) * 100}%` }} />
                      <b>{c.value === null ? 'Gap' : c.unit.startsWith('avg') ? formatUsd(c.value) : c.value.toLocaleString()}</b>
                    </div>
                  ))}
                  <p className="muted small">{layer.gapDisclosure}</p>
                </article>
              );
            })}
            <article className="al">
              <header><h3>Your locations</h3><span className="mono muted">{data.multiLocation.locationCount} locations · {data.multiLocation.totalMonthlyJobCapacity} jobs/mo capacity</span></header>
              {data.multiLocation.cannibalizationAlerts.length ? data.multiLocation.cannibalizationAlerts.map((a, i) => (
                <div key={i} className="overlap"><b>{a.locationAName} and {a.locationBName}</b><span>{a.overlapMiles.toFixed(1)} mi overlap · {a.severity}</span><p>{a.recommendation}</p></div>
              )) : <p className="muted">No territory overlap between your locations.</p>}
            </article>
          </div>
        </section>

        {/* ============ AUTOMATIONS ============ */}
        {autos.length > 0 && (
          <section className="sec" id="automations" aria-labelledby="autoTitle">
            <header className="sec__head">
              <p className="kicker mono">10 · Running in the background</p>
              <h2 id="autoTitle">{autos.filter((a) => a.on).length} helpers on. None of them talk to your customers alone.</h2>
              <p>Each one either works inside your own CRM, stays internal to your team, or prepares something and waits for your OK. Your plan decides which are on.</p>
            </header>
            <div className="lfilter" role="tablist" aria-label="Category">
              {['all', ...autoCats].map((c) => (
                <button key={c} type="button" role="tab" aria-selected={autoCat === c} className={`chip ${autoCat === c ? 'is-on' : ''}`} onClick={() => setAutoCat(c)}>{c === 'all' ? `All ${autos.length}` : c}</button>
              ))}
            </div>
            <div className="autos">
              {autos.filter((a) => autoCat === 'all' || a.category === autoCat).map((a) => (
                <article key={a.id} className={`auto ${a.on ? 'is-on' : ''}`}>
                  <header><span className="mono">#{a.number} · {a.category}</span><span className={`lpill ${a.on ? 'lpill--booked' : ''}`}>{a.on ? 'On' : a.tierLabel}</span></header>
                  <h3>{a.title}</h3>
                  <p><b>When:</b> {a.trigger}</p>
                  <p><b>It does:</b> {a.action}</p>
                  <p className="auto__gate"><b>{GATE_WORDS(a)}.</b> {a.humanGate}</p>
                  {a.hipaaSafeMode && /dental|clinic|medical/i.test(data.tenant.name) && <span className="mono auto__hipaa">Patient-safe mode</span>}
                </article>
              ))}
            </div>
            {data.layerCExclusions && data.layerCExclusions.length > 0 && (
              <div className="never">
                <h3>What we never switch on</h3>
                <ul>{data.layerCExclusions.map((x) => <li key={x.actionType}><b>{x.title}.</b> {x.riskReason}</li>)}</ul>
              </div>
            )}
          </section>
        )}

        {/* ============ REFERRAL ============ */}
        <section className="sec" aria-labelledby="refTitle">
          <div className="ref">
            <div>
              <p className="kicker mono">Know an owner who should see this?</p>
              <h2 id="refTitle">Gift them a private checkup.</h2>
              <p>They get the same kind of report that started your Growth Room. No pitch deck, no obligation.</p>
            </div>
            <form className="ref__form" onSubmit={(e) => { e.preventDefault(); referral(); }}>
              <label className="sr-only" htmlFor="refn">Their business name</label>
              <input id="refn" value={refName} onChange={(e) => setRefName(e.target.value)} placeholder="Their business name (optional)" />
              <button type="submit" className="btn btn--go">Send the invite</button>
            </form>
          </div>
        </section>

        <footer className="foot">
          <div>
            <b>You own all of it.</b> Accounts, ads, website, data and this history. Export everything anytime, even if you leave.
          </div>
          <button type="button" className="btn btn--ghost" onClick={handleExport}>Export everything (JSON)</button>
          <p className="mono muted">{isStaticDemo ? 'Static preview. Every number on this page is Demo Data for a fictional business.' : `Live account · baseline ${data.workspace?.lockedBaselineReport?.runId || ''}`} {brief ? `· Brief ${fmtDate(brief.periodStart)} to ${fmtDate(brief.periodEnd)}` : ''}</p>
          <p className="mono muted"><a href={STUDIO_URL}>Checkup Studio</a> · <a href="../ops/">Mission Control</a> · <a href="../fieldnotes/">Fieldnotes</a></p>
        </footer>
      </main>

      {reportOpen && <MonthlyReport data={data} isDemo={isStaticDemo} month={BACKTEST_MONTHS[BACKTEST_MONTHS.length - 1]} onClose={() => setReportOpen(false)} />}
      <div className={`toast ${toast ? 'is-on' : ''}`} role="status" aria-live="polite">{toast}</div>
    </>
  );
}

interface SpeechRec {
  lang: string; interimResults: boolean; start: () => void;
  onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void; onerror: () => void;
}
