// Public Specimen Room, the archival receipt (410) and the unsubscribe pages.
// Zero cookies, zero third-party requests, no fonts or scripts from other origins, noindex everywhere.
import type { Brand, Offer, Specimen, EngineReading } from './types.ts';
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

function css(b: Brand, nonce: string): string {
  const p = b.palette;
  return `<style nonce="${nonce}">
:root{--bg:${p.night};--panel:color-mix(in oklab,${p.night} 88%,${p.nightInk});--line:color-mix(in oklab,${p.nightInk} 16%,transparent);--ink:${p.nightInk};--mute:color-mix(in oklab,${p.nightInk} 64%,transparent);--a1:${p.accent};--a2:${p.accent2};--a3:${p.accent3};--ok:#5fbf7f;--warn:${p.accent3};--bad:#e2604a;color-scheme:dark}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;text-rendering:optimizeLegibility}
a{color:inherit}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-feature-settings:"tnum"}
.rule{height:3px;background:linear-gradient(90deg,var(--a1),var(--a2),var(--a3))}
.wrap{max-width:1080px;margin:0 auto;padding:0 20px}
header.top{position:sticky;top:0;z-index:5;backdrop-filter:blur(14px);background:color-mix(in oklab,var(--bg) 82%,transparent);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;gap:12px;min-height:56px;flex-wrap:wrap}
.brand{font-weight:650;letter-spacing:.01em}
.pill{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:12px;white-space:nowrap}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 0 var(--ok);animation:pulse 2s infinite}
@keyframes pulse{70%{box-shadow:0 0 0 7px transparent}}
@media (prefers-reduced-motion:reduce){.pill .dot{animation:none}*{scroll-behavior:auto!important}}
.spacer{flex:1}
.preview{background:var(--a3);color:#111;border-color:transparent;font-weight:650}
.hero{padding:56px 0 28px}
.eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
h1{font-size:clamp(30px,5vw,52px);line-height:1.06;margin:12px 0 18px;letter-spacing:-.02em;text-wrap:balance}
.signal{border-left:3px solid var(--a3);padding:12px 18px;background:var(--panel);border-radius:0 12px 12px 0;font-size:clamp(17px,2.2vw,21px);line-height:1.45;text-wrap:pretty;max-width:860px}
.chip{display:inline-block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;border-radius:6px;padding:3px 7px;border:1px solid var(--line);color:var(--mute);vertical-align:middle}
.chip.ok{color:var(--ok);border-color:color-mix(in oklab,var(--ok) 50%,transparent)}
.chip.na{color:var(--mute)}
.chip.bad{color:var(--bad);border-color:color-mix(in oklab,var(--bad) 50%,transparent)}
.lede{color:var(--mute);max-width:760px;margin:16px 0 0}
section{padding:34px 0;border-top:1px solid var(--line)}
h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);margin:0 0 18px;font-weight:600}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:14px}
.tile{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px;container-type:inline-size}
.tile h3{margin:0;font-size:18px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.kv{display:grid;grid-template-columns:1fr auto;gap:4px 10px;font-size:13px;color:var(--mute)}
.kv b{color:var(--ink);font-weight:600}
.tile p{margin:0;font-size:14.5px;line-height:1.55}
details{font-size:13px;color:var(--mute)}
details summary{cursor:pointer;color:var(--ink);list-style:none}
details summary::-webkit-details-marker{display:none}
details summary::before{content:"+ ";font-family:ui-monospace,monospace}
details[open] summary::before{content:"- "}
details ul{padding-left:18px;margin:8px 0 0;word-break:break-word}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);font-weight:600}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:12px}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:18px}
pre{margin:0;background:#0007;border:1px solid var(--line);border-radius:12px;padding:16px;overflow:auto;max-height:440px;font-size:12.5px;line-height:1.55}
.btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.btn{appearance:none;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:999px;padding:11px 18px;font:600 14px/1 inherit;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:8px;min-height:44px}
.btn.primary{background:var(--ink);color:var(--bg);border-color:transparent}
.btn:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--a3);outline-offset:3px}
.fix{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px}
.fix h3{margin:0 0 6px;font-size:19px}
.fix ol{margin:10px 0 0;padding-left:20px}
.fixes{display:grid;gap:12px;margin-top:12px}
.menu{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px}
.menu a{display:block;text-decoration:none;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px;min-height:44px}
.menu a:hover{border-color:var(--a3)}
.menu .n{font-family:ui-monospace,monospace;color:var(--a3);font-size:13px;display:block;margin-bottom:4px}
footer{padding:34px 0 60px;color:var(--mute);font-size:13px;border-top:1px solid var(--line)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.toast{position:fixed;left:50%;bottom:22px;translate:-50% 0;background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:999px;font-weight:600;font-size:14px;opacity:0;transition:opacity .2s}
.toast.on{opacity:1}
@media (max-width:520px){.hero{padding:36px 0 20px}header.top .wrap{gap:8px;padding-block:8px}}
@media print{header.top,.btns,.menu{display:none}body{background:#fff;color:#111}.tile,.fix,pre{background:#fff}}
</style>`;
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
  const mail = (n: string, label: string) =>
    `<a href="mailto:${e(v.senderEmail)}?subject=${encodeURIComponent(`Re: ${s.copy.t1Subject}`)}&amp;body=${encodeURIComponent(`${n}\n\n(${s.id})`)}"><span class="n">${n}</span>${e(label)}</a>`;
  const fixBlock = (f: Specimen['content']['primaryFix'], primary: boolean) => `<div class="fix">
<span class="chip">${primary ? 'Highest leverage' : 'Next'} | effort ${e(f.effort)}</span>
<h3>${e(f.title)}</h3><p>${e(f.why)}</p><ol>${f.steps.map((st) => `<li>${e(st)}</li>`).join('')}</ol></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="${e(b.palette.night)}">
<title>${e(v.offer.roomTitle)} | ${e(s.company)}</title>
<meta property="og:title" content="${e(`${v.offer.roomTitle} for ${s.company}`)}">
<meta property="og:description" content="${e(`Private ${v.offer.roomTitle.toLowerCase()} prepared by ${b.name}. Ungated, archives automatically.`)}">
${css(b, v.nonce)}
</head><body>
<div class="rule" aria-hidden="true"></div>
<header class="top"><div class="wrap">
<span class="brand">${e(b.name)}</span><span class="pill mono">Specimen ${e(s.id)}</span>
<span class="spacer"></span>
${v.preview ? '<span class="pill preview">Owner preview, not tracked</span>' : ''}
<span class="pill mono" role="timer" aria-live="off"><span class="dot" aria-hidden="true"></span><span id="countdown" data-expires="${s.expiresAt}">Live until ${e(fmt(s.expiresAt, tz))}</span></span>
</div></header>
<main class="wrap">
<div class="hero">
<div class="eyebrow">Prepared for ${e(s.firstName ? `${s.firstName} at ` : '')}${e(s.company)} | ${e(fmt(s.publishedAt, tz, false))}</div>
<h1>${e(v.offer.roomTitle)}</h1>
<div class="signal"><span class="chip ${c.signalLabel === 'observed' ? 'ok' : ''}">${c.signalLabel === 'observed' ? 'Observed signal' : 'Starting point'}</span><br>${e(c.headline)}</div>
<p class="lede">${e(c.summary)}</p>
<div class="btns"><a class="btn primary" href="${e(v.roomUrl)}/brief.md" download>Download brief (.md)</a><a class="btn" href="${e(v.roomUrl)}/patch.jsonld" download>Download JSON-LD</a><button class="btn" type="button" data-copy>Copy JSON-LD</button></div>
</div>
<section aria-labelledby="h-engines"><h2 id="h-engines">Answer engine readout</h2>
<div class="grid">${c.engines.map((r) => engineTile(r, s, tz)).join('')}</div></section>
${
  scan && scan.status === 'ok'
    ? `<section aria-labelledby="h-crawl"><h2 id="h-crawl">AI crawler access, from robots.txt</h2>
<div class="scroll"><table><thead><tr><th scope="col">Crawler</th><th scope="col">Owner</th><th scope="col">What it does</th><th scope="col">Access</th></tr></thead><tbody>
${scan.robots.aiBots.map((x) => `<tr><td class="mono">${e(x.bot)}</td><td>${e(x.owner)}</td><td>${e(x.purpose)}</td><td><span class="chip ${x.access === 'blocked' ? 'bad' : x.access === 'allowed' ? 'ok' : ''}">${e(x.access)}</span></td></tr>`).join('')}
</tbody></table></div>
<p class="lede">robots.txt ${scan.robots.found ? 'found' : 'not found'} | llms.txt ${scan.llmsTxt ? 'present' : 'missing'} | sitemap ${scan.sitemap ? 'present' : 'missing'} | ${scan.responseMs ? `homepage answered in ${scan.responseMs} ms` : ''}</p></section>`
    : ''
}
<section aria-labelledby="h-fix"><h2 id="h-fix">What to fix first</h2>
${fixBlock(c.primaryFix, true)}
${c.nextFixes.length ? `<div class="fixes">${c.nextFixes.map((f) => fixBlock(f, false)).join('')}</div>` : ''}
</section>
<section aria-labelledby="h-schema"><h2 id="h-schema">Structured data</h2>
<div class="two"><div>
<p>Found on the site today: ${scan?.jsonLdTypes.length ? scan.jsonLdTypes.map((t) => `<span class="chip">${e(t)}</span>`).join(' ') : '<span class="chip bad">none</span>'}</p>
${scan?.jsonLdErrors ? `<p>${scan.jsonLdErrors} block(s) failed to parse.</p>` : ''}
<p class="lede">The patch on the right is a single Schema.org <span class="mono">@graph</span> that ties the business, the website, its services and service area to stable ids. Paste it into the site <span class="mono">&lt;head&gt;</span> as one <span class="mono">application/ld+json</span> script and validate it.</p>
<div class="btns"><button class="btn primary" type="button" data-copy>Copy JSON-LD</button><a class="btn" href="${e(v.roomUrl)}/patch.jsonld" download>Download .jsonld</a></div>
</div>
<pre class="mono" id="jsonld" tabindex="0" aria-label="JSON-LD patch">${e(c.jsonLd)}</pre></div></section>
<section aria-labelledby="h-next"><h2 id="h-next">If this is useful, reply with a number</h2>
<div class="menu">${mail('01', 'Send me the raw brief')}${mail('02', '15-minute working review')}${mail('03', 'Archive now, no more emails')}</div>
${b.bookingUrl ? `<div class="btns"><a class="btn" href="${e(b.bookingUrl)}" rel="noopener" target="_blank">Or pick a time directly</a></div>` : ''}
</section>
${
  c.sources.length
    ? `<section aria-labelledby="h-src"><h2 id="h-src">Sources the engines cited</h2><details><summary>${c.sources.length} sources</summary><ul>${c.sources
        .map((x) => `<li><a href="${e(x.url)}" rel="noopener noreferrer nofollow" target="_blank">${e(x.title || x.url)}</a></li>`)
        .join('')}</ul></details></section>`
    : ''
}
<section aria-labelledby="h-b"><h2 id="h-b">Boundaries</h2><p>${e(c.boundaries)}</p>
<p class="lede">Method: public pages were read with plain HTTP GET requests only. Answer engines were asked the exact questions shown, live, on the dates shown. ${c.generatedBy === 'claude' ? 'Summaries were written with Claude from those observations and checked against them.' : 'Summaries were generated from templates over those observations.'}</p></section>
</main>
<footer><div class="wrap">${e(b.name)} | ${e(b.address)}<br>This page sets no cookies and loads nothing from other sites. Opening it is counted once, without your IP address or browser details. It is not indexed by search engines and archives itself on ${e(fmt(s.expiresAt, tz))}.</div></footer>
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

function simplePage(b: Brand, nonce: string, title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${e(title)}</title>${css(b, nonce)}</head>
<body><div class="rule" aria-hidden="true"></div><main class="wrap" style="max-width:640px;padding-top:72px;padding-bottom:72px">${body}</main></body></html>`;
}

export function renderGone(input: { brand: Brand; nonce: string; id: string; company: string; archivedAt: number; senderEmail: string; tz: string }): string {
  return simplePage(
    input.brand,
    input.nonce,
    'Room archived',
    `<div class="eyebrow">${e(input.brand.name)} | Specimen ${e(input.id)}</div>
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
  if (state === 'done') return simplePage(b, nonce, 'Unsubscribed', `<h1>Done.</h1><p class="lede">You will not get another email from ${e(b.name)}. Sorry for the bother.</p>`);
  if (state === 'invalid') return simplePage(b, nonce, 'Link expired', `<h1>That link did not check out.</h1><p class="lede">Reply to the email with "unsubscribe" and it will be handled by a person.</p>`);
  return simplePage(
    b,
    nonce,
    'Unsubscribe',
    `<h1>Stop these emails?</h1><p class="lede">One click and ${e(b.name)} will not contact this address again.</p><form method="post" action="${e(action)}"><button class="btn primary" type="submit" name="confirm" value="1">Unsubscribe</button></form>`,
  );
}
