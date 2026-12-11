// Public Specimen Room, the archival receipt (410) and the unsubscribe pages.
// Zero cookies, zero third-party requests, no fonts or scripts from other origins, noindex everywhere.
import type { Brand, CheckupArea, CheckupReport, CheckupStatus, Offer, Specimen, EngineReading } from './types.ts';
import { escapeHtml as e } from './util.ts';

export interface RoomView {
  specimen: Specimen;
  brand: Brand;
  offer: Offer;
  roomUrl: string;
  senderEmail: string;
  preview: boolean;
  nonce: string;
  now: number;
  timezone: string;
}

function fmt(ts: number, tz: string, withTime = true): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' } : {}),
  }).format(ts);
}

const ROOM_MENU = ['Send me the raw brief', '15-minute working review', 'Archive now, no more emails'];

const FONT_FILES = ['satoshi-400', 'satoshi-500', 'satoshi-700', 'cabinet-grotesk-800', 'gambetta-400i'];
/** Fonts a room may load, same origin only (served by the worker under <room base>/_f/). */
export const ROOM_FONTS = new Set(FONT_FILES.map((f) => `${f}.woff2`));

/** The brand mark: the pepper heart and the lowercase wordmark, as on the Pimento Works site. */
function brandMark(b: Brand): string {
  const words = b.name.toLowerCase().split(/\s+/);
  return `<span class="brand" aria-label="${e(b.name)}"><svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><path class="heart" d="M50 94C27 77 6 62 6 39 6 23 18 13 31 13c8 0 14 3 19 9 5-6 11-10 20-10 14 0 24 11 24 26 0 23-21 39-44 56z"/><path class="stem" d="M50 27C47 13 53 6 64 3"/></svg><span class="name" aria-hidden="true"><span class="w1">${e(words[0] ?? '')}</span>${words.length > 1 ? ` <span class="w2">${e(words.slice(1).join(' '))}</span>` : ''}<i>.</i></span></span>`;
}

function css(b: Brand, nonce: string, fontPrefix = '_f/'): string {
  const p = b.palette;
  const face = (file: string, family: string, weight: number, style = 'normal') =>
    `@font-face{font-family:'${family}';src:url('${fontPrefix}${file}.woff2') format('woff2');font-weight:${weight};font-style:${style};font-display:swap}`;
  return `<style nonce="${nonce}">
${face('satoshi-400', 'Satoshi', 400)}${face('satoshi-500', 'Satoshi', 500)}${face('satoshi-700', 'Satoshi', 700)}${face('cabinet-grotesk-800', 'Cabinet Grotesk', 800)}${face('gambetta-400i', 'Gambetta', 400, 'italic')}
:root{--paper:${p.paper};--paper-2:color-mix(in oklab,${p.paper} 88%,${p.ink});--card:color-mix(in oklab,${p.paper} 22%,#fff);--ink:${p.ink};--ink-2:color-mix(in oklab,${p.ink} 82%,${p.paper});--mute:color-mix(in oklab,${p.ink} 64%,${p.paper});--line:color-mix(in oklab,${p.ink} 14%,transparent);--line-2:color-mix(in oklab,${p.ink} 26%,transparent);--red:${p.accent};--red-soft:color-mix(in oklab,${p.accent} 16%,${p.paper});--pine:${p.accent2};--pine-soft:color-mix(in oklab,${p.accent2} 16%,${p.paper});--gold:${p.accent3};--gold-soft:color-mix(in oklab,${p.accent3} 22%,${p.paper});--dusk:${p.night};--dusk-ink:${p.nightInk};--display:'Cabinet Grotesk','Helvetica Neue',Arial,sans-serif;--body:'Satoshi','Helvetica Neue',Arial,sans-serif;--serif:'Gambetta',Georgia,serif;color-scheme:light}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background-color:var(--paper);background-image:radial-gradient(color-mix(in oklab,var(--ink) 8%,transparent) 1px,transparent 1px);background-size:24px 24px;color:var(--ink);font:400 16.5px/1.6 var(--body);text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased}
a{color:inherit}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-feature-settings:"tnum"}
.wrap{max-width:1080px;margin:0 auto;padding:0 max(20px,env(safe-area-inset-left))}
header.top{position:sticky;top:0;z-index:5;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:color-mix(in oklab,var(--paper) 84%,transparent);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;gap:10px;min-height:62px;flex-wrap:wrap}
.brand{display:inline-flex;align-items:center;gap:.5rem;text-decoration:none}
.brand .mark{width:1.45rem;height:1.5rem;overflow:visible}
.brand .heart{fill:var(--red)}.brand .stem{fill:none;stroke:var(--pine);stroke-width:7.5;stroke-linecap:round}
.brand .name{font:800 1.3rem/1 var(--display);letter-spacing:-.045em;color:var(--red)}
.brand .w2{color:var(--pine)}.brand i{font-style:normal;color:var(--gold)}
.pill{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:500;white-space:nowrap;background:var(--card);box-shadow:inset 0 0 0 1px var(--line)}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--pine);box-shadow:0 0 0 0 var(--pine);animation:pulse 2s infinite}
@keyframes pulse{70%{box-shadow:0 0 0 7px transparent}}
@media (prefers-reduced-motion:reduce){.pill .dot{animation:none}*{scroll-behavior:auto!important}}
.spacer{flex:1}
.preview{background:var(--gold-soft);color:#6c4608;box-shadow:none;font-weight:700}
.hero{padding:clamp(40px,7vw,84px) 0 30px}
.eyebrow{font-size:12.5px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--pine)}
h1{font:800 clamp(38px,6.4vw,76px)/.98 var(--display);letter-spacing:-.045em;margin:14px 0 26px;text-wrap:balance}
h1 em{display:block;font:italic 400 1em/1.04 var(--serif);letter-spacing:-.02em;color:var(--red)}
.signal{background:var(--card);border-radius:22px;padding:20px 24px;box-shadow:0 1px 0 var(--line),0 18px 40px -28px color-mix(in oklab,var(--ink) 50%,transparent);font-size:clamp(18px,2.2vw,22px);line-height:1.45;text-wrap:pretty;max-width:880px}
.signal .chip{margin-bottom:8px}
.chip{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;border-radius:999px;padding:4px 10px;background:var(--paper-2);color:var(--ink-2);vertical-align:middle}
.chip.ok{background:var(--pine-soft);color:var(--pine)}
.chip.na{background:var(--paper-2);color:var(--mute)}
.chip.bad{background:var(--red-soft);color:var(--red)}
.chip.warn{background:var(--gold-soft);color:#6c4608}
.score{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.area{background:var(--card);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:10px;box-shadow:inset 0 0 0 1px var(--line);border-top:4px solid var(--line-2)}
.area.s-good{border-top-color:var(--pine)}.area.s-mixed{border-top-color:var(--gold)}.area.s-gap{border-top-color:var(--red)}
.area h3{margin:0;font:800 20px/1.2 var(--display);letter-spacing:-.03em;display:flex;align-items:center;justify-content:space-between;gap:8px}
.area .line{margin:0;font-size:15.5px;line-height:1.5}
.facts{list-style:none;margin:0;padding:0;display:grid;gap:6px;font-size:14px;color:var(--mute)}
.facts li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid var(--line);padding-top:6px}
.facts b{color:var(--ink);font-weight:700;text-align:right;flex:0 0 auto;max-width:60%}
.areas{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}
.area h3 .chip{white-space:nowrap}
.facts b.y{color:var(--pine)}.facts b.n{color:var(--red)}
.wb{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;margin-top:18px}
.wb>div{background:var(--card);border-radius:20px;padding:20px 22px;box-shadow:inset 0 0 0 1px var(--line)}
.wb h3{margin:0 0 10px;font:800 20px/1.2 var(--display);letter-spacing:-.03em}
.wb ul{margin:0;padding:0;list-style:none;display:grid;gap:8px}
.wb li{padding-left:26px;position:relative;line-height:1.5}
.wb li::before{position:absolute;left:0;top:0;font-weight:800}
.wb .ok li::before{content:"+";color:var(--pine)}.wb .bad li::before{content:"!";color:var(--red);left:4px}
.lede{color:var(--ink-2);max-width:760px;margin:18px 0 0;font-size:17px}
.small{font-size:14px;color:var(--mute)}
section{padding:clamp(34px,5vw,56px) 0;border-top:1px solid var(--line)}
h2{font-size:12.5px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--pine);margin:0 0 8px}
.h{font:800 clamp(26px,3.6vw,40px)/1.04 var(--display);letter-spacing:-.04em;margin:0 0 22px;text-wrap:balance}
.h em{font:italic 400 1.04em var(--serif);letter-spacing:-.01em;color:var(--red)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:14px}
.tile{background:var(--card);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:10px;box-shadow:inset 0 0 0 1px var(--line)}
.tile h3{margin:0;font:800 20px/1.2 var(--display);letter-spacing:-.03em;display:flex;align-items:center;justify-content:space-between;gap:8px}
.kv{display:grid;grid-template-columns:1fr auto;gap:5px 10px;font-size:14px;color:var(--mute)}
.kv b{color:var(--ink);font-weight:700}
.tile p{margin:0;font-size:15px;line-height:1.55}
details{font-size:14px;color:var(--mute)}
details summary{cursor:pointer;color:var(--red);font-weight:700;list-style:none;min-height:28px;display:flex;align-items:center}
details summary::-webkit-details-marker{display:none}
details summary::before{content:"+";display:inline-block;width:1.1em;font-family:ui-monospace,monospace}
details[open] summary::before{content:"-"}
details ul{padding-left:18px;margin:8px 0 0;word-break:break-word}
table{width:100%;min-width:560px;border-collapse:collapse;font-size:14.5px}
th,td{text-align:left;padding:11px 14px;border-bottom:1px solid var(--line);vertical-align:top}
tr:last-child td{border-bottom:0}
th{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--mute);font-weight:700}
.scroll{overflow-x:auto;background:var(--card);border-radius:20px;box-shadow:inset 0 0 0 1px var(--line)}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:22px;align-items:start}
pre{margin:0;background:var(--dusk);color:var(--dusk-ink);border-radius:20px;padding:18px;overflow:auto;max-height:440px;font-size:12.5px;line-height:1.55}
.btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.btn{appearance:none;border:0;background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--ink);border-radius:999px;padding:0 22px;min-height:48px;font:700 15px/1 var(--body);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:8px;transition:transform .2s,background .2s}
.btn:hover{transform:translateY(-1px)}
.btn.primary{background:var(--red);color:#fffdf8;box-shadow:0 12px 32px -12px color-mix(in oklab,var(--red) 70%,transparent)}
.btn.primary:hover{background:color-mix(in oklab,var(--red) 86%,#fff)}
.btn:focus-visible,a:focus-visible,summary:focus-visible,pre:focus-visible{outline:2px solid var(--red);outline-offset:3px}
.fix{background:var(--card);border-radius:20px;padding:22px;box-shadow:inset 0 0 0 1px var(--line)}
.fix.lead{box-shadow:inset 0 0 0 2px var(--red)}
.fix h3{margin:10px 0 6px;font:800 22px/1.15 var(--display);letter-spacing:-.03em}
.fix p{margin:0;color:var(--ink-2)}
.fix ol{margin:12px 0 0;padding-left:22px}
.checks{list-style:none;margin:0;padding:0;display:grid;gap:12px;counter-reset:none}
.checks .why{margin-top:12px;font-size:15px}.checks .why b{color:var(--ink)}
.fixes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin-top:12px}
.menu{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px}
.menu a{display:block;text-decoration:none;background:var(--card);border-radius:20px;padding:18px 20px;min-height:44px;font-weight:500;box-shadow:inset 0 0 0 1px var(--line);transition:box-shadow .2s,transform .2s}
.menu a:hover{box-shadow:inset 0 0 0 1.5px var(--red);transform:translateY(-1px)}
.menu .n{font:800 22px/1 var(--display);color:var(--red);display:block;margin-bottom:6px}
.cta{background:var(--dusk);color:var(--dusk-ink);border-radius:28px;padding:clamp(24px,4vw,44px);margin-top:26px}
.cta h3{font:800 clamp(24px,3.2vw,34px)/1.05 var(--display);letter-spacing:-.04em;margin:0 0 10px}
.cta h3 em{font:italic 400 1.04em var(--serif);color:color-mix(in oklab,var(--red) 70%,#fff)}
.cta p{margin:0;max-width:640px;color:color-mix(in oklab,var(--dusk-ink) 80%,transparent)}
.cta .btn{color:var(--dusk-ink);box-shadow:inset 0 0 0 1.5px color-mix(in oklab,var(--dusk-ink) 60%,transparent)}
.cta .btn.primary{color:#fffdf8;box-shadow:0 12px 32px -12px #000}
.cta .eyebrow{color:var(--gold)}
footer{padding:34px 0 64px;color:var(--mute);font-size:14px;border-top:1px solid var(--line)}
footer .brand{margin-bottom:10px}
footer b{color:var(--ink);font-weight:700}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.toast{position:fixed;left:50%;bottom:22px;translate:-50% 0;background:var(--ink);color:var(--paper);padding:11px 18px;border-radius:999px;font-weight:700;font-size:14px;opacity:0;transition:opacity .2s}
.toast.on{opacity:1}
.narrow{max-width:640px;padding-top:56px;padding-bottom:72px}.gap{height:44px}
@media (max-width:560px){header.top .wrap{gap:8px;padding-block:8px}.hide-sm{display:none}.btn{flex:1 1 auto;justify-content:center}}
@media print{header.top,.btns,.menu,.cta{display:none}body{background:#fff}.tile,.fix,.signal,.scroll{box-shadow:inset 0 0 0 1px #ccc}pre{background:#fff;color:#111}}
</style>`;
}

const STATUS_CHIP: Record<CheckupStatus, [string, string]> = { good: ['ok', 'Working'], mixed: ['warn', 'Needs work'], gap: ['bad', 'Broken'], not_checked: ['na', 'Not checked'] };

function areaTile(a: CheckupArea, tz: string): string {
  const [cls, label] = STATUS_CHIP[a.status];
  return `<article class="area s-${a.status}" aria-label="${e(a.label)}: ${e(label)}">
<h3>${e(a.label)} <span class="chip ${cls}">${e(label)}</span></h3>
<p class="line">${e(a.line)}</p>
${a.facts.length ? `<ul class="facts">${a.facts.map((f) => `<li><span>${e(f.label)}</span><b class="${f.ok === true ? 'y' : f.ok === false ? 'n' : ''}">${e(f.value)}</b></li>`).join('')}</ul>` : ''}
<details><summary>How we checked this</summary>
<p><b>Source:</b> ${e(a.source)}${a.checkedAt ? `, ${e(fmt(a.checkedAt, tz))}` : ''}</p>
<p><b>Method:</b> ${e(a.method)}</p>
<p><b>Limits:</b> ${e(a.limitation)}</p>
</details></article>`;
}

function checkupSection(r: CheckupReport, company: string, tz: string): string {
  const n = (st: CheckupStatus) => r.areas.filter((a) => a.status === st).length;
  const score = (['good', 'mixed', 'gap', 'not_checked'] as CheckupStatus[])
    .filter((st) => n(st))
    .map((st) => `<span class="chip ${STATUS_CHIP[st][0]}">${n(st)} ${e(STATUS_CHIP[st][1].toLowerCase())}</span>`)
    .join('');
  return `<section aria-labelledby="h-report" id="report"><h2 id="h-report">The checkup</h2><p class="h">Six places customers <em>judge</em> ${e(company)}.</p>
<div class="score">${score}</div>
<div class="areas">${r.areas.map((a) => areaTile(a, tz)).join('')}</div>
<div class="wb">
<div class="ok"><h3>What's working</h3>${r.working.length ? `<ul>${r.working.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : '<p class="small">Nothing we could confirm yet. That is what the full checkup is for.</p>'}</div>
<div class="bad"><h3>What's broken</h3>${r.broken.length ? `<ul>${r.broken.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : '<p class="small">Nothing broken in the areas we could check.</p>'}</div>
</div></section>`;
}

function engineTile(r: EngineReading, s: Specimen, tz: string): string {
  if (r.status !== 'ok') {
    return `<article class="tile" aria-label="${e(r.label)}">
<h3>${e(r.label)} <span class="chip na">Not probed</span></h3>
<p class="mute">${e(r.reason ? `Not probed: ${r.reason}.` : 'Not probed for this room.')} Nothing here is estimated.</p></article>`;
  }
  return `<article class="tile" aria-label="${e(r.label)}">
<h3>${e(r.label)} <span class="chip ok">Observed</span></h3>
<div class="kv"><span>Cites ${e(s.domain ?? 'own site')}</span><b class="${r.citesDomain ? '' : ''}">${r.citesDomain ? 'Yes' : 'No'}</b>
${r.mentioned === undefined ? '' : `<span>Named in category answer</span><b>${r.mentioned ? 'Yes' : 'No'}</b>`}
<span>Sources cited</span><b>${r.citations.length}</b></div>
<p>${e(r.summary ?? r.answerExcerpt ?? '')}</p>
<details><summary>How we checked this</summary>
<p>Asked ${e(r.model ?? r.label)} on ${e(r.probedAt ? fmt(r.probedAt, tz) : 'n/a')}:</p>
<p class="mono">"${e(r.query ?? '')}"</p>
${r.categoryQuery ? `<p>Unbranded check: <span class="mono">"${e(r.categoryQuery)}"</span></p>` : ''}
${r.answerExcerpt && r.summary ? `<p>Answer excerpt: ${e(r.answerExcerpt)}</p>` : ''}
${r.citations.length ? `<ul>${r.citations.slice(0, 8).map((c) => `<li><a href="${e(c.url)}" rel="noopener noreferrer nofollow" target="_blank">${e(c.title || c.url)}</a></li>`).join('')}</ul>` : ''}
</details></article>`;
}

export function renderRoom(v: RoomView): string {
  const s = v.specimen;
  const c = s.content;
  const b = v.brand;
  const tz = v.timezone;
  const scan = c.scan;
  const menu = s.copy.menu?.length === 3 ? s.copy.menu : ROOM_MENU;
  const mail = (n: string, label: string) =>
    `<a href="mailto:${e(v.senderEmail)}?subject=${encodeURIComponent(`Re: ${s.copy.t1Subject}`)}&amp;body=${encodeURIComponent(`${n}\n\n(${s.id})`)}"><span class="n">${n}</span>${e(label)}</a>`;
  const fixBlock = (f: Specimen['content']['primaryFix'], primary: boolean) => `<div class="fix${primary ? ' lead' : ''}">
<span class="chip${primary ? ' bad' : ''}">${primary ? 'Fix this first' : 'Next'} | effort ${e(f.effort)}</span>
<h3>${e(f.title)}</h3><p>${e(f.why)}</p><ol>${f.steps.map((st) => `<li>${e(st)}</li>`).join('')}</ol></div>`;
  const eyebrow = `<div class="eyebrow">Prepared for ${e(s.firstName ? `${s.firstName} at ` : '')}${e(s.company)} | ${e(fmt(s.publishedAt, tz, false))}</div>`;
  const checks = [c.primaryFix, ...c.nextFixes];
  const evergreenBody = `<div class="hero">
${eyebrow}
<h1>${e(v.offer.roomTitle)} <em>for ${e(s.company)}.</em></h1>
<div class="signal"><span class="chip">Same checklist for everyone</span><br>${e(c.headline)}</div>
<p class="lede">${e(c.summary)}</p>
<div class="btns"><a class="btn primary" href="#h-checks">Start the checks</a><a class="btn" href="${e(v.roomUrl)}/brief.md" download>Download checklist (.md)</a></div>
</div>
<section aria-labelledby="h-checks-t" id="h-checks"><h2 id="h-checks-t">Six places customers judge you</h2><p class="h">Six checks, <em>one phone</em>, about six minutes.</p>
<ol class="checks">${checks.map((f, i) => `<li class="fix"><span class="chip">Check ${i + 1} of ${checks.length}</span><h3>${e(f.title)}</h3><ol>${f.steps.map((st) => `<li>${e(st)}</li>`).join('')}</ol><p class="why"><b>Why it matters:</b> ${e(f.why)}</p></li>`).join('')}</ol>
<p class="lede small">Stuck on one, or did not like an answer? That is normal, and it is exactly what the free checkup digs into.</p></section>
`;
  const quickWins = `<section aria-labelledby="h-fix"><h2 id="h-fix">${c.checkup ? 'Quick wins' : 'Fastest wins'}</h2><p class="h">What to fix <em>first</em>.</p>
${fixBlock(c.primaryFix, true)}
${c.nextFixes.length ? `<div class="fixes">${c.nextFixes.map((f) => fixBlock(f, false)).join('')}</div>` : ''}
</section>`;
  const researchBody = `<div class="hero">
<div class="eyebrow">Prepared for ${e(s.firstName ? `${s.firstName} at ` : '')}${e(s.company)} | ${e(fmt(s.publishedAt, tz, false))}</div>
<h1>${e(v.offer.roomTitle)} <em>for ${e(s.company)}.</em></h1>
<div class="signal"><span class="chip ${c.signalLabel === 'observed' ? 'ok' : ''}">${c.signalLabel === 'observed' ? 'Observed signal' : 'Starting point'}</span><br>${e(c.headline)}</div>
<p class="lede">${e(c.summary)}</p>
<div class="btns">${c.checkup ? `<a class="btn primary" href="#report">See the checkup</a><a class="btn" href="${e(v.roomUrl)}/brief.md" download>Download report (.md)</a>` : `<a class="btn primary" href="${e(v.roomUrl)}/brief.md" download>Download brief (.md)</a><a class="btn" href="${e(v.roomUrl)}/patch.jsonld" download>Download JSON-LD</a><button class="btn" type="button" data-copy>Copy JSON-LD</button>`}</div>
</div>
${c.checkup ? checkupSection(c.checkup, s.company, tz) : ''}
${c.checkup ? quickWins : ''}
<section aria-labelledby="h-engines"><h2 id="h-engines">AI search answers</h2><p class="h">What people hear when they <em>ask AI</em> about ${e(s.company)}.</p>
<div class="grid">${c.engines.map((r) => engineTile(r, s, tz)).join('')}</div></section>
${
  scan && scan.status === 'ok'
    ? `<section aria-labelledby="h-crawl"><h2 id="h-crawl">Website basics</h2><p class="h">Who is allowed to <em>read</em> the site.</p>
<div class="scroll"><table><thead><tr><th scope="col">Crawler</th><th scope="col">Owner</th><th scope="col">What it does</th><th scope="col">Access</th></tr></thead><tbody>
${scan.robots.aiBots.map((x) => `<tr><td class="mono">${e(x.bot)}</td><td>${e(x.owner)}</td><td>${e(x.purpose)}</td><td><span class="chip ${x.access === 'blocked' ? 'bad' : x.access === 'allowed' ? 'ok' : ''}">${e(x.access)}</span></td></tr>`).join('')}
</tbody></table></div>
<p class="lede small">robots.txt ${scan.robots.found ? 'found' : 'not found'} | llms.txt ${scan.llmsTxt ? 'present' : 'missing'} | sitemap ${scan.sitemap ? 'present' : 'missing'} | tap-to-call links ${scan.phoneLinks ? scan.phoneLinks : 'none found'}${scan.responseMs ? ` | homepage answered in ${scan.responseMs} ms` : ''}</p></section>`
    : ''
}
${c.checkup ? '' : quickWins}
<section aria-labelledby="h-schema"><h2 id="h-schema">Structured data</h2><p class="h">A patch you can <em>paste today</em>.</p>
<div class="two"><div>
<p>Found on the site today: ${scan?.jsonLdTypes.length ? scan.jsonLdTypes.map((t) => `<span class="chip">${e(t)}</span>`).join(' ') : '<span class="chip bad">none</span>'}</p>
${scan?.jsonLdErrors ? `<p>${scan.jsonLdErrors} block(s) failed to parse.</p>` : ''}
<p class="lede">The patch on the right is a single Schema.org <span class="mono">@graph</span> that ties the business, the website, its services and service area to stable ids. Paste it into the site <span class="mono">&lt;head&gt;</span> as one <span class="mono">application/ld+json</span> script and validate it.</p>
<div class="btns"><button class="btn primary" type="button" data-copy>Copy JSON-LD</button><a class="btn" href="${e(v.roomUrl)}/patch.jsonld" download>Download .jsonld</a></div>
</div>
<pre class="mono" id="jsonld" tabindex="0" aria-label="JSON-LD patch">${e(c.jsonLd)}</pre></div></section>
`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="${e(b.palette.paper)}">
<title>${e(v.offer.roomTitle)} | ${e(s.company)}</title>
<meta property="og:title" content="${e(`${v.offer.roomTitle} for ${s.company}`)}">
<meta property="og:description" content="${e(`Private ${v.offer.roomTitle.toLowerCase()} prepared by ${b.name}. Ungated, archives automatically.`)}">
${css(b, v.nonce)}
</head><body>
<header class="top"><div class="wrap">
${brandMark(b)}<span class="pill mono hide-sm">Spread ${e(s.id)}</span>
<span class="spacer"></span>
${v.preview ? '<span class="pill preview">Owner preview, not tracked</span>' : ''}
<span class="pill mono" role="timer" aria-live="off"><span class="dot" aria-hidden="true"></span><span id="countdown" data-expires="${s.expiresAt}">Live until ${e(fmt(s.expiresAt, tz))}</span></span>
</div></header>
<main class="wrap">
${c.mode === 'evergreen' ? evergreenBody : researchBody}
<section aria-labelledby="h-next"><h2 id="h-next">Next step</h2><p class="h">If this is useful, <em>reply with a number</em>.</p>
<div class="menu">${menu.map((label, i) => mail(`0${i + 1}`, label)).join('')}</div>
<div class="cta"><div class="eyebrow">The free checkup</div><h3>Six places customers judge you. <em>One clear report.</em></h3>
<p>${c.checkup ? 'This report is the quick version, run from public data. The full checkup goes further: Google Maps positions across your whole service area, every major listing, owner replies to reviews, social activity and ad presence, and a walkthrough of what to do first.' : c.mode === 'evergreen' ? 'Rather not do it yourself? We run all six for you with real readings on your business: Google Maps, your website, reviews, listings across the web, AI search answers, and social and ad presence.' : 'This room covers what we could check from outside. The full checkup also covers Google Maps and your Business Profile, reviews, listings across the web, and social and ad presence.'} Free, delivered within 2 business days, no call required.</p>
<div class="btns"><a class="btn primary" href="mailto:${e(v.senderEmail)}?subject=${encodeURIComponent(`Free checkup for ${s.company}`)}&amp;body=${encodeURIComponent(`Yes, please run the full free checkup for ${s.company}.\n\n(${s.id})`)}">Get my free checkup</a>${b.bookingUrl ? `<a class="btn" href="${e(b.bookingUrl)}" rel="noopener" target="_blank">Book 30 minutes with the founder</a>` : ''}</div></div>
</section>
${
  c.sources.length
    ? `<section aria-labelledby="h-src"><h2 id="h-src">Sources the engines cited</h2><details><summary>${c.sources.length} sources</summary><ul>${c.sources
        .map((x) => `<li><a href="${e(x.url)}" rel="noopener noreferrer nofollow" target="_blank">${e(x.title || x.url)}</a></li>`)
        .join('')}</ul></details></section>`
    : ''
}
<section aria-labelledby="h-b"><h2 id="h-b">${c.mode === 'evergreen' ? 'About this checklist' : 'How we checked this'}</h2><p>${e(c.boundaries)}</p>
${c.mode === 'evergreen' ? '' : `<p class="lede">Method: public pages were read with plain HTTP GET requests only.${c.checkup ? ' Google Maps and review data came from the Google Places API, attributed to Google Maps.' : ''} Answer engines were asked the exact questions shown, live, on the dates shown. ${c.generatedBy !== 'template' ? `Summaries were written with ${c.generatedBy === 'muse' ? 'Muse Ember 1.1' : 'Claude'} from those observations and checked against them.` : 'Summaries were generated from templates over those observations.'}</p>`}</section>
</main>
<footer><div class="wrap">${brandMark(b)}<br><b>You own every account. Zero ad-spend markup.</b><br>${e(b.address)}${b.website ? ` | <a href="${e(b.website)}" rel="noopener" target="_blank">${e(b.website.replace(/^https?:\/\//, ''))}</a>` : ''}<br>This page sets no cookies and loads nothing from other sites. Opening it is counted once, without your IP address or browser details. It is not indexed by search engines and archives itself on ${e(fmt(s.expiresAt, tz))}.</div></footer>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script nonce="${v.nonce}">
(()=>{const P=${v.preview ? 'true' : 'false'},U=${JSON.stringify(v.roomUrl)},S=Math.random().toString(36).slice(2,10),T0=Date.now();
const send=(type,data)=>{if(P)return;try{navigator.sendBeacon(U+'/event',JSON.stringify({type,sid:S,...(data||{})}))}catch(_){}};
const cd=document.getElementById('countdown'),exp=+cd.dataset.expires;
const tick=()=>{const ms=exp-Date.now();if(ms<=0){cd.textContent='Archiving now';return}const h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4);cd.textContent=(h>=1?h+'h '+String(m).padStart(2,'0')+'m':m+'m')+' left'};tick();setInterval(tick,30000);
const toast=(t)=>{const el=document.getElementById('toast');el.textContent=t;el.classList.add('on');setTimeout(()=>el.classList.remove('on'),1800)};
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(document.getElementById('jsonld').textContent);toast('JSON-LD copied');send('copy_jsonld')}catch(_){toast('Select the code and copy it')}}));
let maxS=0,engaged=false,vis=document.visibilityState==='visible'?Date.now():0,dwell=0;
const depth=()=>{const h=document.documentElement;const d=Math.round(100*(scrollY+innerHeight)/Math.max(h.scrollHeight,1));if(d>maxS)maxS=Math.min(100,d);if(!engaged&&(maxS>=45||dwell+(vis?Date.now()-vis:0)>9000)){engaged=true;send('engaged',{scroll:maxS})}};
addEventListener('scroll',depth,{passive:true});setInterval(depth,3000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){if(vis){dwell+=Date.now()-vis;vis=0}send('leave',{scroll:maxS,dwell})}else vis=Date.now()});
addEventListener('pagehide',()=>{if(vis){dwell+=Date.now()-vis;vis=0}send('leave',{scroll:maxS,dwell})});
})();
</script>
</body></html>`;
}

function simplePage(b: Brand, nonce: string, title: string, body: string, fontPrefix = '_f/'): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="${e(b.palette.paper)}"><title>${e(title)}</title>${css(b, nonce, fontPrefix)}</head>
<body><main class="wrap narrow">${brandMark(b)}<div class="gap" aria-hidden="true"></div>${body}</main></body></html>`;
}

export function renderGone(input: { brand: Brand; nonce: string; id: string; company: string; archivedAt: number; senderEmail: string; tz: string }): string {
  return simplePage(
    input.brand,
    input.nonce,
    'Room archived',
    `<div class="eyebrow">Spread ${e(input.id)}</div>
<h1>This room was archived.</h1>
<p class="lede">The ${e(input.company)} room closed on ${e(fmt(input.archivedAt, input.tz))}. Rooms are temporary by design, so nothing lingers on the open web.</p>
<div class="btns"><a class="btn primary" href="mailto:${e(input.senderEmail)}?subject=${encodeURIComponent(`Regenerate ${input.id}`)}&amp;body=${encodeURIComponent('Please send a fresh room.')}">Ask for a fresh room</a></div>
<p class="lede">Replying 01 to the original email still gets you the files.</p>`,
  );
}

export function renderUnknown(b: Brand, nonce: string): string {
  return simplePage(b, nonce, 'Not found', `<h1>Nothing here.</h1><p class="lede">This link is not active.</p>`);
}

export function renderUnsubscribe(b: Brand, nonce: string, state: 'confirm' | 'done' | 'invalid', action: string): string {
  const up = '../_f/';
  if (state === 'done') return simplePage(b, nonce, 'Unsubscribed', `<h1>Done.</h1><p class="lede">You will not get another email from ${e(b.name)}. Sorry for the bother.</p>`, up);
  if (state === 'invalid') return simplePage(b, nonce, 'Link expired', `<h1>That link did not check out.</h1><p class="lede">Reply to the email with "unsubscribe" and it will be handled by a person.</p>`, up);
  return simplePage(
    b,
    nonce,
    'Unsubscribe',
    `<h1>Stop these emails?</h1><p class="lede">One click and ${e(b.name)} will not contact this address again.</p><form method="post" action="${e(action)}"><div class="btns"><button class="btn primary" type="submit" name="confirm" value="1">Unsubscribe</button></div></form>`,
    up,
  );
}
