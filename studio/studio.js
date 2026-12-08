/* Pimento Works Private Market Checkup (Studio v3).
   Story-first checkup: the leak, the replayed search, the 3D market, the rival, AI answers,
   the site x-ray, a live plan with honest math, an on-device Q&A, and a guided claim flow.
   Two-Layer Truth: baseline evidence (ranks, AI answers, listings) is never altered by plan
   switches. Switches only change the plan and the modeled numbers. No em dashes in copy. */
import { REPORTS, DEMO_PROVENANCE, computeForecast, adaptCheckupReportToStudio } from './data.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => { const v = Math.round(n); return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const ROOM_URL = document.documentElement.dataset.room || '../growth-room/';
const BOOK_URL = document.documentElement.dataset.book || 'https://calendar.app.google/8i3FsRTyvRMFNKi76';
const BOOK_EMBED = document.documentElement.dataset.bookEmbed || '';
/* The edge Worker (services/studio-edge). Set data-edge on <html>, or it comes from a private link's ?api=. */
const EDGE = (document.documentElement.dataset.edge || window.PIMENTO_EDGE || params.get('api') || '').replace(/\/$/, '');
const TURNSTILE_KEY = document.documentElement.dataset.turnstile || '';
const QUICK_ORDER = ['hero', 'quick', 'plan', 'claim'];

/* ---------------- State ---------------- */
const S = {
  key: REPORTS[params.get('preset')] ? params.get('preset') : 'hvac',
  live: null,
  customBiz: (params.get('biz') || '').trim().slice(0, 80),
  fixes: new Set(),
  a: {},
  pin: 12,
  prompt: 0,
  skyRot: { x: 58, z: -38 },
  quick: params.get('quick') === '1',
  current: 'hero',
  askHistory: []
};

const report = () => S.live || REPORTS[S.key];

const derive = () => {
  const r = report();
  const isObserved = r.dataOrigin === 'observed';
  const biz = S.live ? r.name : (S.customBiz || r.name);
  const scored = r.pillars.filter((p) => typeof p.score === 'number');
  const score = scored.length ? Math.round(scored.reduce((t, p) => t + p.score, 0) / scored.length) : null;
  const ranks = r.baseGrid.filter(Number.isFinite);
  const top3 = ranks.filter((x) => x <= 3).length;
  const revPillar = r.pillars.find((p) => p.id === 'reviews');
  const youRating = revPillar?.note?.match(/(\d\.\d)\s*★/)?.[1] ?? null;
  const youVel = revPillar?.note?.match(/(\d+)\s*new in 90d/)?.[1] ?? null;
  const origin = isObserved ? 'Observed' : 'Demo Data';
  const provenance = r.provenance || DEMO_PROVENANCE(biz, r.city);
  const town = (r.city || '').split(',')[0];
  return { r, isObserved, biz, score, ranks, top3, youRating, youVel, origin, provenance, town };
};

const sub = (str) => { const { r, biz } = derive(); return String(str || '').replace(/\{\{BIZ\}\}/g, biz).replace(/\{\{DOMAIN\}\}/g, r.domain || ''); };

const resetAssumptions = () => {
  const d = report().defaultRoi;
  S.a = { job: d.job, opp: d.opp, close: d.close, capture: d.capture, cap: d.capacity, margin: d.margin, fee: 3000, sprint: 3500 };
  S.fixes = new Set(report().fixes.filter((f) => f.phase === '30').map((f) => f.id));
  const inner = [6, 7, 8, 11, 13, 16, 17, 18];
  const g = report().baseGrid;
  let worst = 12;
  inner.forEach((i) => { if (Number.isFinite(g[i]) && (!Number.isFinite(g[worst]) || g[i] > g[worst])) worst = i; });
  S.pin = worst;
  S.prompt = 0;
};

/* ---------------- Math (deterministic, capacity capped) ---------------- */
const coverageOf = (ids) => {
  const fixes = report().fixes;
  const total = fixes.reduce((t, f) => t + (f.captureAdd || 10), 0) || 1;
  return fixes.filter((f) => ids.has(f.id)).reduce((t, f) => t + (f.captureAdd || 10), 0) / total;
};
const forecastFor = (ids) => computeForecast({
  avgJobValue: S.a.job,
  monthlyOpportunities: S.a.opp,
  closeRatePct: S.a.close,
  captureRatePct: S.a.capture * coverageOf(ids),
  monthlyJobCapacity: S.a.cap,
  contributionMarginPct: S.a.margin,
  retainerMonthly: S.a.fee,
  currentVendorStackMonthly: 0
});
const leakMonthly = () => S.a.opp * (S.a.close / 100) * S.a.job;
const model = () => {
  const plan = forecastFor(S.fixes);
  const sprintIds = new Set(report().fixes.filter((f) => f.phase === '30' && S.fixes.has(f.id)).map((f) => f.id));
  const sprint = forecastFor(sprintIds.size ? sprintIds : S.fixes);
  const payback = sprint.contributionProfitMonthly > 0 ? S.a.sprint / sprint.contributionProfitMonthly : Infinity;
  return { plan, sprint, payback, breakeven: plan.jobsToCoverRetainer };
};

/* ---------------- Small UI helpers ---------------- */
const toast = (msg) => {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('is-on'), 2600);
};
const countUp = (el, to, fmt = (v) => Math.round(v).toLocaleString('en-US'), ms = 1100) => {
  if (!el) return;
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  if (reduceMotion || !Number.isFinite(to)) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
const transition = (fn) => (document.startViewTransition && !reduceMotion ? document.startViewTransition(fn) : fn());
const rankBand = (x) => (!Number.isFinite(x) ? 'na' : x <= 3 ? 'top' : x <= 6 ? 'mid' : 'low');
const paybackText = (m) => (!Number.isFinite(m) || m > 24 ? 'Over 24 mo' : m < 1 ? 'Under 1 mo' : `${m.toFixed(1)} mo`);

/* ---------------- Chrome & hero ---------------- */
const renderChrome = () => {
  const { r, isObserved, biz, origin } = derive();
  $('#originPill').textContent = origin;
  $('#originPill').classList.toggle('is-observed', isObserved);
  $('#presetWrap').hidden = Boolean(S.live);
  $('#presetSelect').value = S.key;
  document.title = `${biz} | Private Market Checkup | Pimento Works`;
  $('#footNote').textContent = isObserved
    ? `Observed report for ${biz}. Collected ${r.provenance?.collectedAt ? new Date(r.provenance.collectedAt).toLocaleDateString() : 'recently'} from public sources only.`
    : `${biz} is a fictional sample business. Every number here is Demo Data showing how a real checkup reads.`;
  const roomHref = `${ROOM_URL}?from=checkup&biz=${encodeURIComponent(biz)}`;
  $('#peekLink').href = roomHref;
  $('#doneRoom').href = roomHref;
};

const renderHero = () => {
  const { r, biz, score, origin, town, top3, ranks } = derive();
  const lost = Math.round(S.a.opp);
  $('#heroKicker').textContent = `${origin} · Private checkup · ${biz}, ${r.city}`;
  $('#heroTitle').innerHTML = `Every month, about <em>${lost}</em> people in ${esc(town)} who need <em>${esc(r.keyword.replace(/ near me$/i, ''))}</em> reach someone else first.`;
  $('#heroLede').textContent = `We followed them. Across ${ranks.length || 25} intersections, four AI assistants, your listings and your mobile site, this is where they go, why, and what it takes to win them back. You show up in the top 3 on the map at ${top3} of ${ranks.length || 25} intersections.`;
  $('#triage').innerHTML = [
    ['good', 'Working', r.triage.working],
    ['bad', 'Broken', r.triage.broken],
    ['win', 'First move', r.triage.win]
  ].map(([k, label, text]) => `<li class="triage__item triage__item--${k}"><span class="mono">${label}</span><p>${esc(sub(text))}</p></li>`).join('');

  const pct = score ?? 0;
  $('#dialArc').style.strokeDasharray = `${pct} 100`;
  countUp($('#scoreNum'), score ?? NaN, (v) => (Number.isFinite(v) ? Math.round(v) : '--'));
  const leak = leakMonthly();
  const now = new Date();
  const day = now.getDate();
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  countUp($('#leakMonth'), leak, money);
  countUp($('#leakSoFar'), (leak * day) / dim, money, 1600);
  $('#leakDay').textContent = day;
  $('#leakBar').style.width = `${Math.round((day / dim) * 100)}%`;
  $('#leakMath').textContent = `${S.a.opp} inquiries × ${S.a.close}% close rate × ${money(S.a.job)} avg job. Modeled, not observed.`;

  const ticks = $('#dialTicks');
  if (!ticks.childElementCount) {
    ticks.innerHTML = Array.from({ length: 50 }, (_, i) => {
      const a = (i / 50) * Math.PI * 2 - Math.PI / 2;
      const r1 = 70; const r2 = i % 5 ? 74 : 77;
      return `<line x1="${100 + r1 * Math.cos(a)}" y1="${100 + r1 * Math.sin(a)}" x2="${100 + r2 * Math.cos(a)}" y2="${100 + r2 * Math.sin(a)}"/>`;
    }).join('');
  }

  const target = { maps: '#skyline', reviews: '#rival', web: '#xray', nap: '#nap', geo: '#ai', social: '#xFindings' };
  $('#pillars').innerHTML = r.pillars.map((p, i) => {
    const s = typeof p.score === 'number' ? p.score : null;
    const band = s === null ? 'na' : s >= 75 ? 'top' : s >= 55 ? 'mid' : 'low';
    const label = s === null ? 'Unavailable' : p.status === 'observed' ? 'Observed' : 'Demo Data';
    return `<a role="listitem" class="pillar pillar--${band}" href="${target[p.id] || '#skyline'}" style="--i:${i};--s:${s ?? 0}">
      <span class="pillar__score">${s ?? '--'}</span>
      <span class="pillar__name">${esc(p.name)}</span>
      <span class="pillar__note">${esc(p.note)}</span>
      <span class="pillar__meter"><i></i></span>
      <span class="pillar__tag mono">${label}</span>
    </a>`;
  }).join('');
};

/* ---------------- 01 Replay ---------------- */
const rivalsAt = (idx) => {
  const r = report();
  const cell = r.cellCompetitors?.[idx];
  if (cell && cell.length) {
    return cell.slice(0, 3).map((c) => ({ name: c.name, stars: c.rating ?? null, count: c.reviewCount ?? null }));
  }
  return r.rivals.slice(0, 3).map((c) => ({ name: c.name, stars: c.rating?.match(/(\d\.\d)/)?.[1] ?? null, count: c.rating?.match(/\((\d+)\)/)?.[1] ?? null }));
};

let replayToken = 0;
const typeInto = async (el, text, token, speed = 38) => {
  if (reduceMotion) { el.textContent = text; return; }
  for (let i = 1; i <= text.length; i += 1) {
    if (token !== replayToken) return;
    el.textContent = text.slice(0, i);
    await sleep(speed);
  }
};
const tokensFromHtml = (html) => {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const out = [];
  doc.body.firstChild.childNodes.forEach((n) => {
    if (n.nodeType === 3) out.push({ t: n.textContent, cls: '' });
    else out.push({ t: n.textContent, cls: n.nodeName === 'MARK' ? (n.classList.contains('is-you') ? 'you' : 'rival') : '' });
  });
  return out;
};
const streamTokens = async (el, tokens, isLive, speed = 14) => {
  el.innerHTML = '';
  for (const tk of tokens) {
    const span = document.createElement(tk.cls ? 'mark' : 'span');
    if (tk.cls) span.className = tk.cls;
    el.appendChild(span);
    if (reduceMotion) { span.textContent = tk.t; continue; }
    const words = tk.t.split(/(\s+)/);
    for (const w of words) {
      if (!isLive()) { span.textContent = tk.t; break; }
      span.textContent += w;
      await sleep(speed + Math.random() * speed);
    }
  }
};

const renderMiniGrid = () => {
  const r = report();
  $('#miniGrid').innerHTML = r.baseGrid.map((rank, i) => `
    <button type="button" role="radio" aria-checked="${i === S.pin}" class="mg mg--${rankBand(rank)} ${i === S.pin ? 'is-on' : ''} ${i === 12 ? 'is-hq' : ''}" data-pin="${i}" title="${esc(r.intersections[i])}: ${Number.isFinite(rank) ? '#' + rank : 'no rank'}">
      <span>${Number.isFinite(rank) ? rank : '-'}</span>
    </button>`).join('');
};

const storyFor = () => {
  const { r, biz } = derive();
  const rank = r.baseGrid[S.pin];
  const where = r.intersections[S.pin];
  const rivals = rivalsAt(S.pin);
  const g = r.geoPrompts?.[0];
  const engineAns = g?.before?.chatgpt;
  const inPack = Number.isFinite(rank) && rank <= 3;
  return [
    { k: 'search', title: `9:47 PM near ${where}.`, text: `Their ${r.keyword.includes('dent') ? 'tooth is throbbing' : 'problem cannot wait'}. They type "${r.keyword}".` },
    {
      k: 'pack',
      title: inPack ? `You are in the pack, at #${rank}.` : Number.isFinite(rank) ? `You are #${rank}. Below the fold.` : 'You are not in the results here.',
      text: inPack
        ? `${rivals.filter((x) => x.name !== biz).slice(0, 2).map((x) => x.name).join(' and ')} sit right beside you. Ratings and recent reviews decide the tap.`
        : `${rivals.map((x) => x.name).join(', ')} take the three spots that get seen. To find ${biz} they would have to scroll past all of them.`
    },
    engineAns
      ? { k: 'ai', title: 'They double-check with AI.', text: engineAns.cited ? `ChatGPT mentions ${biz}, alongside ${rivals[0]?.name || 'competitors'}.` : `ChatGPT names ${rivals[0]?.name || 'a competitor'}. ${biz} is not mentioned.` }
      : { k: 'ai', title: 'AI answers: not collected.', text: 'This report has no AI assistant probe, so we skip this step instead of guessing.' },
    inPack && engineAns?.cited
      ? { k: 'call', title: 'They call you.', text: 'Here you win. The job is to make this happen at every intersection, not just this one.' }
      : { k: 'call', title: `They call ${rivals[0]?.name || 'a rival'}.`, text: `A ${money(S.a.job)} job, gone in under a minute. Not because the rival is better, because they were easier to find and easier to trust.` }
  ];
};

const renderStory = (active = -1) => {
  $('#story').innerHTML = storyFor().map((s, i) => `<li class="${i === active ? 'is-on' : ''} ${i < active ? 'is-done' : ''}"><b>${esc(s.title)}</b><span>${esc(s.text)}</span></li>`).join('');
};

const phoneScreen = (html) => { $('#phoneScreen').innerHTML = html; };

const playReplay = async () => {
  const token = ++replayToken;
  const live = () => token === replayToken;
  const { r, biz } = derive();
  const rank = r.baseGrid[S.pin];
  const rivals = rivalsAt(S.pin);
  $('#replayWhere').textContent = `${r.intersections[S.pin]} · baseline rank ${Number.isFinite(rank) ? '#' + rank : 'none'}`;
  const stars = (s) => (s ? `<span class="stars">${s} ★</span>` : '');

  renderStory(0);
  phoneScreen(`<div class="ps ps-search"><div class="ps-g">G</div><div class="ps-bar"><span id="psType"></span><i class="caret"></i></div><p class="ps-loc mono">Near ${esc(r.intersections[S.pin])}</p></div>`);
  await sleep(350);
  await typeInto($('#psType'), r.keyword, token, 55);
  if (!live()) return;
  await sleep(500);

  renderStory(1);
  const inPack = Number.isFinite(rank) && rank <= 3;
  const pack = rivals.slice(0, 3).map((x) => ({ ...x, you: false }));
  if (inPack) pack.splice(rank - 1, 1, { name: biz, stars: derive().youRating, count: null, you: true });
  const youRow = !inPack
    ? `<div class="ps-more mono">${Number.isFinite(rank) ? `${rank - 4 > 0 ? `${rank - 4} more listings, then` : ''}` : 'Not found in the visible results'}</div>${Number.isFinite(rank) ? `<div class="ps-row is-you is-buried"><b>#${rank} ${esc(biz)}</b>${stars(derive().youRating)}</div>` : ''}`
    : '';
  phoneScreen(`<div class="ps ps-pack">
    <div class="ps-bar ps-bar--sm">${esc(r.keyword)}</div>
    <div class="ps-map"><i style="--x:30%;--y:40%"></i><i style="--x:62%;--y:30%"></i><i style="--x:48%;--y:66%"></i><b class="ps-me" style="--x:${20 + (S.pin % 5) * 15}%;--y:${18 + Math.floor(S.pin / 5) * 16}%"></b></div>
    ${pack.map((x, i) => `<div class="ps-row ${x.you ? 'is-you' : ''}" style="--d:${i}"><b>${i + 1}. ${esc(x.name)}</b>${stars(x.stars)}${x.count ? `<small>(${x.count})</small>` : ''}<span class="ps-callbtn">Call</span></div>`).join('')}
    ${youRow}
  </div>`);
  await sleep(reduceMotion ? 300 : 2600);
  if (!live()) return;

  renderStory(2);
  const g = r.geoPrompts?.[0];
  if (g?.before?.chatgpt) {
    phoneScreen(`<div class="ps ps-ai"><p class="ps-ai__q">${esc(sub(g.q))}</p><div class="ps-ai__a" id="psAi"></div><p class="ps-ai__src mono" id="psSrc"></p></div>`);
    await sleep(400);
    await streamTokens($('#psAi'), tokensFromHtml(sub(g.before.chatgpt.text)), live, 22);
    if (!live()) return;
    $('#psSrc').textContent = (g.before.chatgpt.sources || []).join(' · ');
    if (!g.before.chatgpt.cited) $('#psAi').insertAdjacentHTML('afterend', `<p class="ps-stamp">${esc(biz)}: not mentioned</p>`);
  } else {
    phoneScreen('<div class="ps ps-ai"><p class="ps-ai__q">AI assistant probe</p><p class="mono muted">Not collected in this report.</p></div>');
  }
  await sleep(reduceMotion ? 300 : 2400);
  if (!live()) return;

  renderStory(3);
  const winner = inPack && g?.before?.chatgpt?.cited ? biz : rivals[0]?.name || 'a competitor';
  phoneScreen(`<div class="ps ps-call"><div class="ps-call__ring"></div><p class="mono">Calling</p><h4>${esc(winner)}</h4><p class="mono muted">00:0<span id="psSec">1</span></p></div>`);
  for (let s = 2; s <= 9 && live(); s += 1) { await sleep(500); const el = $('#psSec'); if (el) el.textContent = s; }
  if (live()) renderStory(4);
};

/* ---------------- 02 Skyline ---------------- */
const renderSkyline = () => {
  const { r, top3, ranks, biz } = derive();
  const buried = ranks.filter((x) => x >= 7).length;
  $('#skyLede').textContent = r.gridUnavailableReason
    ? `Map rankings were not collected for this report: ${r.gridUnavailableReason}`
    : `Each tower is one intersection around ${biz}. Taller means easier to find for "${r.keyword}". Top 3 at ${top3} of ${ranks.length}, buried at #7 or lower at ${buried}.`;
  const lbl = r.mapLabels || [];
  $('#skyFloor').innerHTML = r.baseGrid.map((rank, i) => {
    const h = Number.isFinite(rank) ? Math.max(14, (14 - Math.min(rank, 13)) * 15) : 6;
    return `<button type="button" class="tower tower--${rankBand(rank)} ${i === S.pin ? 'is-on' : ''} ${i === 12 ? 'is-hq' : ''}" style="--gx:${i % 5};--gy:${Math.floor(i / 5)};--th:${h}px;--d:${i}" data-tower="${i}" aria-label="${esc(r.intersections[i])}: ${Number.isFinite(rank) ? 'rank ' + rank : 'no rank'}">
      <span class="f f-top">${Number.isFinite(rank) ? rank : '-'}</span><span class="f f-n"></span><span class="f f-s"></span><span class="f f-e"></span><span class="f f-w"></span>
    </button>`;
  }).join('') + lbl.map((l, i) => `<span class="sky__lbl sky__lbl--${i}">${esc(l)}</span>`).join('');
  $('#skyTable').innerHTML = `<table><caption class="sr-only">Baseline rank by intersection</caption><thead><tr><th>#</th><th>Intersection</th><th>Rank</th></tr></thead><tbody>${
    r.baseGrid.map((rank, i) => `<tr><td>${i + 1}</td><td>${esc(r.intersections[i])}</td><td class="rk rk--${rankBand(rank)}">${Number.isFinite(rank) ? '#' + rank : 'Unavailable'}</td></tr>`).join('')
  }</tbody></table>`;
  renderSkyPanel();
  $('#nap').innerHTML = r.napConflicts?.length
    ? `<h3>Your listings disagree with each other.</h3><p class="muted">When Apple, Yelp and Bing show different details, maps and AI assistants trust you less.</p><ul>${r.napConflicts.map((n) => `<li class="${n.ok ? 'ok' : 'bad'}"><b>${esc(n.dir)}</b><span>${esc(n.note)}</span></li>`).join('')}</ul>`
    : '';
  applySkyRot();
};
const renderSkyPanel = () => {
  const { r, biz } = derive();
  const rank = r.baseGrid[S.pin];
  const rivals = rivalsAt(S.pin);
  const label = r.cellCompetitors ? 'Top 3 at this intersection' : 'Market leaders in this sample';
  $('#skyPanel').innerHTML = `
    <p class="mono muted">Intersection ${S.pin + 1} of 25 · ${derive().origin}</p>
    <h3>${esc(r.intersections[S.pin])}</h3>
    <p class="sky__rank rk--${rankBand(rank)}">${Number.isFinite(rank) ? `#${rank}` : 'No rank'}</p>
    <p>${Number.isFinite(rank) ? (rank <= 3 ? `${esc(biz)} is visible in the map pack here.` : `${esc(biz)} needs ${rank - 3} spot${rank - 3 > 1 ? 's' : ''} to reach the pack here.`) : 'No ranking was recorded at this point.'}</p>
    <p class="mono muted">${label}</p>
    <ol class="sky__rivals">${rivals.map((x) => `<li><b>${esc(x.name)}</b><span>${x.stars ? x.stars + ' ★' : ''}${x.count ? ` (${x.count})` : ''}</span></li>`).join('')}</ol>
    <button type="button" class="btn btn--small btn--ghost" data-replay-here>Replay the search from here</button>`;
};
const applySkyRot = () => {
  $('#skyWorld').style.transform = `rotateX(${S.skyRot.x}deg) rotateZ(${S.skyRot.z}deg)`;
};
const wireSkyline = () => {
  const vp = $('#skyViewport');
  let drag = null;
  vp.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.sky__toggle')) return;
    drag = { x: e.clientX, y: e.clientY, rx: S.skyRot.x, rz: S.skyRot.z, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    S.skyRot.z = drag.rz + dx * 0.35;
    S.skyRot.x = Math.max(20, Math.min(75, drag.rx - dy * 0.25));
    applySkyRot();
  });
  window.addEventListener('pointerup', () => { setTimeout(() => { drag = null; }, 0); });
  vp.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [0, -8], ArrowRight: [0, 8], ArrowUp: [-5, 0], ArrowDown: [5, 0] }[e.key];
    if (!k || e.target.closest('.tower')) return;
    e.preventDefault();
    S.skyRot.x = Math.max(20, Math.min(75, S.skyRot.x + k[0]));
    S.skyRot.z += k[1];
    applySkyRot();
  });
  vp.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tower]');
    if (!t || drag?.moved) return;
    selectPin(+t.dataset.tower, false);
  });
  $$('[data-skyview]').forEach((b) => b.addEventListener('click', () => {
    const table = b.dataset.skyview === 'table';
    $('#skyTable').hidden = !table;
    $$('[data-skyview]').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b); });
    if (table) $('#skyTable').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  }));
  $('#skyPanel').addEventListener('click', (e) => {
    if (!e.target.closest('[data-replay-here]')) return;
    $('#replay').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    setTimeout(playReplay, 500);
  });
};
const selectPin = (i, replay) => {
  S.pin = i;
  $$('.tower').forEach((t) => t.classList.toggle('is-on', +t.dataset.tower === i));
  renderMiniGrid();
  renderSkyPanel();
  if (replay) playReplay(); else { renderStory(-1); }
};

/* ---------------- 03 Rival ---------------- */
const aiCounts = () => {
  const r = report();
  const rival = r.rivals[0]?.name;
  let total = 0; let you = 0; let them = 0;
  (r.geoPrompts || []).forEach((g) => Object.values(g.before || {}).forEach((a) => {
    total += 1;
    if (a.cited) you += 1;
    if (rival && String(a.text).includes(rival)) them += 1;
  }));
  return { total, you, them };
};
const renderRival = () => {
  const { r, biz, youRating, youVel, top3, ranks } = derive();
  const rv = r.rivals[0];
  if (!rv) { $('#tape').innerHTML = '<p class="muted">No competitor was recorded in this report.</p>'; return; }
  const rvStars = rv.rating?.match(/(\d\.\d)/)?.[1] ?? null;
  const rvCount = rv.rating?.match(/\((\d+)\)/)?.[1] ?? null;
  const rvVel = rv.vel?.match(/(\d+)/)?.[1] ?? null;
  const ai = aiCounts();
  const rows = [
    { k: 'Google rating', you: youRating, them: rvStars, max: 5, fmt: (v) => `${v} ★` },
    { k: 'New reviews, last 90 days', you: youVel, them: rvVel, max: Math.max(+youVel || 0, +rvVel || 0, 1), fmt: (v) => v },
    { k: 'Named in AI answers', you: ai.total ? ai.you : null, them: ai.total ? ai.them : null, max: ai.total || 1, fmt: (v) => `${v} of ${ai.total}` },
    { k: 'Total reviews', you: null, them: rvCount, max: +rvCount || 1, fmt: (v) => v },
    { k: 'Map top 3 intersections', you: ranks.length ? top3 : null, them: null, max: 25, fmt: (v) => `${v} of ${ranks.length}` }
  ];
  const velGap = (+rvVel || 0) - (+youVel || 0);
  $('#tape').innerHTML = `
    <div class="tape__head">
      <div class="tape__corner tape__corner--you"><span class="mono">You</span><h3>${esc(biz)}</h3></div>
      <div class="tape__vs">VS</div>
      <div class="tape__corner tape__corner--them"><span class="mono">#1 in your sample market</span><h3>${esc(rv.name)}</h3></div>
    </div>
    ${rows.map((row) => `<div class="tape__row">
      <div class="tape__side tape__side--you">${row.you === null || row.you === undefined ? '<span class="tape__na mono">Not measured</span>' : `<b>${esc(row.fmt(row.you))}</b><i style="--w:${Math.max(4, Math.min(100, (row.you / row.max) * 100))}%"></i>`}</div>
      <div class="tape__k mono">${row.k}</div>
      <div class="tape__side tape__side--them">${row.them === null || row.them === undefined ? '<span class="tape__na mono">Not measured</span>' : `<i style="--w:${Math.max(4, Math.min(100, (row.them / row.max) * 100))}%"></i><b>${esc(row.fmt(row.them))}</b>`}</div>
    </div>`).join('')}
    <p class="tape__verdict">${velGap > 0
      ? `The gap is not quality. It is <em>${velGap} reviews every 90 days</em> and being the name the assistants repeat. Both are fixable, on purpose, in about 60 days.`
      : `You are close on reviews. The gap is visibility: listings, pages and being cited where people now ask.`}</p>`;
};

/* ---------------- 04 AI theater ---------------- */
const ENGINES = [['chatgpt', 'ChatGPT'], ['googleai', 'Google AI Overviews'], ['perplexity', 'Perplexity'], ['gemini', 'Gemini']];
let aiToken = 0;
const renderAI = (animate = false) => {
  const { r, biz } = derive();
  const prompts = r.geoPrompts || [];
  const ai = aiCounts();
  $('#aiLede').textContent = prompts.length
    ? `${biz} was mentioned in ${ai.you} of ${ai.total} answers. ${r.rivals[0]?.name || 'The top rival'} was mentioned in ${ai.them}. These are the questions buyers type before they ever see a map.`
    : 'No AI assistant answers were collected for this report. We show nothing rather than guess.';
  $('#aiPrompts').innerHTML = prompts.map((p, i) => `<button type="button" role="tab" aria-selected="${i === S.prompt}" class="ai__q ${i === S.prompt ? 'is-on' : ''}" data-prompt="${i}">"${esc(sub(p.q))}"</button>`).join('');
  $('#aiFine').textContent = prompts.length ? `${derive().origin} snapshot of labeled AI surfaces. Answers change over time; this is the locked baseline.` : '';
  const g = prompts[S.prompt];
  if (!g) { $('#aiGrid').innerHTML = ''; return; }
  const token = ++aiToken;
  $('#aiGrid').innerHTML = ENGINES.map(([id, name]) => {
    const a = g.before?.[id];
    if (!a) return `<article class="eng eng--na"><header><b>${name}</b></header><p class="muted mono">Not collected</p></article>`;
    return `<article class="eng ${a.cited ? 'eng--cited' : ''}" data-eng="${id}">
      <header><b>${name}</b><span class="eng__stamp mono">${a.cited ? 'Mentions you' : 'You are not mentioned'}</span></header>
      <p class="eng__text" data-text="${id}"></p>
      <footer class="mono">${(a.sources || []).map((s) => `<span>${esc(s)}</span>`).join('')}</footer>
    </article>`;
  }).join('');
  ENGINES.forEach(([id]) => {
    const a = g.before?.[id];
    const el = $(`[data-text="${id}"]`);
    if (!a || !el) return;
    const tokens = tokensFromHtml(sub(a.text));
    if (!animate || reduceMotion) { tokens.forEach((t) => { const s = document.createElement(t.cls ? 'mark' : 'span'); if (t.cls) s.className = t.cls; s.textContent = t.t; el.appendChild(s); }); return; }
    streamTokens(el, tokens, () => token === aiToken, 10);
  });
};

/* ---------------- 05 X-ray ---------------- */
const renderXray = () => {
  const { r, biz } = derive();
  const x = r.xray;
  $('#xOld').innerHTML = x.mobileScreenshotUrl
    ? `<img src="${esc(x.mobileScreenshotUrl)}" alt="Observed mobile screenshot of ${esc(r.domain)}" />`
    : `<div class="site site--old">
        <div class="site__nav"><span>${esc(r.domain)}</span><span>&#9776;</span></div>
        <div class="site__hero"><span class="site__spinner"></span><p>${esc(x.oldBanner)}</p></div>
        <p class="site__copy">${esc(x.oldCopy)}</p>
        <span class="site__badge site__badge--bad mono">${esc(x.oldLcp)}</span>
      </div>`;
  $('#xNew').innerHTML = `<div class="site site--new">
      <div class="site__nav"><b>${esc(biz)}</b><span class="site__dot"></span></div>
      <h4>${esc(x.newHeadline)}</h4>
      <p>${esc(x.newSub)}</p>
      <div class="site__btns"><span class="site__btn site__btn--hot">Book in 2 taps</span><span class="site__btn">Tap to call</span></div>
      <div class="site__trust"><span>Licensed</span><span>Upfront pricing</span><span>Local crew</span></div>
      <span class="site__badge site__badge--good mono">Target &lt; 1.5s · Modeled</span>
    </div>`;
  $('#xBad').innerHTML = (x.badItems || []).map((t) => `<li>${esc(t)}</li>`).join('');
  $('#xGood').innerHTML = (x.goodItems || []).map((t) => `<li>${esc(t)}</li>`).join('');
  const soc = r.social;
  $('#xFindings').innerHTML = (x.findings || []).map((f) => `<article class="finding finding--${f.kind}"><span class="mono">${esc(f.tag)}</span><h4>${esc(f.title)}</h4><p>${esc(f.text)}</p></article>`).join('')
    + (soc ? `<h3 class="findings__sub">Ads &amp; social</h3><p class="muted">${esc(soc.summary)}</p>${(soc.cards || []).map((c) => `<article class="finding finding--${c.kind}"><span class="mono">${esc(c.badge)} · ${esc(c.metric)}</span><h4>${esc(c.title)}</h4><p>${esc(c.detail)}</p></article>`).join('')}` : '');
  setWipe(+$('#xRange').value);
};
const setWipe = (v) => {
  $('#xNew').style.clipPath = `inset(0 0 0 ${v}%)`;
  $('#xHandle').style.left = `${v}%`;
};

/* ---------------- 06 Plan & money ---------------- */
const renderPlan = () => {
  const r = report();
  $('#moves').innerHTML = r.fixes.map((f, i) => {
    const on = S.fixes.has(f.id);
    return `<button type="button" class="move ${on ? 'is-on' : ''}" aria-pressed="${on}" data-fix="${esc(f.id)}" style="--i:${i}">
      <span class="move__phase mono">${f.phase === '30' ? 'Days 1-30 · Foundation Sprint' : 'Days 31-60 · Growth'}</span>
      <span class="move__title">${esc(sub(f.title))}</span>
      <span class="move__sub">${esc(sub(f.sub))}</span>
      <span class="move__switch" aria-hidden="true"><i></i></span>
    </button>`;
  }).join('');
  const sel = r.fixes.filter((f) => S.fixes.has(f.id));
  const col = (title, price, items, empty) => `<div class="leg ${items.length ? 'is-live' : ''}"><span class="mono">${title}</span><small>${price}</small>${items.length ? `<ul>${items.map((t) => `<li>${esc(sub(t))}</li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`}</div>`;
  $('#flight').innerHTML = `
    ${col('Days 1-30 · Foundation Sprint', `${money(S.a.sprint)} one-time`, sel.filter((f) => f.phase === '30').map((f) => f.title), 'Pick a 30-day move.')}
    ${col('Days 31-60 · Growth', `${money(S.a.fee)} / mo`, sel.filter((f) => f.phase !== '30').map((f) => f.title), 'Add a growth move when you are ready.')}
    ${col('Days 61-90 · Verify', 'Included', sel.length ? ['Re-scan all 25 intersections', 'Check every tracked call and form', 'Re-ask the four AI assistants'] : [], 'Verification starts once work ships.')}`;
  renderMoney();
  renderClaimMoves();
};

const renderMoney = () => {
  const m = model();
  const { plan } = m;
  const cap = Math.max(1, Math.round(S.a.cap));
  const shown = Math.min(cap, 40);
  const scale = cap / shown;
  const booked = plan.bookedJobs / scale;
  const even = m.breakeven ? m.breakeven / scale : null;
  $('#slotsLabel').textContent = `${cap} open jobs you can take each month${scale > 1 ? ` (each tile = ${scale.toFixed(1)} jobs)` : ''}`;
  $('#slots').innerHTML = Array.from({ length: shown }, (_, i) => {
    const fill = Math.max(0, Math.min(1, booked - i));
    const isEven = even && i + 1 === Math.min(shown, Math.ceil(even));
    return `<span class="slot ${fill > 0 ? 'is-booked' : ''} ${isEven ? 'is-even' : ''}" style="--f:${fill};--i:${i}"></span>`;
  }).join('');
  $('#mPayback').textContent = paybackText(m.payback);
  $('#mPaybackNote').textContent = `${money(S.a.sprint)} one-time against ${money(m.sprint.contributionProfitMonthly)}/mo modeled contribution from the 30-day moves.`;
  $('#mBreakeven').textContent = m.breakeven ? `${m.breakeven} jobs / mo` : '--';
  $('#mBreakevenNote').textContent = `${money(plan.contributionPerJob)} per job toward a ${money(S.a.fee)} monthly fee.${m.breakeven > S.a.cap ? ' That is more than your open capacity, so start with the Sprint.' : ''}`;
  $('#mJobs').textContent = plan.bookedJobs.toFixed(1);
  $('#mJobsNote').textContent = plan.isCapacityCapped ? `Capped at your ${S.a.cap} open slots.` : `Of ${(S.a.opp * S.a.close / 100).toFixed(1)} jobs a month currently going elsewhere.`;
  $('#mContrib').textContent = `${money(plan.contributionProfitMonthly)}/mo`;
  const net = plan.contributionProfitMonthly - S.a.fee;
  const growthOn = report().fixes.some((f) => f.phase !== '30' && S.fixes.has(f.id));
  $('#mContribNote').textContent = growthOn
    ? `${S.fixes.size} of ${report().fixes.length} moves. After the ${money(S.a.fee)} Growth fee: ${net >= 0 ? '+' : ''}${money(net)}/mo.`
    : `${S.fixes.size} of ${report().fixes.length} moves, Sprint only. No monthly fee until you add Growth moves.`;
  const jobsNeeded = m.sprint.contributionPerJob > 0 ? S.a.sprint / m.sprint.contributionPerJob : Infinity;
  $('#slotsStory').innerHTML = `<strong>${Number.isFinite(jobsNeeded) ? Math.ceil(jobsNeeded) : '--'} extra jobs</strong> pay for the whole Sprint. ${m.breakeven ? `<strong>${m.breakeven} a month</strong> covers the Growth fee.` : ''} Your plan models <strong>${plan.bookedJobs.toFixed(1)}</strong> a month${plan.isCapacityCapped ? ', capped by your capacity' : ''}.`;

  const outs = { oJob: money(S.a.job), oOpp: `${S.a.opp}`, oClose: `${S.a.close}%`, oCapture: `${S.a.capture}%`, oCap: `${S.a.cap}`, oMargin: `${S.a.margin}%`, oFee: `${money(S.a.fee)}/mo`, oSprint: money(S.a.sprint) };
  Object.entries(outs).forEach(([id, v]) => { $('#' + id).textContent = v; });
  const ins = { aJob: 'job', aOpp: 'opp', aClose: 'close', aCapture: 'capture', aCap: 'cap', aMargin: 'margin', aFee: 'fee', aSprint: 'sprint' };
  Object.entries(ins).forEach(([id, k]) => { const el = $('#' + id); if (+el.value !== S.a[k]) el.value = S.a[k]; });

  $('#dScore').textContent = derive().score ?? '--';
  $('#dLeak').textContent = money(leakMonthly());
  $('#dPlan').textContent = `${S.fixes.size} / ${report().fixes.length}`;
  $('#dPay').textContent = paybackText(m.payback);
  if (S.quick) renderQuick();
};

/* ---------------- 07 Ask (on-device AI when available) ---------------- */
let lm = null;
let lmState = 'unknown';
let serverAsk = EDGE ? 'try' : 'off';
const facts = () => {
  const { r, biz, score, top3, ranks, youRating, youVel, origin } = derive();
  const m = model();
  return {
    dataLabel: origin,
    business: biz, city: r.city, keyword: r.keyword, baselineScore: score,
    mapTop3: `${top3} of ${ranks.length}`,
    ranksByIntersection: Object.fromEntries(r.intersections.map((n, i) => [n, r.baseGrid[i]])),
    rivals: r.rivals.map((x) => `${x.name} ${x.rating} ${x.vel}`),
    yourReviews: { rating: youRating, newIn90Days: youVel },
    listings: (r.napConflicts || []).map((n) => `${n.dir}: ${n.note}`),
    website: r.xray.badItems,
    aiAnswers: (r.geoPrompts || []).map((g) => ({ question: g.q, mentionedIn: Object.entries(g.before || {}).filter(([, a]) => a.cited).map(([k]) => k) })),
    triage: r.triage,
    plan: r.fixes.map((f) => `${f.phase === '30' ? 'Days 1-30' : 'Days 31-60'}: ${f.title}`),
    pricing: 'Foundation Sprint $2,500-$4,500 one-time (30 days). Growth $2,500-$4,500/mo. Expansion $5,000-$8,500+/mo. Media spend paid directly to platforms at 0% markup.',
    modeled: { leakPerMonth: Math.round(leakMonthly()), sprintPaybackMonths: Number.isFinite(m.payback) ? +m.payback.toFixed(1) : null, breakEvenJobs: m.breakeven }
  };
};
const ruleAnswer = (q) => {
  const { r, biz, top3, ranks, youVel, origin } = derive();
  const t = q.toLowerCase();
  const m = model();
  const hit = r.intersections.findIndex((n) => n.toLowerCase().split(/[\s/&,-]+/).filter((w) => w.length > 3 && !/^(blvd|pkwy|exit|north|south|east|west|road|park|village|corridor)$/.test(w)).some((w) => t.includes(w)));
  if (/guarantee|promise|rank #?1|number one/.test(t)) return 'No one can honestly guarantee rankings, and we do not. What we guarantee is that every change is logged, checked, and shown to you with its result in your Growth Room.';
  if (hit >= 0) {
    const rk = r.baseGrid[hit];
    return `At ${r.intersections[hit]} you are ${Number.isFinite(rk) ? `#${rk}` : 'not ranked'} for "${r.keyword}" in the baseline. ${Number.isFinite(rk) && rk > 3 ? `You need ${rk - 3} spots to reach the map pack there.` : ''}`;
  }
  if (/rank|map|show up|top 3|top three|neighbo|intersection|grid|where/.test(t)) {
    const worst = r.baseGrid.map((x, i) => [x, i]).filter(([x]) => Number.isFinite(x)).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([x, i]) => `${r.intersections[i]} (#${x})`);
    return `You are in the map top 3 at ${top3} of ${ranks.length} intersections. Weakest: ${worst.join(' and ')}. The Days 1-30 listings and profile work targets this first.`;
  }
  if (/rival|competitor|who.*(beat|win)|winning|dekalb|southside|metro|north point|windward/.test(t)) {
    const rv = r.rivals[0];
    return `${rv.name} leads this sample market with ${rv.rating} and ${rv.vel}. You have ${youVel ?? 'an unrecorded number of'} new reviews in 90 days. That velocity gap is the clearest reason they win the tap.`;
  }
  if (/ai|chatgpt|gemini|perplexity|overview|assistant/.test(t)) {
    const ai = aiCounts();
    return ai.total ? `${biz} is mentioned in ${ai.you} of ${ai.total} AI answers we recorded. ${r.rivals[0]?.name} is mentioned in ${ai.them}. Assistants lean on directories, reviews and clear service pages, which is what the Days 31-60 moves build.` : 'No AI answers were collected in this report.';
  }
  if (/site|website|speed|slow|lcp|mobile|tracking|ga4|form|call button/.test(t)) return `Website findings: ${r.xray.badItems.join('; ')}. The Foundation Sprint fixes the mobile first screen and installs call and form tracking so every lead is counted.`;
  if (/listing|nap|yelp|apple|bing|directory|directories|hours/.test(t)) return `Listings: ${(r.napConflicts || []).map((n) => `${n.dir}: ${n.note}`).join('; ')}. Fixing these is in the first 30 days.`;
  if (/review|stars|rating/.test(t)) return `Reviews: ${r.pillars.find((p) => p.id === 'reviews')?.note}. The review playbook in Days 31-60 is built to close the 90-day gap with the top rivals.`;
  if (/cost|price|fee|retainer|sprint|how much|pay|roi|worth|money|afford|payback/.test(t)) return `The Foundation Sprint is $2,500-$4,500 one-time for 30 days; this model uses ${money(S.a.sprint)} and pays back in ${paybackText(m.payback).toLowerCase()}. Growth is $2,500-$4,500/mo and breaks even at ${m.breakeven} extra jobs a month. Ad spend goes straight to Google or Meta at 0% markup.`;
  if (/first|start|quick|priority|fix|begin|what should/.test(t)) return `Start here: ${sub(r.triage.win)}`;
  if (/how|data|source|checked|real|fake|demo|accurate/.test(t)) return `${origin === 'Demo Data' ? 'This sample is Demo Data: a fictional business showing how a real report reads.' : 'This report is Observed: collected from public sources.'} Open "How we checked" for every source, timestamp, method and limitation.`;
  if (/leak|lose|losing|missed|miss/.test(t)) return `Modeled: about ${S.a.opp} inquiries a month reach someone else. At your ${S.a.close}% close rate and ${money(S.a.job)} average job, that is ${money(leakMonthly())} a month. Change any assumption in the plan section.`;
  return 'That is not in this checkup\'s evidence, so I will not guess. Ask it on your walkthrough and we will check it properly.';
};

const initLM = async () => {
  try {
    if (!('LanguageModel' in self)) lmState = 'none';
    else {
      const av = await self.LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
      lmState = av === 'available' ? 'ready' : 'none';
    }
  } catch { lmState = 'none'; }
  renderAskEngine();
};
const renderAskEngine = () => {
  if (serverAsk !== 'off') {
    $('#askEngine').textContent = 'Answered by Pimento\'s AI using only this report, with the facts it used shown under each answer. Your question is sent to answer it and is not stored.';
    return;
  }
  $('#askEngine').textContent = lmState === 'ready'
    ? 'Answered on your device by your browser\'s built-in AI, grounded only in this report. Nothing you type leaves this page.'
    : 'Answered from this report by Pimento\'s evidence rules. Nothing you type leaves this page.';
};
const lmSession = async () => {
  if (lm) return lm;
  lm = await self.LanguageModel.create({
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
    initialPrompts: [{
      role: 'system',
      content: `You answer a local business owner's questions about their marketing checkup. Use ONLY these facts (JSON). If the answer is not in the facts, say it is not in this checkup and suggest asking on the walkthrough. Never invent numbers, rankings or guarantees. Plain words, under 80 words, no em dashes. Label modeled numbers as modeled. Facts: ${JSON.stringify(facts())}`
    }]
  });
  return lm;
};
const ask = async (q) => {
  q = q.trim();
  if (!q) return;
  const log = $('#askLog');
  log.insertAdjacentHTML('beforeend', `<p class="msg msg--you">${esc(q)}</p>`);
  const out = document.createElement('p');
  out.className = 'msg msg--bot';
  log.appendChild(out);
  log.scrollTop = log.scrollHeight;
  if (serverAsk !== 'off') {
    out.classList.add('is-thinking');
    out.textContent = 'Checking the report...';
    const token = params.get('token');
    const { origin } = derive();
    const res = await postEdge('/api/ask', token ? { question: q, token, history: S.askHistory } : { question: q, report: { label: origin, ...facts() }, history: S.askHistory }, 30000);
    out.classList.remove('is-thinking');
    if (res.ok && res.data.status === 'ok') {
      const d = res.data;
      const extra = d.scope === 'needs_human' ? ' Christian makes changes only after you approve them.' : '';
      out.textContent = d.answer + extra;
      if (d.citations?.length) {
        const pretty = (t) => t.replace(/^([^=]+)=/, (m0, k) => `${k.trim().replace(/\[(\d+)\]/g, ' $1').replace(/\./g, ' › ')}: `);
        out.insertAdjacentHTML('beforeend', `<details class="cites"><summary class="mono">From this report (${d.citations.length})</summary><ul>${d.citations.map((c) => `<li>${esc(pretty(c.text))}</li>`).join('')}</ul></details>`);
      }
      if (d.unknowns?.length) out.insertAdjacentHTML('beforeend', `<small class="unknowns">Not in this checkup: ${esc(d.unknowns.join('; '))}</small>`);
      S.askHistory = [...S.askHistory, { q, a: d.answer }].slice(-4);
      log.scrollTop = log.scrollHeight;
      return;
    }
    if (res.data?.status === 'declined') { out.textContent = res.data.reason; return; }
    serverAsk = 'off';
    renderAskEngine();
    out.textContent = '';
  }
  if (lmState === 'ready') {
    try {
      const s = await lmSession();
      let acc = '';
      for await (const chunk of s.promptStreaming(q)) {
        acc = chunk.startsWith(acc) && acc ? chunk : acc + chunk;
        out.textContent = acc.replace(/\u2014/g, ', ');
        log.scrollTop = log.scrollHeight;
      }
      return;
    } catch { lmState = 'none'; renderAskEngine(); }
  }
  const a = ruleAnswer(q);
  if (reduceMotion) { out.textContent = a; return; }
  for (const w of a.split(/(\s+)/)) { out.textContent += w; await sleep(18); log.scrollTop = log.scrollHeight; }
};
const renderAskChips = () => {
  const { r } = derive();
  const pinName = r.intersections[S.pin];
  const qs = [`Where am I weakest on the map?`, `Why does ${r.rivals[0]?.name || 'the rival'} win?`, `What would this cost me?`, `Am I in ChatGPT's answers?`, `What should I fix first?`, `How did you get this data?`];
  if (pinName) qs.splice(1, 0, `What is my rank at ${pinName}?`);
  $('#askChips').innerHTML = qs.map((q) => `<button type="button" class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('');
};
const wireAsk = () => {
  $('#askForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#askInput').value; $('#askInput').value = ''; ask(v); });
  $('#askChips').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) ask(b.dataset.q); });
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  if (SR) {
    const mic = $('#askMic');
    mic.hidden = false;
    mic.addEventListener('click', () => {
      const rec = new SR();
      rec.lang = 'en-US';
      rec.interimResults = true;
      mic.classList.add('is-on');
      rec.onresult = (ev) => { const t = [...ev.results].map((x) => x[0].transcript).join(''); $('#askInput').value = t; if (ev.results[ev.results.length - 1].isFinal) { $('#askInput').value = ''; ask(t); } };
      rec.onend = () => mic.classList.remove('is-on');
      rec.onerror = () => { mic.classList.remove('is-on'); toast('Voice input is not available right now.'); };
      rec.start();
    });
  }
};

/* ---------------- Keep-it kit ---------------- */
const renderKit = () => {
  const { r, biz } = derive();
  const schema = {
    '@context': 'https://schema.org',
    '@type': r.schemaType || 'LocalBusiness',
    name: biz,
    url: `https://${r.domain}`,
    address: { '@type': 'PostalAddress', addressLocality: (r.city || '').split(',')[0], addressRegion: (r.city || '').split(',')[1]?.trim() || 'GA', addressCountry: 'US' },
    areaServed: (r.mapLabels || []).map((n) => ({ '@type': 'Place', name: n }))
  };
  const items = [
    ['Google profile description', 'Paste into your Business Profile. Under 750 characters.', sub(r.lab.gbp)],
    ['Structured data for AI search', 'Add to your homepage <head>. Fill in phone and street before publishing.', `<script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n</script>`],
    ['Review replies', 'One for a 5-star review, one to recover a bad one.', sub(r.lab.reviews)]
  ];
  $('#kitGrid').innerHTML = items.map(([t, d, body], i) => `<article class="kit__item"><h4>${esc(t)}</h4><p class="muted">${esc(d)}</p><pre id="kit${i}">${esc(body)}</pre><button type="button" class="btn btn--small btn--ghost" data-copy="kit${i}">Copy</button></article>`).join('');
};

/* ---------------- Listen: 60-second brief ---------------- */
const briefScript = () => {
  const { r, biz, top3, ranks, score } = derive();
  const m = model();
  const ai = aiCounts();
  return [
    `Here is your 60 second checkup for ${biz}.`,
    derive().isObserved ? '' : 'This is a sample business, so every number is demo data.',
    `Your baseline score is ${score} out of 100.`,
    `On the map for ${r.keyword}, you are in the top three at ${top3} of ${ranks.length} intersections.`,
    ai.total ? `Across ${ai.total} AI assistant answers, you were mentioned ${ai.you} times. ${r.rivals[0]?.name} was mentioned ${ai.them} times.` : '',
    `What is working: ${sub(r.triage.working)}`,
    `What is broken: ${sub(r.triage.broken)}`,
    `The first move: ${sub(r.triage.win)}`,
    `With your assumptions, the Foundation Sprint pays back in about ${paybackText(m.payback).replace('mo', 'months')}.`,
    'When you are ready, claim the plan at the bottom of the page.'
  ].filter(Boolean).join(' ').replace(/★/g, ' stars').replace(/(\d)s LCP/g, '$1 second load time');
};
const wireListen = () => {
  const btn = $('#listenBtn');
  if (!('speechSynthesis' in self)) { btn.hidden = true; return; }
  btn.addEventListener('click', () => {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); btn.setAttribute('aria-pressed', 'false'); btn.classList.remove('is-on'); return; }
    const u = new SpeechSynthesisUtterance(briefScript());
    u.rate = 1.02;
    const v = speechSynthesis.getVoices().find((x) => /en-US/.test(x.lang) && /Natural|Samantha|Google US/.test(x.name));
    if (v) u.voice = v;
    u.onend = () => { btn.setAttribute('aria-pressed', 'false'); btn.classList.remove('is-on'); };
    btn.setAttribute('aria-pressed', 'true');
    btn.classList.add('is-on');
    speechSynthesis.speak(u);
  });
};

/* ---------------- 08 Claim ---------------- */
const renderClaimMoves = () => {
  const r = report();
  $('#claimMoves').innerHTML = r.fixes.map((f) => `<label class="cm ${S.fixes.has(f.id) ? 'is-on' : ''}"><input type="checkbox" data-claimfix="${esc(f.id)}" ${S.fixes.has(f.id) ? 'checked' : ''}/><span><b>${esc(sub(f.title))}</b><small class="mono">${f.phase === '30' ? 'Days 1-30' : 'Days 31-60'}</small></span></label>`).join('');
  const m = model();
  const { biz } = derive();
  $('#claimLede').textContent = `${S.fixes.size} move${S.fixes.size === 1 ? '' : 's'} selected for ${biz}. Modeled Sprint payback: ${paybackText(m.payback).toLowerCase()}. You keep every account, every file and every login, always.`;
};
const renderClaim = () => {
  const { biz, isObserved } = derive();
  $('#claimNext').innerHTML = [
    ['Today', 'You claim the plan and pick a 30-minute call on Christian\'s calendar.'],
    ['On the call', 'We check these numbers against your real ones, together.'],
    ['Day 1', 'Your Growth Room opens with this baseline locked in place.'],
    ['Day 30', 'Re-scan, verified changes, and the first results, side by side.']
  ].map(([t, d]) => `<li><span class="mono">${t}</span><p>${d}</p></li>`).join('');
  const f = $('#claimForm');
  if (isObserved && !f.elements.business.value) f.elements.business.value = biz;
  if (!isObserved) f.elements.business.placeholder = 'Your business name';
};
const claimText = (fd) => {
  const { r, biz, origin } = derive();
  const m = model();
  const sel = r.fixes.filter((x) => S.fixes.has(x.id)).map((x) => `- ${sub(x.title)}`).join('\n');
  return [
    `Christian, I want to claim this plan for ${fd.get('business')}.`,
    `${fd.get('name')} · ${fd.get('email')}${fd.get('phone') ? ' · ' + fd.get('phone') : ''}`,
    `Reach me by: ${fd.get('channel')}.`,
    `Checkup: ${origin} · ${biz}, ${r.city}`,
    `Selected moves:\n${sel || '- Discuss together'}`,
    `Modeled (my assumptions): ${S.a.opp} inquiries/mo elsewhere, ${S.a.close}% close, ${money(S.a.job)} avg job, ${S.a.cap} open slots, ${S.a.margin}% margin. Sprint ${money(S.a.sprint)} pays back in ${paybackText(m.payback)}. Growth fee ${money(S.a.fee)}/mo breaks even at ${m.breakeven} jobs.`
  ].join('\n\n');
};
/* ---------------- Edge calls, Turnstile ---------------- */
const postEdge = async (path, body, timeout = 12000) => {
  if (!EDGE) return { ok: false, status: 0, data: { status: 'unavailable' } };
  try {
    const res = await fetch(`${EDGE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      signal: AbortSignal.timeout(timeout)
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { status: 'unavailable' } };
  }
};
let tsLoad = null;
const tsWidgets = new WeakMap();
const mountTurnstile = async (form) => {
  if (!TURNSTILE_KEY || !EDGE) return;
  const slot = form.querySelector('[data-turnstile-slot]');
  if (!slot || tsWidgets.has(slot)) return;
  tsLoad ||= new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true;
    sc.onload = resolve;
    sc.onerror = reject;
    document.head.appendChild(sc);
  });
  try {
    await tsLoad;
    tsWidgets.set(slot, self.turnstile.render(slot, { sitekey: TURNSTILE_KEY, theme: 'light', size: 'flexible' }));
  } catch { /* the edge decides; without a token it answers 403 and we fall back */ }
};
const turnstileToken = (form) => {
  const slot = form.querySelector('[data-turnstile-slot]');
  const id = slot && tsWidgets.get(slot);
  try { return id !== undefined && self.turnstile ? self.turnstile.getResponse(id) || '' : ''; } catch { return ''; }
};
const showBooking = () => {
  const f = $('#bookFrame');
  if (BOOK_EMBED && f && !f.src) f.src = f.dataset.src || BOOK_EMBED;
  if (!BOOK_EMBED) $('#booking').hidden = true;
};

const wireClaim = () => {
  const form = $('#claimForm');
  $$('.book-link').forEach((el) => { el.href = BOOK_URL; });
  $('#copyPlan').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#mailText').value); toast('Plan copied. Paste it into an email to hello@pimentoworks.com.'); }
    catch { $('.plan-text').open = true; $('#mailText').select(); }
  });
  const go = (n) => {
    $$('.step', form).forEach((s) => s.classList.toggle('is-on', s.dataset.step === String(n)));
    $$('.steps span', form).forEach((s, i) => s.classList.toggle('is-on', i < (n === 'done' ? 3 : n)));
    const cur = $(`.step[data-step="${n}"]`, form);
    (cur.querySelector('input:not([tabindex="-1"]),button,select') || cur).focus({ preventScroll: true });
    if (n === 2) mountTurnstile(form);
  };
  let step = 1;
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]')) { step = Math.min(2, step + 1); transition(() => go(step)); }
    if (e.target.closest('[data-back]')) { step = Math.max(1, step - 1); transition(() => go(step)); }
  });
  form.addEventListener('change', (e) => {
    const c = e.target.closest('[data-claimfix]');
    if (!c) return;
    if (c.checked) S.fixes.add(c.dataset.claimfix); else S.fixes.delete(c.dataset.claimfix);
    renderPlan();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const bad = ['name', 'business', 'email'].find((k) => !form.elements[k].checkValidity() || !String(fd.get(k)).trim());
    if (bad) { form.elements[bad].focus(); form.elements[bad].reportValidity?.(); return; }
    const text = claimText(fd);
    const btn = $('#claimSubmit');
    btn.disabled = true;
    btn.textContent = 'Sending...';
    const { r } = derive();
    const res = await postEdge('/api/claim', {
      name: fd.get('name'), business: fd.get('business'), email: fd.get('email'), phone: fd.get('phone'), channel: fd.get('channel'),
      company_site: fd.get('company_site'), turnstileToken: turnstileToken(form),
      moves: r.fixes.filter((x) => S.fixes.has(x.id)).map((x) => sub(x.title)),
      planText: text, reportRef: params.get('token') ? 'private-link' : `demo:${S.key}`, source: S.live ? 'studio-private-link' : 'studio-demo'
    });
    const received = res.ok && res.data?.id ? res.data.id : null;
    try { localStorage.setItem('pw-claim', JSON.stringify({ biz: fd.get('business'), name: fd.get('name'), moves: [...S.fixes], at: Date.now(), id: received })); } catch { /* private mode */ }
    btn.disabled = false;
    btn.textContent = 'Claim and pick a time';
    const first = String(fd.get('name')).split(' ')[0];
    $('#doneKicker').textContent = received ? 'Received · now book' : 'Last step';
    $('#doneTitle').textContent = `Nice, ${first}. Now grab a 30-minute slot.`;
    $('#doneMsg').textContent = received
      ? 'Christian already has your plan. Pick any open time below and you are booked: the invite lands in your inbox right away.'
      : 'Pick any open time below. On the call we check these numbers against your real ones.';
    $('#emailFallback').hidden = Boolean(received);
    $('#mailText').value = text;
    $('#mailtoLink').href = `mailto:hello@pimentoworks.com?subject=${encodeURIComponent('My plan / ' + fd.get('business'))}&body=${encodeURIComponent(text)}`;
    const roomHref = `${ROOM_URL}?from=claim&biz=${encodeURIComponent(fd.get('business'))}`;
    $('#doneRoom').href = roomHref;
    showBooking();
    document.body.classList.add('is-claimed');
    transition(() => go('done'));
    confetti();
  });
};

/* ---------------- Share card (canvas) ---------------- */
const shareCard = async () => {
  const { r, biz, score, top3, ranks, origin } = derive();
  const m = model();
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  await document.fonts.ready;
  g.fillStyle = '#0e100d'; g.fillRect(0, 0, 1200, 630);
  const grd = g.createLinearGradient(0, 0, 1200, 0); grd.addColorStop(0, '#e25944'); grd.addColorStop(1, '#d9ac52');
  g.fillStyle = grd; g.fillRect(0, 0, 1200, 8);
  g.fillStyle = '#d9ac52'; g.font = '600 22px ui-monospace, monospace'; g.fillText(`PRIVATE MARKET CHECKUP · ${origin.toUpperCase()}`, 64, 84);
  g.fillStyle = '#f2e8d2'; g.font = '800 64px "Cabinet Grotesk", system-ui'; g.fillText(biz, 64, 168);
  g.font = '400 30px Satoshi, system-ui'; g.fillStyle = '#b9b5a5'; g.fillText(`${r.city} · "${r.keyword}"`, 64, 216);
  const stats = [[`${score ?? '--'}`, 'baseline score'], [`${top3}/${ranks.length}`, 'map top-3 spots'], [money(leakMonthly()), 'modeled leak / mo'], [paybackText(m.payback), 'sprint payback']];
  stats.forEach(([v, l], i) => {
    const x = 64 + i * 272;
    g.fillStyle = '#171a15'; g.fillRect(x, 290, 248, 190);
    g.fillStyle = i === 2 ? '#e25944' : '#f2e8d2'; g.font = '800 56px "Cabinet Grotesk", system-ui'; g.fillText(v, x + 24, 380);
    g.fillStyle = '#9aa093'; g.font = '500 22px Satoshi, system-ui'; g.fillText(l, x + 24, 430);
  });
  g.fillStyle = '#f2e8d2'; g.font = '700 30px "Cabinet Grotesk", system-ui'; g.fillText('pimento works.', 64, 570);
  g.fillStyle = '#9aa093'; g.font = '400 22px Satoshi, system-ui'; g.fillText('Modeled numbers use editable assumptions.', 360, 570);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  const file = new File([blob], 'pimento-checkup.png', { type: 'image/png' });
  const text = `Our market checkup: ${top3}/${ranks.length} map top-3 spots and a plan that pays back in ${paybackText(m.payback).toLowerCase()}. Take a look:`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `${biz} checkup`, text: `${text} ${location.href}` }); return; } catch { return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'pimento-checkup.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  try { await navigator.clipboard.writeText(`${text} ${location.href}`); toast('Card downloaded and link copied.'); } catch { toast('Card downloaded.'); }
};

/* ---------------- Confetti (tiny, canvas) ---------------- */
const confetti = () => {
  if (reduceMotion) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  c.width = innerWidth; c.height = innerHeight;
  document.body.appendChild(c);
  const g = c.getContext('2d');
  const cols = ['#e25944', '#d9ac52', '#5aa36d', '#f2e8d2'];
  const ps = Array.from({ length: 140 }, () => ({ x: innerWidth / 2, y: innerHeight * 0.6, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 6, r: Math.random() * 6 + 3, c: cols[Math.floor(Math.random() * 4)], a: Math.random() * 6 }));
  let f = 0;
  const tick = () => {
    g.clearRect(0, 0, c.width, c.height);
    ps.forEach((p) => { p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.a += 0.2; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); });
    if (++f < 110) requestAnimationFrame(tick); else c.remove();
  };
  tick();
};

/* ---------------- Proof drawer ---------------- */
const renderProof = () => {
  const { provenance: p, origin } = derive();
  $('#proofBody').innerHTML = `
    <p class="origin-pill mono ${origin === 'Observed' ? 'is-observed' : ''}">${origin}</p>
    <dl class="proof__sum"><dt>Source</dt><dd>${esc(p.summarySource)}</dd><dt>Method</dt><dd>${esc(p.summaryMethod)}</dd><dt>Limits</dt><dd>${esc(p.summaryLimitations)}</dd>${p.collectedAt ? `<dt>Collected</dt><dd>${esc(new Date(p.collectedAt).toLocaleString())}</dd>` : ''}</dl>
    ${(p.pillars || []).map((x) => `<article class="proof__row"><header><b>${esc(x.name)}</b><span class="mono">${esc(x.status)}</span></header><p><span class="mono">Source</span> ${esc(x.source)}</p><p><span class="mono">When</span> ${esc(x.timestamp)}</p><p><span class="mono">How</span> ${esc(x.method)}</p><p><span class="mono">Limits</span> ${esc(x.limitations)}</p></article>`).join('')}
    <p class="fine">We only read public pages and listings. We never submit forms, call, or book anything on your website.</p>`;
};

/* ---------------- Your business: self-serve passive check ---------------- */
const CHECKS = [
  ['https', 'Secure connection', 'Browsers warn people away from sites without HTTPS.'],
  ['hasViewportMeta', 'Built for phones', 'Without it, phones show a shrunken desktop page.'],
  ['hasTelCta', 'Tap-to-call button', 'Most local customers call straight from the search result or your homepage.'],
  ['hasFormElement', 'Inquiry form', 'Some people would rather type than call, especially after hours.'],
  ['hasLocalBusinessSchema', 'Business details for Google and AI', 'Structured LocalBusiness data helps search engines and assistants describe you correctly.'],
  ['hasGa4OrGtm', 'Lead tracking', 'Without GA4 or Tag Manager you cannot tell which pages and ads bring calls.'],
  ['hasOpenGraph', 'Link preview', 'Controls how your site looks when someone texts or shares it.']
];
const MINE = { scan: null, shot: '', business: '', website: '' };

const readSse = async (url, onEvent, timeout = 20000) => {
  const res = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(timeout) });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const ev = /^event: (.+)$/m.exec(chunk)?.[1];
      const data = /^data: (.+)$/m.exec(chunk)?.[1];
      if (ev && data) onEvent(ev, JSON.parse(data));
    }
  }
};

const mineStep = (label, state = 'is-on', detail = '') => {
  $('#mineSteps').insertAdjacentHTML('beforeend', `<li class="${state}"><b>${esc(label)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</li>`);
};

const renderPhone = (p) => {
  const callOk = p.callVisible && !(p.callHeightPx !== null && p.callHeightPx < 40);
  const rows = [[p.speed === 'good', p.speedText], [callOk, p.callText], [p.fitsScreen, p.fitText]];
  return `<div class="mres__phone">
      ${MINE.shot ? `<figure class="mres__shot"><img src="${MINE.shot}" alt="Your homepage's first screen on a phone" width="195" height="422"><figcaption class="mono">What a phone shows first</figcaption></figure>` : ''}
      <div><p class="mres__phonehead"><b>On a phone</b><span class="mres__badge mres__badge--${esc(p.speed)}">${esc(p.speed === 'good' ? 'Fast' : p.speed === 'ok' ? 'Okay' : 'Slow')}</span></p>
      <ul class="mres__list">${rows.map(([ok, t]) => `<li class="${ok ? 'is-ok' : 'is-miss'}"><i aria-hidden="true">${ok ? '&#10003;' : '&#10005;'}</i><span><b>${esc(t)}</b></span></li>`).join('')}</ul></div>
    </div>`;
};

const renderMineResults = (x) => {
  const passed = CHECKS.filter(([k]) => x[k] === true).length;
  const speed = x.ttfbMs < 600 ? ['good', 'Fast'] : x.ttfbMs < 1400 ? ['ok', 'Okay'] : ['bad', 'Slow'];
  $('#mineResults').innerHTML = `
    <div class="mres__head">
      <p class="mres__score"><strong>${passed}</strong><span>of ${CHECKS.length} basics in place</span></p>
      <p class="mres__speed mres__speed--${speed[0]}"><strong>${x.ttfbMs} ms</strong><span>${speed[1]} server response</span></p>
    </div>
    <ul class="mres__list">${CHECKS.map(([k, name, why]) => `<li class="${x[k] ? 'is-ok' : 'is-miss'}"><i aria-hidden="true">${x[k] ? '&#10003;' : '&#10005;'}</i><span><b>${esc(name)}</b><small>${x[k] ? 'In place.' : esc(why)}</small></span></li>`).join('')}</ul>
    ${x.phone ? renderPhone(x.phone) : ''}
    <p class="fine mono">Observed ${esc(new Date(x.collectedAt).toLocaleString())} from ${esc(x.finalUrl)}. Homepage only, read-only${x.phone ? ', plus one page load in a phone-sized browser' : ''}. We never tap, type or submit anything.</p>`;
};

const wireMine = () => {
  const form = $('#mineForm');
  const unlock = $('#mineUnlock');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const business = form.elements.business.value.trim();
    const website = form.elements.website.value.trim();
    if (!business) { form.elements.business.focus(); form.elements.business.reportValidity?.(); return; }
    if (!/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(website)) {
      form.elements.website.setCustomValidity('Enter your website, like yourbusiness.com');
      form.elements.website.reportValidity();
      form.elements.website.setCustomValidity('');
      return;
    }
    Object.assign(MINE, { business, website, scan: null, shot: '' });
    const go = $('#mineGo');
    go.disabled = true;
    go.textContent = 'Checking...';
    $('#mineLive').hidden = false;
    $('#mineSteps').innerHTML = '';
    $('#mineResults').innerHTML = '';
    $('#mineDone').hidden = true;
    unlock.hidden = true;
    if (!EDGE) {
      mineStep('Live checks are switched off on this preview page', 'is-off', 'Leave your details below and Christian runs the full checkup for you.');
    } else {
      mineStep(`Looking up ${website}`);
      try {
        await readSse(`${EDGE}/api/live-checkup?url=${encodeURIComponent(website)}`, (ev, d) => {
          if (ev === 'step' && d.stage !== 'ssrf_check') mineStep(d.label, d.status === 'unavailable' ? 'is-off' : 'is-on', d.detail);
          if (ev === 'step' && d.stage === 'phone_test' && d.phone?.screenshot?.startsWith('data:image/jpeg;base64,')) MINE.shot = d.phone.screenshot;
          if (ev === 'error') mineStep(d.label || 'Could not read the site', 'is-off', d.detail || '');
          if (ev === 'complete' && d.result) { MINE.scan = d.result; renderMineResults(d.result); }
        }, 45000);
      } catch (err) {
        mineStep('We could not reach that site from here', 'is-off', String(err.message || ''));
      }
    }
    go.disabled = false;
    go.textContent = 'Check again';
    $('.mine__unlock-title').innerHTML = MINE.scan
      ? '<b>Unlock the full checkup.</b> The map grid, reviews, rivals and AI answers need a fuller run. Christian runs it and sends your private link, usually within one business day.'
      : '<b>Get your full checkup.</b> Christian runs it by hand and sends your private link, usually within one business day.';
    unlock.hidden = false;
    mountTurnstile(unlock);
    const claimBiz = $('#claimForm').elements.business;
    if (!claimBiz.value) claimBiz.value = business;
    $('#mineLive').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });

  unlock.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(unlock);
    const bad = ['name', 'email'].find((k) => !unlock.elements[k].checkValidity() || !String(fd.get(k)).trim());
    if (bad) { unlock.elements[bad].focus(); unlock.elements[bad].reportValidity?.(); return; }
    const btn = $('#mineUnlockBtn');
    btn.disabled = true;
    btn.textContent = 'Sending...';
    const res = await postEdge('/api/lead', {
      business: MINE.business, website: MINE.website, name: fd.get('name'), email: fd.get('email'), phone: fd.get('phone'),
      company_site: fd.get('company_site'), turnstileToken: turnstileToken(unlock), scan: MINE.scan, source: 'studio-self-serve'
    });
    btn.disabled = false;
    btn.textContent = 'Send me the full checkup';
    const first = String(fd.get('name')).split(' ')[0];
    const done = $('#mineDone');
    if (res.ok) {
      $('#mineDoneTitle').textContent = `Thanks, ${first}. Your full checkup is on its way.`;
      $('#mineDoneMsg').textContent = `Christian has your request. Your private link goes to ${fd.get('email')}, usually within one business day. Want to walk through it together? Book a time now.`;
    } else {
      const body = [`Please run a full checkup for ${MINE.business} (${MINE.website}).`, `${fd.get('name')} · ${fd.get('email')}${fd.get('phone') ? ' · ' + fd.get('phone') : ''}`,
        MINE.scan ? `Quick check: ${CHECKS.filter(([k]) => MINE.scan[k] === true).length} of ${CHECKS.length} basics in place, ${MINE.scan.ttfbMs} ms server response.` : '',
        MINE.scan?.phone ? `On a phone: ${MINE.scan.phone.speedText}. ${MINE.scan.phone.callText}. ${MINE.scan.phone.fitText}.` : ''].filter(Boolean).join('\n\n');
      $('#mineDoneTitle').textContent = `One last tap, ${first}.`;
      $('#mineDoneMsg').innerHTML = `Our inbox is not connected on this page, so send this request by email: <a href="mailto:hello@pimentoworks.com?subject=${encodeURIComponent('Full checkup: ' + MINE.business)}&body=${encodeURIComponent(body)}">email the request</a>. Or book a time now.`;
    }
    unlock.hidden = true;
    done.hidden = false;
    done.focus({ preventScroll: true });
  });
};

/* ---------------- The 2-minute version ---------------- */
const renderQuick = () => {
  const { r, biz, origin } = derive();
  const m = model();
  const items = [
    ['What is costing you customers', sub(r.triage.broken)],
    ['What to fix first', sub(r.triage.win)],
    ['What it is worth (modeled)', `The 30-day Foundation Sprint (${money(S.a.sprint)} one-time) pays back in ${paybackText(m.payback).toLowerCase()}. The full plan models ${money(m.plan.contributionProfitMonthly)} a month after job costs, against a ${money(S.a.fee)} Growth fee.`]
  ];
  $('#quickList').innerHTML = items.map(([t, d], i) => `<li><span class="mono">0${i + 1}</span><div><b>${esc(t)}</b><p>${esc(d)}</p></div></li>`).join('')
    + `<li class="quick__note mono">${origin === 'Demo Data' ? `${esc(biz)} is a fictional sample. Numbers are Demo Data.` : `Observed for ${esc(biz)}. Modeled numbers use the assumptions in the plan.`}</li>`;
};
const setQuick = (on, scroll = true) => {
  S.quick = on;
  document.body.classList.toggle('is-quick', on);
  $('#quickBtn').setAttribute('aria-pressed', String(on));
  const heroQuick = $('#hero [data-quick]');
  if (heroQuick) heroQuick.textContent = on ? 'See the full checkup' : 'Just the 2-minute version';
  const u = new URL(location.href);
  if (on) u.searchParams.set('quick', '1'); else u.searchParams.delete('quick');
  history.replaceState(null, '', u);
  if (on) renderQuick();
  if (scroll) scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
};

/* ---------------- Read receipts (private links only, with notice and opt-out) ---------------- */
const TR = { on: false, sid: '', buf: {} };
const flushTrack = (extra = []) => {
  if (!TR.on) return;
  const events = [...extra, ...Object.entries(TR.buf).map(([section, ms]) => ({ t: 'dwell', section, ms }))];
  TR.buf = {};
  if (!events.length) return;
  const payload = JSON.stringify({ token: params.get('token'), sid: TR.sid, events });
  const url = `${EDGE}/api/track`;
  if (!(navigator.sendBeacon && navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain' })))) {
    fetch(url, { method: 'POST', body: payload, keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  }
};
const initTracking = () => {
  if (!params.get('token') || !EDGE || navigator.globalPrivacyControl) return;
  try { if (localStorage.getItem('pw-notrack') === '1') return; } catch { /* storage blocked: still show notice */ }
  TR.on = true;
  TR.sid = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  let acked = false;
  try { acked = localStorage.getItem('pw-track-ack') === '1'; } catch { /* ignore */ }
  $('#trackNote').hidden = acked;
  $('#trackOk').addEventListener('click', () => { try { localStorage.setItem('pw-track-ack', '1'); } catch { /* ignore */ } $('#trackNote').hidden = true; });
  $('#trackOff').addEventListener('click', () => {
    TR.on = false;
    try { localStorage.setItem('pw-notrack', '1'); } catch { /* ignore */ }
    $('#trackNote').hidden = true;
    toast('Turned off. Nothing more is sent from this page.');
  });
  flushTrack([{ t: 'open' }]);
  setInterval(() => { if (TR.on && document.visibilityState === 'visible') TR.buf[S.current] = (TR.buf[S.current] || 0) + 1000; }, 1000);
  setInterval(() => flushTrack(), 20000);
  addEventListener('pagehide', () => flushTrack());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushTrack(); });
};

/* ---------------- Cold open ---------------- */
const runScan = async () => {
  const scan = $('#scan');
  const { biz, r } = derive();
  let seen = false;
  try { seen = sessionStorage.getItem('pw-scan') === S.key; } catch { /* ignore */ }
  if (reduceMotion || seen || params.has('nointro')) { scan.remove(); return; }
  try { sessionStorage.setItem('pw-scan', S.key); } catch { /* ignore */ }
  $('#scanName').textContent = biz;
  $('#scanKicker').textContent = `Private market checkup · ${r.city}`;
  $('#scanGrid').innerHTML = r.baseGrid.map((rank, i) => `<i class="sg sg--${rankBand(rank)}" style="--i:${i}"></i>`).join('');
  document.body.classList.add('is-scanning');
  const end = () => { scan.classList.add('is-done'); document.body.classList.remove('is-scanning'); setTimeout(() => scan.remove(), 700); };
  $('#scanSkip').addEventListener('click', end, { once: true });
  scan.classList.add('is-on');
  const steps = $$('#scanSteps li');
  for (const li of steps) { await sleep(520); li.classList.add('is-on'); }
  await sleep(900);
  end();
};

/* ---------------- Chapters, dock, observers ---------------- */
const wireObservers = () => {
  const io = new IntersectionObserver((ents) => ents.forEach((e) => {
    if (!e.isIntersecting) return;
    const id = e.target.id;
    S.current = id;
    $$('#rail a').forEach((a) => a.classList.toggle('is-on', a.dataset.ch === id));
    e.target.classList.add('is-seen');
    if (id === 'replay' && !e.target.dataset.played) { e.target.dataset.played = '1'; playReplay(); }
    if (id === 'ai' && !e.target.dataset.played) { e.target.dataset.played = '1'; renderAI(true); }
  }), { rootMargin: '-35% 0px -55% 0px' });
  $$('[data-chapter]').forEach((s) => io.observe(s));
  const grow = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-grown'); grow.unobserve(e.target); } }), { threshold: 0.25 });
  grow.observe($('#skyViewport'));
  const dock = new IntersectionObserver(([e]) => $('#dock').classList.toggle('is-on', !e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 });
  dock.observe($('#hero'));
  const away = new IntersectionObserver(([e]) => $('#dock').classList.toggle('is-away', e.isIntersecting), { threshold: 0.15 });
  away.observe($('#claim'));
};

/* ---------------- Render all & wiring ---------------- */
/* ---------- After-you-sign helpers (safe automations, plain English) ---------- */
const HELPERS = {
  dental: [
    ['New patient requests booked inside your practice software, with a prep checklist', 'Runs inside your own system'],
    ['Review replies drafted in patient-safe wording, for you to approve', 'Waits for your OK'],
    ['A 7:30 AM sheet of overnight new-patient requests', 'Internal only'],
    ['Calls and bookings matched to their source, with no patient details', 'Watches only']
  ],
  bakery: [
    ['Catering and custom order requests sent to your phone the moment they arrive', 'Internal only'],
    ['A counter QR code that asks for a review, with reply drafts for you to approve', 'Waits for your OK'],
    ['Daily menu and storefront photos posted to your Google profile, location data removed', 'Waits for your OK'],
    ['A watch on your order link and Google profile edits, around the clock', 'Watches only']
  ],
  default: [
    ['A digest of quotes with no answer after 48 hours, with follow-up drafts for you to send', 'Waits for your OK'],
    ['Job-site photos posted to your Google profile as local proof, location data removed', 'Waits for your OK'],
    ['Ad pacing matched to crew capacity, plus a 7:30 AM sheet of overnight callbacks', 'Waits for your OK'],
    ['Booked jobs matched to the ad or listing that brought them, read-only from your CRM', 'Watches only']
  ]
};
const renderHelpers = () => {
  const list = $('#helpersList');
  if (!list) return;
  const key = S.live ? (/dental|dentist|clinic/i.test(report().business?.name || '') ? 'dental' : 'default') : S.key;
  const rows = HELPERS[key] || HELPERS.default;
  list.innerHTML = rows.map(([what, gate]) => `<li><span>${esc(what)}</span><b class="mono">${esc(gate)}</b></li>`).join('');
  $('#helpersTag').textContent = S.live ? 'For your plan' : 'Sample';
};

const renderAll = () => {
  renderHelpers();
  renderChrome();
  renderHero();
  renderMiniGrid();
  renderStory(-1);
  renderSkyline();
  renderRival();
  renderAI(false);
  renderXray();
  renderPlan();
  renderAskChips();
  renderKit();
  renderClaim();
  renderProof();
  document.body.classList.toggle('is-live', Boolean(S.live));
  if (S.quick) renderQuick();
};

const wire = () => {
  $('#presetSelect').addEventListener('change', (e) => {
    S.key = e.target.value;
    const u = new URL(location.href); u.searchParams.set('preset', S.key); history.replaceState(null, '', u);
    resetAssumptions();
    transition(renderAll);
    playReplay();
  });
  $('#miniGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-pin]'); if (b) selectPin(+b.dataset.pin, true); });
  $('#miniGrid').addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.key];
    if (!d) return;
    e.preventDefault();
    const n = Math.max(0, Math.min(24, S.pin + d));
    selectPin(n, true);
    $(`[data-pin="${n}"]`).focus();
  });
  $('#replayPlay').addEventListener('click', playReplay);
  $('#aiPrompts').addEventListener('click', (e) => { const b = e.target.closest('[data-prompt]'); if (!b) return; S.prompt = +b.dataset.prompt; renderAI(true); });
  $('#xRange').addEventListener('input', (e) => setWipe(+e.target.value));
  $('#moves').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fix]');
    if (!b) return;
    const id = b.dataset.fix;
    if (S.fixes.has(id)) S.fixes.delete(id); else S.fixes.add(id);
    transition(renderPlan);
  });
  const ins = { aJob: 'job', aOpp: 'opp', aClose: 'close', aCapture: 'capture', aCap: 'cap', aMargin: 'margin', aFee: 'fee', aSprint: 'sprint' };
  Object.entries(ins).forEach(([id, k]) => $('#' + id).addEventListener('input', (e) => {
    S.a[k] = +e.target.value;
    renderMoney();
    renderClaimMoves();
    if (k === 'opp' || k === 'close' || k === 'job') renderHero();
  }));
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto="money"]');
    if (g) { $('#assume').open = true; $('#money').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }); }
    const cp = e.target.closest('[data-copy]');
    if (cp) navigator.clipboard?.writeText($('#' + cp.dataset.copy).textContent).then(() => toast('Copied. It is yours to keep.'), () => toast('Select the text to copy it.'));
  });
  $('#proofBtn').addEventListener('click', () => $('#proof').showModal());
  $('#proof').addEventListener('click', (e) => { if (e.target === e.currentTarget || e.target.closest('[data-close]')) e.currentTarget.close(); });
  $('#shareBtn').addEventListener('click', async () => {
    const { biz } = derive();
    if (navigator.share) { try { await navigator.share({ title: `${biz} market checkup`, url: location.href }); } catch { /* cancelled */ } return; }
    try { await navigator.clipboard.writeText(location.href); toast('Private link copied.'); } catch { toast(location.href); }
  });
  $('#sharePartner').addEventListener('click', shareCard);
  $('#quickBtn').addEventListener('click', () => transition(() => setQuick(!S.quick)));
  document.addEventListener('click', (e) => { if (e.target.closest('[data-quick]')) transition(() => setQuick(!S.quick)); });
  wireMine();
  wireSkyline();
  wireAsk();
  wireListen();
  wireClaim();
  wireObservers();
};

/* ---------------- Live report hydration (?report= or ?token=&api=) ---------------- */
const hydrateLive = async () => {
  const token = params.get('token');
  const api = params.get('api');
  const rep = params.get('report');
  const url = token && api ? `${api.replace(/\/$/, '')}/api/report?token=${encodeURIComponent(token)}` : rep && /^(https?:\/\/|\.\/)/i.test(rep) ? rep : null;
  if (!url) return false;
  try {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    S.live = adaptCheckupReportToStudio(await res.json());
    resetAssumptions();
    return true;
  } catch (err) {
    toast(`Live report unavailable (${err.message}). Showing Demo Data.`);
    return false;
  }
};

(async () => {
  resetAssumptions();
  const liveP = hydrateLive();
  renderAll();
  wire();
  initLM();
  if (await liveP) renderAll();
  if (S.quick) setQuick(true, false);
  initTracking();
  runScan();
})();
