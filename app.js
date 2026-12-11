/* Pimento Works - Unified Interactive Application (Dependency-Free) */
(() => {
  const doc = document.documentElement;
  doc.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const money = (n) => (n < 0 ? '-$' : '$') + Math.round(Math.abs(n)).toLocaleString('en-US');
  const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());

  const EDGE_API = (new URLSearchParams(location.search).get('edge') || window.PIMENTO_EDGE_API || doc.dataset.edge || '').replace(/\/$/, '');
  const TURNSTILE_KEY = (doc.dataset.turnstile || '').trim();

  /* ---------- Shared Turnstile & Edge /api/lead Helper ---------- */
  let tsLoad = null;
  const tsWidgets = new WeakMap();
  const mountTurnstile = async (container, theme = 'light') => {
    if (!TURNSTILE_KEY || !EDGE_API || !container) return;
    const slot = container.querySelector('[data-turnstile-slot]');
    if (!slot || tsWidgets.has(slot)) return;
    tsLoad ||= new Promise((resolve) => {
      const existing = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
      if (existing) { existing.addEventListener('load', resolve, { once: true }); return; }
      const sc = document.createElement('script');
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      sc.async = true;
      sc.onload = resolve;
      sc.onerror = resolve;
      document.head.appendChild(sc);
    });
    await tsLoad;
    try {
      if (self.turnstile && !tsWidgets.has(slot)) {
        tsWidgets.set(slot, self.turnstile.render(slot, { sitekey: TURNSTILE_KEY, theme, size: slot.dataset.turnstileSize || 'flexible' }));
      }
    } catch { /* edge enforces Turnstile server-side if unavailable */ }
  };

  const getTurnstileToken = (container) => {
    const slot = container && container.querySelector('[data-turnstile-slot]');
    const id = slot && tsWidgets.get(slot);
    try { return id !== undefined && self.turnstile ? (self.turnstile.getResponse(id) || '') : ''; } catch { return ''; }
  };

  const postLead = async (payload, container) => {
    if (!EDGE_API) return { ok: true, offline: true };
    const res = await fetch(`${EDGE_API}/api/lead`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        landingPage: window.pimentoLandingPage,
        turnstileToken: getTurnstileToken(container)
      })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, error: data.error || '' };
  };

  /* ---------- Paid-landing attribution (gclid / UTM) + conversion events ---------- */
  // Click IDs or paid-search UTM tags identify Google Ads visits to the checkup page.
  // Click IDs and UTM params are kept for the session and sent with the lead as plan text.
  const ATTR_KEYS = ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  const attribution = (() => {
    let saved = {};
    try { saved = JSON.parse(sessionStorage.getItem('pw_attr') || '{}') || {}; } catch { saved = {}; }
    const qs = new URLSearchParams(location.search);
    const fresh = {};
    ATTR_KEYS.forEach((k) => { const v = (qs.get(k) || '').trim().slice(0, 200); if (v) fresh[k] = v; });
    const merged = Object.keys(fresh).length ? { ...fresh, landing: location.pathname } : saved;
    try { if (Object.keys(fresh).length) sessionStorage.setItem('pw_attr', JSON.stringify(merged)); } catch { /* private mode */ }
    return merged;
  })();
  const landingPage = (doc.dataset.landing || '').trim();
  const googleAdsVisit = attribution.gclid || attribution.gbraid || attribution.wbraid ||
    (/^google$/i.test(attribution.utm_source) && /^(cpc|ppc|paid[-_ ]?search)$/i.test(attribution.utm_medium));
  const LANDING = landingPage === 'free-checkup' && googleAdsVisit ? 'google-ads' : landingPage;
  const attributionText = () => {
    const parts = Object.entries(attribution).map(([k, v]) => `${k}: ${v}`);
    return parts.length ? `Attribution\n${parts.join('\n')}` : '';
  };
  const leadSource = (fallback) => (LANDING ? `${LANDING}-${fallback.replace(/^homepage-/, '')}` : fallback);
  const trackLeadEvent = (step) => {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'checkup_lead', checkup_step: step, landing: LANDING || 'homepage' });
    const sendTo = (doc.dataset.gadsSendTo || '').trim();
    if (step === 'step1' && sendTo && typeof window.gtag === 'function') {
      window.gtag('event', 'conversion', { send_to: sendTo });
    }
  };

  /* Landing CTAs jump to the form and put the cursor in the first field. */
  $$('[data-lp-jump]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const target = $('#start');
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      setTimeout(() => $('#fsite')?.focus({ preventScroll: true }), reduce ? 0 : 450);
    });
  });

  /* ---------- Keyboard Arrow Navigation Helper for Tablists ---------- */
  const wireTablistKeys = (tabs, onSelect) => {
    tabs.forEach((tab, idx) => {
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          const next = (idx + 1) % tabs.length;
          onSelect(next, true);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = (idx - 1 + tabs.length) % tabs.length;
          onSelect(prev, true);
        }
      });
    });
  };

  /* ---------- Fullscreen Mobile Menu ---------- */
  const menuBtn = $('#menuBtn');
  const menu = $('#menu');
  if (menuBtn && menu) {
    const isMenuOpen = () => doc.classList.contains('menu-open');
    const setMenu = (open) => {
      doc.classList.toggle('menu-open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.setAttribute('aria-hidden', String(!open));
      if ('inert' in menu) menu.inert = !open;
      if (open) setTimeout(() => $('a', menu)?.focus(), 180);
    };
    if ('inert' in menu) menu.inert = true;
    menuBtn.addEventListener('click', () => setMenu(!isMenuOpen()));
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isMenuOpen()) { setMenu(false); menuBtn.focus(); }
    });
    $$('a[href^="#"]', menu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  }

  /* ---------- Embedded Book-a-Call Calendar Dropdown ---------- */
  const bookDialog = $('#bookDialog');
  const bookIframe = $('#bookIframe');
  if (bookDialog && bookIframe) {
    const openBookDialog = () => {
      if (!bookIframe.getAttribute('src') && bookIframe.dataset.src) {
        bookIframe.setAttribute('src', bookIframe.dataset.src);
      }
      if (!bookDialog.open) bookDialog.showModal();
    };
    const closeBookDialog = () => {
      if (bookDialog.open) bookDialog.close();
    };
    $$('[data-book-open], [data-open-book]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openBookDialog();
      });
    });
    $$('a[href^="https://calendar.app.google/"]').forEach((link) => {
      if (link.closest('#bookDialog')) return;
      link.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        openBookDialog();
      });
    });
    $$('[data-book-close]', bookDialog).forEach((btn) => btn.addEventListener('click', closeBookDialog));
    bookDialog.addEventListener('click', (e) => {
      if (e.target === bookDialog) closeBookDialog();
    });
  }

  /* ---------- Scroll Reveals (About & Subpages) ---------- */
  const rises = $$('.rise');
  if (rises.length) {
    if (reduce || !('IntersectionObserver' in window)) {
      rises.forEach((el) => el.classList.add('is-in'));
    } else {
      const rev = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        rev.unobserve(e.target);
      }), { threshold: 0.12 });
      rises.forEach((el) => rev.observe(el));
    }
  }
  const introSec = $('#intro');
  if (introSec) {
    if (reduce) introSec.classList.add('is-in');
    else new IntersectionObserver(([e]) => { if (e.isIntersecting) introSec.classList.add('is-in'); }, { threshold: 0.15 }).observe(introSec);
  }

  /* ---------- Georgia Reach Route Map (/about/) ---------- */
  const reach = $('#reach');
  const reachPath = $('#reachPath');
  if (reach && reachPath) {
    const svg = reachPath.ownerSVGElement;
    const walker = $('#reachWalker');
    const len = reachPath.getTotalLength();
    const stops = $$('.reach__stop', svg);
    const stopItems = $$('.reach__stops li', reach);
    const at = stops.map((g) => {
      const m = g.getAttribute('transform').match(/(-?[\d.]+)[ ,]+(-?[\d.]+)/);
      const x = +m[1], y = +m[2];
      let best = 0, bd = Infinity;
      for (let l = 0; l <= len; l += len / 360) {
        const pt = reachPath.getPointAtLength(l);
        const d = (pt.x - x) ** 2 + (pt.y - y) ** 2;
        if (d < bd) { bd = d; best = l; }
      }
      return best / len;
    });
    reachPath.style.strokeDasharray = len;
    const setReach = (p) => {
      reachPath.style.strokeDashoffset = len * (1 - p);
      stops.forEach((g, i) => {
        const on = p >= at[i] - 0.015;
        g.classList.toggle('is-on', on);
        if (stopItems[i]) stopItems[i].classList.toggle('is-on', on);
      });
      if (walker) {
        const pt = reachPath.getPointAtLength(len * p);
        const ctm = svg.getScreenCTM();
        const box = walker.parentElement.getBoundingClientRect();
        if (ctm) {
          walker.style.transform = `translate(${pt.x * ctm.a + ctm.e - box.left}px, ${pt.y * ctm.d + ctm.f - box.top}px)`;
        }
        walker.style.opacity = p > 0.01 && p < 0.99 ? 1 : 0;
      }
    };
    const onReach = () => {
      if (reduce) return setReach(1);
      const r = reach.getBoundingClientRect();
      setReach(clamp((innerHeight * 0.85 - r.top) / (r.height * 0.72)));
    };
    addEventListener('scroll', () => requestAnimationFrame(onReach), { passive: true });
    addEventListener('resize', () => requestAnimationFrame(onReach));
    onReach();
  }

  /* ---------- Horizontal Playbooks Rail (/about/) ---------- */
  const rail = $('#rail');
  if (rail) {
    const cardWidth = () => ($('.case', rail)?.getBoundingClientRect().width || 320) + 24;
    const scrollRail = (dir) => rail.scrollBy({ left: dir * cardWidth(), behavior: reduce ? 'auto' : 'smooth' });
    $('#prevRail')?.addEventListener('click', () => scrollRail(-1));
    $('#nextRail')?.addEventListener('click', () => scrollRail(1));
  }

  /* ---------- Interactive Hero 5x5 Local Radar Instrument ---------- */
  const heroRadarCard = $('#heroRadarCard');
  const heroRadarGrid = $('#heroRadarGrid');
  if (heroRadarCard && heroRadarGrid) {
    // Exact 25-point Decatur HVAC baseline from studio/data.js
    const GRID_RANKS = [
      9, 7, 6, 7, 10,
      7, 5, 3, 5, 8,
      8, 2, 3, 3, 9,
      9, 6, 6, 8, 11,
      11, 8, 9, 10, 12
    ];
    let activeBizName = 'Peachtree Comfort HVAC';
    let activeCity = 'Decatur';
    let gridPlaces = [
      'N Druid Hills & Clairmont', 'Toco Hills Pkwy', 'Lawrenceville Hwy', 'Scott Blvd & N Decatur', 'N Decatur & DeKalb Ind',
      'Emory Village', 'Church St & Sycamore', 'Downtown Decatur HQ', 'Avondale Estates', 'Covington Hwy North',
      'Candler Park', 'W Ponce & Commerce', 'Agnes Scott / S Candler', 'Columbia Dr & College', 'Memorial Dr Corridor',
      'Kirkwood Village', 'Oakhurst Square', 'McDonough & W Trinity', 'Midway Woods', 'Belvedere Park',
      'East Lake Golf', '2nd Ave & Glenwood', 'Candler Rd & Glenwood', 'Snapfinger West', 'I-20 East Exit'
    ];
    const buildLocalPlaces = (city) => [
      `2 mi NW of ${city}`, `2 mi NNW of ${city}`, `2 mi North of ${city}`, `2 mi NNE of ${city}`, `2 mi NE of ${city}`,
      `1 mi West of ${city}`, `1 mi NW of ${city}`, `North ${city} (1 mi)`, `1 mi NE of ${city}`, `1 mi East of ${city}`,
      `West ${city}`, `Westside ${city}`, `Downtown ${city}`, `Eastside ${city}`, `East ${city}`,
      `1 mi SW of ${city}`, `South-West ${city}`, `South ${city} (1 mi)`, `South-East ${city}`, `1 mi SE of ${city}`,
      `2 mi SW of ${city}`, `2 mi SSW of ${city}`, `2 mi South of ${city}`, `2 mi SSE of ${city}`, `2 mi SE of ${city}`
    ];
    const pinTier = (r) => (r <= 3 ? 'top' : r <= 7 ? 'mid' : 'low');

    let activePin = 12; // Center of town (#3)
    const renderRadar = () => {
      heroRadarGrid.innerHTML = GRID_RANKS.map((r, i) => `
        <button type="button" class="r-pin r-pin--${pinTier(r)} ${i === activePin ? 'is-on' : ''}" data-pin="${i}" aria-label="${activeBizName} at ${gridPlaces[i]}: ranked number ${r} on Google Maps">
          ${r}
        </button>
      `).join('');

      const rank = GRID_RANKS[activePin];
      const tier = pinTier(rank);
      const rrRank = $('#rrRank');
      const rrPlace = $('#rrPlace');
      const rrNote = $('#rrNote');
      if (rrRank) {
        rrRank.textContent = `#${rank}`;
        rrRank.className = `radar-readout__pin is-${tier}`;
      }
      if (rrPlace) rrPlace.textContent = gridPlaces[activePin];
      if (rrNote) {
        rrNote.textContent = rank <= 3
          ? `${activeBizName} is in the Top 3 here (where most calls go). Only 4 of 25 spots around ${activeCity} make Top 3.`
          : rank <= 7
            ? `${activeBizName} ranks #${rank} here (buried below Top 3). Most searchers tap a competitor before scrolling this far.`
            : `${activeBizName} ranks #${rank} here (virtually invisible on phones). Nearby buyers call top-3 rivals instead.`;
      }

      $$('[data-pin]', heroRadarGrid).forEach((btn) => {
        btn.addEventListener('click', () => {
          activePin = +btn.dataset.pin;
          renderRadar();
        });
      });
    };
    renderRadar();

    // Privacy-safe edge city localization (zero browser popup, keeps Demo Data label)
    const applyGeo = (geo) => {
      if (!geo || !geo.city || String(geo.city).toLowerCase() === 'decatur') return false;
      activeBizName = 'Sample HVAC Shop';
      activeCity = String(geo.city);
      const region = geo.region ? String(geo.region) : '';
      const locLabel = region ? `${activeCity}, ${region}` : activeCity;
      const bizNameEl = $('#radarBizName');
      const bizCityEl = $('#radarBizCity');
      const explainBizEl = $('#radarExplainBiz');
      const aiPromptEl = $('#radarAiPrompt');
      if (bizNameEl) bizNameEl.textContent = activeBizName;
      if (bizCityEl) bizCityEl.textContent = locLabel;
      if (explainBizEl) explainBizEl.textContent = activeBizName;
      if (aiPromptEl) aiPromptEl.textContent = `\u201CBest emergency AC repair near ${activeCity}?\u201D`;
      gridPlaces = buildLocalPlaces(activeCity);
      renderRadar();
      return true;
    };
    const geoPromise = EDGE_API
      ? fetch(`${EDGE_API}/api/geo`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null);
    geoPromise
      .then((geo) => {
        if (applyGeo(geo)) return;
        return fetch('https://get.geojs.io/v1/ip/geo.json')
          .then((r) => (r.ok ? r.json() : null))
          .then((fb) => applyGeo(fb))
          .catch(() => {});
      })
      .catch(() => { /* silently keep Decatur, GA fixture */ });

    // 3-lens switcher (Map Radar / AI Search / Mobile Speed)
    const lenses = $$('[data-lens]', heroRadarCard);
    const lensPanels = { map: $('#lensMap'), ai: $('#lensAi'), web: $('#lensWeb') };
    const selectLens = (idx, focus = false) => {
      lenses.forEach((b, i) => {
        const on = i === idx;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
        const panel = lensPanels[b.dataset.lens];
        if (panel) panel.hidden = !on;
      });
      if (focus) lenses[idx]?.focus();
    };
    lenses.forEach((b, i) => b.addEventListener('click', () => selectLens(i)));
    wireTablistKeys(lenses, selectLens);

    // Subtle CSS 3D pointer tilt on fine pointers
    if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      heroRadarCard.addEventListener('pointermove', (e) => {
        const r = heroRadarCard.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        heroRadarCard.style.setProperty('--ry', `${(px * 4.5).toFixed(2)}deg`);
        heroRadarCard.style.setProperty('--rx', `${(-py * 4.5).toFixed(2)}deg`);
      });
      heroRadarCard.addEventListener('pointerleave', () => {
        heroRadarCard.style.setProperty('--rx', '0deg');
        heroRadarCard.style.setProperty('--ry', '0deg');
      });
    }
  }

  /* ---------- 2. Hero 8-Second Passive Quick Scan (SSE + Inline Email Capture) ---------- */
  const quickScanForm = $('#quickScanForm');
  const quickScanInput = $('#quickScanInput');
  const quickScanOut = $('#quickScanOut');
  const quickScanBadge = $('#quickScanBadge');
  const quickScanHost = $('#quickScanHost');
  const quickScanSteps = $('#quickScanSteps');
  const quickScanEmailForm = $('#quickScanEmailForm');
  const quickScanEmail = $('#quickScanEmail');
  const quickScanEmailMsg = $('#quickScanEmailMsg');
  const quickScanPrefillBtn = $('#quickScanPrefillBtn');
  const quickScanStudioLink = $('#quickScanStudioLink');
  let activeScanSource = null;

  const isClientSafePublicUrl = (raw) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return { ok: false, reason: 'Enter a public website domain (for example, peachtreecomfort.com).' };
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed;
    try { parsed = new URL(normalized); } catch { return { ok: false, reason: 'Malformed website URL.' }; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, reason: 'Only http(s) public websites are allowed.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host.includes('.') ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
    ) {
      return { ok: false, reason: 'Blocked by SSRF policy: enter a public business website domain.' };
    }
    return { ok: true, url: parsed.toString(), host };
  };

  if (quickScanForm && quickScanInput && quickScanOut) {
    const modePill = $('#quickScanModePill');
    if (modePill && EDGE_API) modePill.textContent = 'Read-only · Live edge check ready';
    let lastScannedUrl = '';
    let lastScannedHost = '';

    const pushScanStep = (title, detail) => {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = title;
      const small = document.createElement('small');
      small.textContent = detail;
      li.append(strong, small);
      quickScanSteps.appendChild(li);
    };

    const showEmailAsk = () => {
      if (!quickScanEmailForm) return;
      quickScanEmailForm.hidden = false;
      mountTurnstile(quickScanEmailForm, 'light');
    };

    quickScanForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (activeScanSource) {
        activeScanSource.close();
        activeScanSource = null;
      }

      const validation = isClientSafePublicUrl(quickScanInput.value);
      quickScanOut.hidden = false;
      quickScanSteps.innerHTML = '';
      if (quickScanEmailForm) quickScanEmailForm.hidden = true;
      if (quickScanEmailMsg) quickScanEmailMsg.textContent = '';

      if (!validation.ok) {
        quickScanBadge.className = 'qscan__badge qscan__badge--err';
        quickScanBadge.textContent = 'Blocked';
        quickScanHost.textContent = 'Not scanned';
        pushScanStep('Invalid or private target blocked', validation.reason);
        return;
      }

      lastScannedUrl = validation.url;
      lastScannedHost = validation.host;
      quickScanHost.textContent = validation.host;
      if (quickScanStudioLink) {
        quickScanStudioLink.href = `./studio/?preset=hvac&biz=${encodeURIComponent(validation.host)}`;
      }

      if (EDGE_API && typeof EventSource !== 'undefined') {
        quickScanBadge.className = 'qscan__badge qscan__badge--obs';
        quickScanBadge.textContent = 'Observed · Live Edge';
        const sseUrl = `${EDGE_API}/api/live-checkup?url=${encodeURIComponent(validation.url)}`;
        const es = new EventSource(sseUrl);
        activeScanSource = es;

        es.addEventListener('step', (ev) => {
          try {
            const payload = JSON.parse(ev.data);
            pushScanStep(payload.label || payload.stage, payload.detail || '');
          } catch {}
        });
        es.addEventListener('complete', (ev) => {
          try {
            const payload = JSON.parse(ev.data);
            pushScanStep('Passive quick check complete', payload.epistemicNote || 'Observed passive HTML check finished.');
          } catch {}
          es.close();
          activeScanSource = null;
          showEmailAsk();
        });
        es.addEventListener('error', () => {
          quickScanBadge.className = 'qscan__badge qscan__badge--off';
          quickScanBadge.textContent = 'Unavailable · Edge Offline';
          pushScanStep(
            'Live edge check unavailable',
            'We never substitute fake scores. Enter your email below and we will run your full 6-pillar checkup manually within 2 business days.'
          );
          es.close();
          activeScanSource = null;
          showEmailAsk();
        });
        return;
      }

      quickScanBadge.className = 'qscan__badge qscan__badge--off';
      quickScanBadge.textContent = 'Static Preview';
      pushScanStep('01 · Public URL validated (SSRF-safe)', `${validation.host} passed read-only GET validation.`);
      pushScanStep('02 · Live HTML & mobile speed check: Unavailable', 'No live edge worker attached. Zero synthetic scores substituted.');
      showEmailAsk();
    });

    quickScanEmailForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = quickScanEmail.value.trim();
      if (!okEmail(email)) {
        quickScanEmailMsg.textContent = 'Please enter a valid work email.';
        quickScanEmail.focus();
        return;
      }
      quickScanEmailMsg.textContent = 'Sending...';
      try {
        const res = await postLead({
          business: lastScannedHost || 'Website quick scan',
          website: lastScannedUrl,
          email,
          source: 'homepage-quick-scan'
        }, quickScanEmailForm);
        if (!res.ok) {
          quickScanEmailMsg.textContent = res.error || 'Complete the quick check below and try again.';
          return;
        }
        quickScanEmailMsg.textContent = 'Got it. Your full 6-pillar checkup will arrive within 2 business days.';
        quickScanEmail.value = '';
      } catch {
        quickScanEmailMsg.textContent = 'Connection error. Please try the form below or email hello@pimentoworks.com.';
      }
    });

    quickScanPrefillBtn?.addEventListener('click', () => {
      const fsite = $('#fsite');
      if (fsite && lastScannedHost) fsite.value = lastScannedHost;
      $('#start')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      fsite?.focus();
    });
  }

  /* ---------- 4. Live-Typing 5-Step Walkthrough (#how) ---------- */
  const walkTabs = $$('[data-walk]');
  const walkPanels = $$('.phone-panel');
  const walkPauseBtn = $('#walkPauseBtn');
  if (walkTabs.length && walkPanels.length) {
    let wIdx = 0;
    let wPaused = reduce;
    let wTimer = 0;
    let animToken = 0;
    let animTimers = [];
    let callTimerId = 0;

    const clearWalkAnim = () => {
      animTimers.forEach((id) => clearTimeout(id));
      animTimers = [];
      if (callTimerId) { clearInterval(callTimerId); callTimerId = 0; }
      $$('.is-typing', $('#how') || document).forEach((el) => el.classList.remove('is-typing'));
    };

    const playPanelAnim = (idx) => {
      const panel = walkPanels[idx];
      if (!panel) return;
      clearWalkAnim();
      const token = ++animToken;

      if (reduce) {
        $$('[data-type]', panel).forEach((el) => { el.textContent = el.dataset.type || ''; });
        panel.classList.add('is-results');
        const ct = $('#phCallTimer');
        if (ct) ct.textContent = '0:08';
        return;
      }

      panel.classList.remove('is-results');
      const typedEl = $('[data-type]', panel);
      if (typedEl) {
        const text = typedEl.dataset.type || '';
        const host = typedEl.closest('.ph-search, .ph-bubble--q, .ph-browser') || typedEl.parentElement;
        host.classList.add('is-typing');
        typedEl.textContent = '';
        let pos = 0;
        const speed = idx === 0 ? 34 : 22;
        const step = () => {
          if (token !== animToken) return;
          pos += 1;
          typedEl.textContent = text.slice(0, pos);
          if (pos < text.length) {
            animTimers.push(setTimeout(step, speed));
          } else {
            host.classList.remove('is-typing');
            animTimers.push(setTimeout(() => {
              if (token === animToken) panel.classList.add('is-results');
            }, 160));
          }
        };
        animTimers.push(setTimeout(step, 90));
        return;
      }

      if (idx === 3) {
        const ct = $('#phCallTimer');
        if (ct) {
          let sec = 0;
          ct.textContent = '0:00';
          callTimerId = setInterval(() => {
            if (token !== animToken) return;
            sec = Math.min(8, sec + 1);
            ct.textContent = `0:0${sec}`;
            if (sec >= 8) { clearInterval(callTimerId); callTimerId = 0; }
          }, 220);
        }
      }

      animTimers.push(setTimeout(() => {
        if (token === animToken) panel.classList.add('is-results');
      }, 90));
    };

    const wfGrid = $('#wfGrid');
    const wfIslandLabel = $('#wfIslandLabel');
    const walkStepCount = $('#walkStepCount');
    const walkPauseLabel = $('#walkPauseLabel');
    const walkPrev = $('#walkPrev');
    const walkNext = $('#walkNext');
    const wfDevice = $('#wfDevice');

    const selectWalk = (idx, focus = false, userPaused = false) => {
      wIdx = (idx + walkTabs.length) % walkTabs.length;
      if (wfGrid) wfGrid.dataset.step = String(wIdx);
      if (walkStepCount) walkStepCount.textContent = `0${wIdx + 1} / 0${walkTabs.length}`;
      if (wfIslandLabel && walkTabs[wIdx]?.dataset.island) {
        wfIslandLabel.textContent = walkTabs[wIdx].dataset.island;
      }
      walkTabs.forEach((t, i) => {
        const on = i === wIdx;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on) {
          const bar = $('.wf-step__bar', t);
          if (bar) {
            bar.style.animation = 'none';
            void bar.offsetWidth;
            bar.style.animation = '';
          }
        }
      });
      walkPanels.forEach((p, i) => {
        const on = i === wIdx;
        p.classList.toggle('is-on', on);
        p.hidden = !on;
      });
      playPanelAnim(wIdx);
      if (userPaused) setWalkPaused(true);
      if (focus) walkTabs[wIdx]?.focus();
    };

    const setWalkPaused = (paused) => {
      wPaused = paused;
      clearInterval(wTimer);
      if (wfGrid) wfGrid.classList.toggle('is-paused', paused);
      if (walkPauseBtn) {
        walkPauseBtn.setAttribute('aria-pressed', String(paused));
        if (walkPauseLabel) {
          walkPauseLabel.textContent = paused ? 'Play walkthrough' : 'Pause walkthrough';
        } else {
          walkPauseBtn.textContent = paused ? 'Play walkthrough' : 'Pause walkthrough';
        }
      }
      if (!paused) {
        wTimer = setInterval(() => selectWalk(wIdx + 1), 4600);
      }
    };

    walkTabs.forEach((t, i) => {
      t.addEventListener('click', () => selectWalk(i, false, true));
      t.addEventListener('pointermove', (e) => {
        if (reduce) return;
        const r = t.getBoundingClientRect();
        t.style.setProperty('--mx', `${e.clientX - r.left}px`);
        t.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
    if (wfDevice && !reduce) {
      const stage = wfDevice.parentElement;
      stage?.addEventListener('pointermove', (e) => {
        const r = wfDevice.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        wfDevice.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
        wfDevice.style.setProperty('--rx', `${(-y * 7).toFixed(2)}deg`);
      });
      stage?.addEventListener('pointerleave', () => {
        wfDevice.style.setProperty('--ry', '0deg');
        wfDevice.style.setProperty('--rx', '0deg');
      });
    }
    walkPrev?.addEventListener('click', () => selectWalk(wIdx - 1, false, true));
    walkNext?.addEventListener('click', () => selectWalk(wIdx + 1, false, true));
    wireTablistKeys(walkTabs, (i, focus) => selectWalk(i, focus, true));
    walkPauseBtn?.addEventListener('click', () => setWalkPaused(!wPaused));
    selectWalk(0, false, false);
    setWalkPaused(reduce);
  }

  /* ---------- Scroll-Revealed Story Sentence (.story) ---------- */
  const storySec = $('#story');
  const storyText = $('#storyText');
  if (storySec && storyText) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            const span = document.createElement('span');
            span.className = 'w';
            span.textContent = w;
            frag.appendChild(span);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains('script') && !n.matches('s, .story__swap')) {
          walk(n);
        } else if (n.nodeType === 1) {
          n.classList.add('w');
        }
      });
    };
    walk(storyText);
    const storyWords = $$('.w', storyText);
    const onStoryScrub = () => {
      if (reduce) { storySec.classList.add('is-done'); return; }
      const r = storySec.getBoundingClientRect();
      const p = clamp((innerHeight * 0.82 - r.top) / (r.height * 0.72));
      const litCount = Math.round(p * storyWords.length);
      storyWords.forEach((w, i) => w.classList.toggle('is-lit', i < litCount));
      storySec.classList.toggle('is-done', p > 0.56);
    };
    addEventListener('scroll', () => requestAnimationFrame(onStoryScrub), { passive: true });
    addEventListener('resize', () => requestAnimationFrame(onStoryScrub));
    onStoryScrub();
  }

  /* ---------- 5. Sample Checkup Preview (#checkup, Aligned with studio/data.js) ---------- */
  const previewPillarGrid = $('#previewPillarGrid');
  const previewWinsList = $('#previewWinsList');
  if (previewPillarGrid && previewWinsList) {
    // Exact pillar scores from studio/data.js (average = 51)
    const PILLARS = [
      {
        name: 'Google Maps & GBP', score: 54, sev: 'Needs work',
        note: '4 of 25 nearby intersections in top 3',
        obs: 'Only 4 of 25 nearby 2-mile grid points rank in the Google Maps Top 3 for "ac repair near me."',
        fix: 'Fix primary/secondary GBP categories, publish service areas, and add weekly geo-tagged job photos.'
      },
      {
        name: 'Reviews & Velocity', score: 66, sev: 'Fair',
        note: '4.7 stars, only 2 new in 90 days',
        obs: 'Strong 4.7-star lifetime rating, but only 2 new reviews in the last 90 days and 11 unanswered owner replies.',
        fix: 'Launch a human-approved post-job review routine and 100% owner reply cadence inside the Growth Room.'
      },
      {
        name: 'Website & GA4', score: 48, sev: 'Needs work',
        note: '4.8s mobile LCP, no call tracking',
        obs: 'Mobile page loads in 4.8s with no sticky tap-to-call bar and zero GA4 phone or form conversion tracking.',
        fix: 'Rebuild core landing page under 1.2s mobile LCP, add 1-tap call/book buttons, and verify GA4 + call tracking.'
      },
      {
        name: 'Listings & NAP', score: 44, sev: 'Critical gap',
        note: '14 directory conflicts',
        obs: '14 mismatched phone numbers, old suite addresses, and inconsistent business hours across major local directories.',
        fix: 'Clean and lock canonical Name, Address, Phone, and hours across top aggregators and trade directories.'
      },
      {
        name: 'AI Search (GEO)', score: 32, sev: 'Critical gap',
        note: 'Cited in 0 of 5 AI surfaces',
        obsLbl: 'Example Prompt Check',
        obs: 'Cited in 0 of 5 AI surfaces (ChatGPT, Claude, Gemini, Perplexity, Google AI) for local AC repair prompts.',
        fix: 'Publish structured city & service pages, verified LocalBusiness JSON-LD schema, and consistent review signals.'
      },
      {
        name: 'Social & Active Ads', score: 62, sev: 'Fair',
        note: 'Active ads, no conversion tag',
        obs: 'Active Google Ads spend detected, but calls and booked jobs are not fed back as verified conversion events.',
        fix: 'Connect verified call & form conversions to Google Ads and trim wasted non-service-area clicks weekly.'
      }
    ];
    // 4 quick wins checked by default -> sum = $6,800/mo
    const WINS = [
      { title: 'Fix 14 wrong listings & optimize GBP categories', eta: 'Days 1-7', value: 1650, on: true },
      { title: 'Speed up mobile site, add tap-to-call & GA4 call tracking', eta: 'Days 5-14', value: 2450, on: true },
      { title: 'Publish Decatur & Oakhurst service pages + GEO schema', eta: 'Days 10-21', value: 1500, on: true },
      { title: 'Start post-job review routine & 100% owner replies', eta: 'Days 14-30', value: 1200, on: true }
    ];

    const scoreTone = (s) => (s >= 60 ? 'is-good' : s >= 45 ? 'is-mid' : 'is-bad');
    const barBg = (s) => (s >= 60 ? '#5aa36d' : s >= 45 ? '#d9ac52' : '#e25944');
    let activePillarIdx = 4; // Start highlighting biggest gap (AI Search 32)

    const updateInspector = (idx) => {
      activePillarIdx = idx;
      const p = PILLARS[idx];
      if (!p) return;
      $$('.ck-pillar', previewPillarGrid).forEach((el, i) => {
        el.classList.toggle('is-active', i === idx);
        el.setAttribute('aria-pressed', String(i === idx));
      });
      const t = $('#ckInspTitle');
      const s = $('#ckInspSev');
      const o = $('#ckInspObs');
      const ol = $('#ckInspObsLbl');
      const f = $('#ckInspFix');
      if (t) t.textContent = `${p.name} · ${p.score} / 100`;
      if (s) { s.textContent = p.sev; s.className = `ck-inspector__sev ${scoreTone(p.score)}`; }
      if (o) o.textContent = p.obs;
      if (ol) ol.textContent = p.obsLbl || 'Demo Data · example finding';
      if (f) f.textContent = p.fix;
    };

    previewPillarGrid.innerHTML = PILLARS.map((p, i) => `
      <button type="button" class="p-card ck-pillar${i === activePillarIdx ? ' is-active' : ''}" data-pidx="${i}" aria-pressed="${i === activePillarIdx}">
        <div class="p-card__top">
          <strong>${p.name}</strong>
          <span class="p-card__score ${scoreTone(p.score)}">${p.score}</span>
        </div>
        <div class="p-card__bar ck-bar"><i style="width:${p.score}%;background:${barBg(p.score)}"></i></div>
        <div class="ck-pillar__foot">
          <p class="p-card__note">${p.note}</p>
          <span class="ck-sev ${scoreTone(p.score)}">${p.sev}</span>
        </div>
      </button>
    `).join('');

    $$('.ck-pillar', previewPillarGrid).forEach((btn, i) => {
      btn.addEventListener('click', () => updateInspector(i));
      btn.addEventListener('pointermove', (e) => {
        if (reduce) return;
        const r = btn.getBoundingClientRect();
        btn.style.setProperty('--mx', `${e.clientX - r.left}px`);
        btn.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
    updateInspector(activePillarIdx);

    const maxWins = WINS.reduce((s, w) => s + w.value, 0);
    const renderWins = () => {
      previewWinsList.innerHTML = WINS.map((w, i) => `
        <label class="win-row ck-win${w.on ? ' is-on' : ''}">
          <input type="checkbox" class="ck-win__cb" data-win-idx="${i}" ${w.on ? 'checked' : ''} />
          <span class="ck-switch" aria-hidden="true"><i></i></span>
          <span class="ck-win__copy">
            <span class="win-row__title">${w.title}</span>
            <small class="ck-win__eta">${w.eta}</small>
          </span>
          <span class="win-row__val">+${money(w.value)}/mo</span>
        </label>
      `).join('');
      const total = WINS.reduce((sum, w) => sum + (w.on ? w.value : 0), 0);
      const count = WINS.filter((w) => w.on).length;
      const pct = Math.round((total / maxWins) * 100);
      const totalEl = $('#previewWinsTotal');
      const annEl = $('#previewWinsAnnual');
      const cntEl = $('#previewWinsCount');
      const pctEl = $('#previewWinsPct');
      const barEl = $('#previewWinsBar');
      if (totalEl) totalEl.textContent = money(total);
      if (annEl) annEl.textContent = `+${money(total * 12)}/yr`;
      if (cntEl) cntEl.textContent = `${count} of ${WINS.length} moves active`;
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (barEl) barEl.style.width = `${pct}%`;
      $$('[data-win-idx]', previewWinsList).forEach((cb) => {
        cb.addEventListener('change', () => {
          WINS[+cb.dataset.winIdx].on = cb.checked;
          renderWins();
        });
      });
    };
    renderWins();

    // Name preview input
    const previewNameInput = $('#previewNameInput');
    const previewBizTitle = $('#previewBizTitle');
    const previewStudioLink = $('#previewStudioLink');
    previewNameInput?.addEventListener('input', () => {
      const val = previewNameInput.value.trim();
      if (previewBizTitle) previewBizTitle.textContent = val || 'Peachtree Comfort HVAC';
      if (previewStudioLink) {
        previewStudioLink.href = val
          ? `./studio/?preset=hvac&biz=${encodeURIComponent(val)}`
          : './studio/?preset=hvac';
      }
    });

    // Report / 30-day plan tabs
    const cTabs = $$('[data-ctab]');
    const selectCTab = (idx, focus = false) => {
      cTabs.forEach((t, i) => {
        const on = i === idx;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = $(`#${t.getAttribute('aria-controls')}`);
        if (panel) panel.hidden = !on;
      });
      if (focus) cTabs[idx]?.focus();
    };
    cTabs.forEach((t, i) => t.addEventListener('click', () => selectCTab(i)));
    wireTablistKeys(cTabs, selectCTab);

    // Inline email capture on sample report
    const previewEmailForm = $('#previewEmailForm');
    const previewEmailInput = $('#previewEmailInput');
    const previewEmailMsg = $('#previewEmailMsg');
    previewEmailInput?.addEventListener('focus', () => mountTurnstile(previewEmailForm, 'light'), { once: true });
    previewEmailForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = previewEmailInput.value.trim();
      if (!okEmail(email)) {
        previewEmailMsg.textContent = 'Please enter a valid work email.';
        previewEmailInput.focus();
        return;
      }
      previewEmailMsg.textContent = 'Sending...';
      try {
        const biz = previewNameInput?.value.trim() || 'Sample checkup request';
        const res = await postLead({
          business: biz,
          email,
          source: 'homepage-sample-report'
        }, previewEmailForm);
        if (!res.ok) {
          previewEmailMsg.textContent = res.error || 'Complete the quick check below and try again.';
          return;
        }
        previewEmailMsg.textContent = 'Got it. We will start your real 6-pillar checkup and email it within 2 business days.';
        previewEmailInput.value = '';
      } catch {
        previewEmailMsg.textContent = 'Connection error. Please try the form below or email hello@pimentoworks.com.';
      }
    });
  }

  /* ---------- 6. Net-After-Fee ROI Calculator (#cost) + Pricing Compare Sync ---------- */
  const roiSlidersEl = $('#roiSliders');
  let currentRetainerFee = 2500;
  let currentJobProfit = 4752;
  let updateBillsComparison = () => {};

  if (roiSlidersEl) {
    const ids = ['leads', 'lost', 'rec', 'close', 'ticket', 'margin', 'cap', 'fee'];
    const inputs = Object.fromEntries(ids.map((k) => [k, $(`#sl-${k}`)]));
    const SPRINT_FEE = 2500;
    const ROI_PRESETS = {
      hvac: { leads: 160, lost: 30, rec: 50, close: 40, ticket: 1100, margin: 45, cap: 12, fee: 2500 },
      roof: { leads: 90, lost: 30, rec: 45, close: 30, ticket: 4200, margin: 35, cap: 6, fee: 2500 },
      dental: { leads: 210, lost: 25, rec: 50, close: 45, ticket: 850, margin: 55, cap: 18, fee: 2500 },
      lawn: { leads: 240, lost: 30, rec: 50, close: 45, ticket: 480, margin: 50, cap: 28, fee: 2500 }
    };
    const presetBtns = $$('[data-roi-preset]');

    const paintSlider = (el) => {
      if (!el) return;
      const min = +el.min || 0;
      const max = +el.max || 100;
      const pct = ((+el.value - min) / (max - min)) * 100;
      el.style.setProperty('--pct', `${pct.toFixed(1)}%`);
    };

    const updateRoi = () => {
      Object.values(inputs).forEach(paintSlider);
      const leads = +inputs.leads.value;
      const lost = +inputs.lost.value;
      const rec = +inputs.rec.value;
      const close = +inputs.close.value;
      const ticket = +inputs.ticket.value;
      const margin = +inputs.margin.value;
      const cap = +inputs.cap.value;
      const fee = +inputs.fee.value;
      currentRetainerFee = fee;

      $('#out-leads').textContent = String(leads);
      $('#out-lost').textContent = `${lost}%`;
      $('#out-rec').textContent = `${rec}%`;
      $('#out-close').textContent = `${close}%`;
      $('#out-ticket').textContent = money(ticket);
      $('#out-margin').textContent = `${margin}%`;
      $('#out-cap').textContent = String(cap);
      $('#out-fee').textContent = money(fee);

      const lostLeads = leads * (lost / 100);
      const jobsRaw = lostLeads * (rec / 100) * (close / 100);
      const jobs = Math.min(jobsRaw, cap);
      const perJobProfit = Math.max(1, ticket * (margin / 100));
      const contrib = jobs * perJobProfit;
      currentJobProfit = contrib;
      const net = contrib - fee;
      const breakEven = fee / perJobProfit;
      const paybackMo = net > 0 ? SPRINT_FEE / net : 0;
      const maxBar = Math.max(contrib, fee, 1);

      $('#roiNetLabel').textContent = net >= 0 ? 'You keep, after our fee' : 'You would be short, after our fee';
      const netValEl = $('#roiNetVal');
      netValEl.classList.toggle('is-neg', net < 0);
      netValEl.innerHTML = `${money(net)}<span>/mo</span>`;

      const annBox = $('#roiAnnualBox');
      const annVal = $('#roiAnnualVal');
      if (annBox) annBox.classList.toggle('is-neg', net < 0);
      if (annVal) annVal.textContent = `${net >= 0 ? '+' : ''}${money(net * 12)}/yr`;

      const yr1 = net * 12 - SPRINT_FEE;
      const yr1El = $('#roiYear1Val');
      if (yr1El) {
        yr1El.textContent = `${yr1 >= 0 ? '+' : ''}${money(yr1)} yr 1`;
        yr1El.classList.toggle('is-neg', yr1 < 0);
      }

      const curveEl = $('#roiCurve');
      if (curveEl) {
        const pts = Array.from({ length: 12 }, (_, i) => net * (i + 1) - SPRINT_FEE);
        const maxAbs = Math.max(...pts.map((v) => Math.abs(v)), 1);
        const beIdx = pts.findIndex((v) => v >= 0);
        curveEl.innerHTML = pts.map((v, i) => {
          const h = Math.max(10, Math.round((Math.abs(v) / maxAbs) * 100));
          const cls = v < 0 ? 'is-neg' : i === beIdx ? 'is-be' : 'is-pos';
          return `<span class="roi-cbar ${cls}" style="--h:${h}%" title="Month ${i + 1}: ${v >= 0 ? '+' : ''}${money(v)}"><i></i><em>M${i + 1}</em></span>`;
        }).join('');
      }

      const capBadge = $('#roiCapBadge');
      if (capBadge) {
        const capped = jobsRaw > cap;
        capBadge.textContent = capped ? `Capped at ${cap} jobs/mo` : 'Capacity-capped model';
        capBadge.classList.toggle('is-capped', capped);
      }

      $('#roiContribVal').textContent = money(contrib);
      $('#roiFeeVal').textContent = money(fee);
      $('#roiContribBar').style.width = `${Math.round((contrib / maxBar) * 100)}%`;
      $('#roiFeeBar').style.width = `${Math.round((fee / maxBar) * 100)}%`;

      $('#roiJobsVal').textContent = `${jobs.toFixed(1)}/mo`;
      $('#roiBreakEvenVal').textContent = `${breakEven.toFixed(1)}/mo`;
      $('#roiPaybackVal').textContent = net > 0 ? (paybackMo < 1 ? 'Under 1 mo' : `${paybackMo.toFixed(1)} mo`) : 'Not yet';

      $('#roiVerdict').textContent = net > 0
        ? `About ${jobs.toFixed(1)} extra jobs a month at ${money(ticket)} covers the ${money(fee)} retainer and leaves ${money(net)}/mo in modeled contribution profit. The one-time ${money(SPRINT_FEE)} Foundation Sprint pays back in ${paybackMo < 1 ? 'under a month' : `about ${paybackMo.toFixed(1)} months`}.`
        : 'At these numbers we would likely cost more than we win back. We would tell you that plainly on the call and show which lever would need to change.';

      const capNote = $('#roiCapNote');
      if (capNote) capNote.hidden = !(jobsRaw > cap);

      updateBillsComparison();
    };

    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = ROI_PRESETS[btn.dataset.roiPreset];
        if (!p) return;
        presetBtns.forEach((b) => b.classList.toggle('is-on', b === btn));
        Object.entries(p).forEach(([k, v]) => { if (inputs[k]) inputs[k].value = String(v); });
        updateRoi();
      });
    });

    Object.values(inputs).forEach((el) => el?.addEventListener('input', () => {
      presetBtns.forEach((b) => b.classList.remove('is-on'));
      updateRoi();
    }));
    updateRoi();
  }

  /* ---------- 7. Frontier Managed Services Pointer Spotlight + Interactive Micro-Demos ---------- */
  const fxServicesGrid = $('#fxServicesGrid');
  if (fxServicesGrid) {
    if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      $$('.fx-card', fxServicesGrid).forEach((card) => {
        card.addEventListener('pointermove', (e) => {
          const r = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
          card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
        });
      });
    }

    // 01: Toggle Top-3 Maps vs 5 AI Surfaces
    let fxMapsMode = 0;
    $('[data-fx-act="maps"]', fxServicesGrid)?.addEventListener('click', () => {
      fxMapsMode = (fxMapsMode + 1) % 2;
      const g = $('#fxMapsGrid');
      if (g) {
        g.innerHTML = fxMapsMode === 0
          ? '<span class="is-on">1</span><span class="is-on">2</span><span>4</span><span class="is-on">1</span><span class="is-on">1</span><span class="is-on">3</span>'
          : '<span class="is-on">G</span><span class="is-on">C</span><span class="is-on">P</span><span class="is-on">AI</span><span class="is-on">★</span><span>5/5</span>';
      }
      $('#fxMapsTitle').textContent = fxMapsMode === 0 ? 'Top 3 Pack' : '5 AI Surfaces';
      $('#fxMapsSub').textContent = fxMapsMode === 0 ? 'Tap to preview AI' : 'ChatGPT · Claude · +3';
    });

    // 02: Toggle Before (4.8s) vs After (1.2s) mobile speed
    let fxSlow = false;
    $('[data-fx-act="speed"]', fxServicesGrid)?.addEventListener('click', () => {
      fxSlow = !fxSlow;
      const pfx = $('#fxSpeedPrefix');
      if (pfx) pfx.textContent = fxSlow ? 'Before' : 'After';
      $('#fxSpeedLbl')?.classList.toggle('is-before', fxSlow);
      const val = $('#fxSpeedVal');
      val.textContent = fxSlow ? '4.8s' : '1.2s';
      val.style.color = fxSlow ? '#e27864' : '#8fc39a';
      $('#fxSpeedFill').classList.toggle('is-slow', fxSlow);
      $('#fxSpeedTag1').textContent = fxSlow ? 'Buried CTA' : 'Tap-to-call';
      $('#fxSpeedTag2').textContent = fxSlow ? 'No GA4 tags' : 'GA4 verified';
    });

    // 03: Test 1-Click L2 Approval Gate
    let fxApproved = false;
    $('[data-fx-act="flow"]', fxServicesGrid)?.addEventListener('click', () => {
      fxApproved = !fxApproved;
      const gate = $('#fxGateBtn');
      gate.textContent = fxApproved ? '✓ Approved' : '1-Click OK';
      gate.classList.toggle('is-ok', fxApproved);
      $('#fxCrmNode').textContent = fxApproved ? 'Sent ✓' : 'CRM';
      $('#fxFlowCap').textContent = fxApproved ? 'Logged in CRM · zero spam bots' : 'Tap to test 1-click approval';
    });

    // 04: Cycle Growth Room verified metrics
    const PROOF_STATES = [
      ['Cost / booked job', '$41 (demo)'],
      ['Tracked calls / mo', '48 calls (demo)'],
      ['Approved changes', '14 logged (demo)']
    ];
    let fxProofIdx = 0;
    $('[data-fx-act="proof"]', fxServicesGrid)?.addEventListener('click', () => {
      fxProofIdx = (fxProofIdx + 1) % PROOF_STATES.length;
      $('#fxProofLbl').textContent = PROOF_STATES[fxProofIdx][0];
      $('#fxProofVal').textContent = PROOF_STATES[fxProofIdx][1];
    });
  }

  const grDecisionCard = $('#grDecisionCard');
  const grDoneCard = $('#grDoneCard');
  if (grDecisionCard && grDoneCard) {
    // Week-by-week time machine data (Demo Data)
    const GR_WEEKS = [
      { maps: '4/25', mapsSub: 'baseline scan', leads: '9', leadsSub: '6 calls, 3 forms', cpb: '$84', cpbSub: 'starting cost' },
      { maps: '7/25', mapsSub: '+3 top-3 spots', leads: '14', leadsSub: '9 calls, 5 forms', cpb: '$61', cpbSub: 'down 27%' },
      { maps: '10/25', mapsSub: '+6 top-3 spots', leads: '18', leadsSub: '11 calls, 7 forms', cpb: '$48', cpbSub: 'down 43%' },
      { maps: '12/25', mapsSub: 'up from 4/25', leads: '21', leadsSub: '13 calls, 8 forms', cpb: '$41', cpbSub: 'down from $84' }
    ];
    const grWeekBtns = $$('[data-gr-wk]');
    const selectGrWeek = (idx, focus = false) => {
      const w = GR_WEEKS[idx] || GR_WEEKS[3];
      grWeekBtns.forEach((b, i) => {
        const on = i === idx;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      if ($('#grMapsVal')) $('#grMapsVal').textContent = w.maps;
      if ($('#grMapsSub')) $('#grMapsSub').textContent = w.mapsSub;
      if ($('#grLeadsVal')) $('#grLeadsVal').textContent = w.leads;
      if ($('#grLeadsSub')) $('#grLeadsSub').textContent = w.leadsSub;
      if ($('#grCpbVal')) $('#grCpbVal').textContent = w.cpb;
      if ($('#grCpbSub')) $('#grCpbSub').textContent = w.cpbSub;
      if (focus) grWeekBtns[idx]?.focus();
    };
    grWeekBtns.forEach((b, i) => b.addEventListener('click', () => selectGrWeek(i)));
    wireTablistKeys(grWeekBtns, selectGrWeek);

    const DECISIONS = [
      {
        title: 'Reply to a 2-star review from Dana',
        short: 'Posted approved review reply to Dana',
        body: 'Draft offers a calm call with your service manager. Posts only if you approve.'
      },
      {
        title: 'Add "Heat pump repair" to your Google categories',
        short: 'Added "Heat pump repair" GBP category',
        body: 'Nearby searches for heat pump repair are currently going to two local rivals.'
      },
      {
        title: 'Follow up on 3 open estimates idle 7+ days',
        short: 'Queued 3 Jobber estimate follow-ups',
        body: 'Drafted inside your own Jobber account for 1-click sign-off. Zero unsupervised bots.'
      }
    ];
    const BASE_LEDGER = [
      { text: 'Synced 14 NAP listings & GBP hours', when: 'Mon' },
      { text: 'Verified GA4 call & form conversion tags', when: 'Wed' }
    ];
    let decIdx = 0;
    let approved = 0;
    let ledger = BASE_LEDGER.slice();

    const renderGr = () => {
      $('#grApprovedCount').textContent = String(2 + approved);
      const rem = Math.max(0, DECISIONS.length - decIdx);
      const remEl = $('#grDeckRem');
      if (remEl) remEl.textContent = rem > 0 ? `${rem} awaiting OK` : 'All caught up';

      const g1 = $('#grGhost1');
      const g2 = $('#grGhost2');
      if (g1) g1.hidden = rem < 2;
      if (g2) g2.hidden = rem < 3;

      const listEl = $('#grLedgerList');
      if (listEl) {
        listEl.innerHTML = ledger.slice(0, 3).map((item) => `
          <li><i>&#10003;</i><span>${item.text}</span><time>${item.when}</time></li>
        `).join('');
      }

      const done = decIdx >= DECISIONS.length;
      grDecisionCard.hidden = done;
      grDoneCard.hidden = !done;
      if (!done) {
        $('#grDecStep').textContent = `Decision ${decIdx + 1} of ${DECISIONS.length}`;
        $('#grDecTitle').textContent = DECISIONS[decIdx].title;
        $('#grDecBody').textContent = DECISIONS[decIdx].body;
      }
    };

    // One decision per card: taps during the 220ms card-out animation are ignored, so a double tap
    // cannot log the same decision twice or skip the next one.
    let grAnimating = false;
    const advanceDecision = (didApprove) => {
      if (grAnimating) return;
      const current = DECISIONS[decIdx];
      if (didApprove && current) {
        approved += 1;
        ledger.unshift({ text: current.short, when: 'Just now' });
      }
      if (reduce) {
        decIdx += 1;
        renderGr();
        return;
      }
      grAnimating = true;
      grDecisionCard.classList.add('is-out');
      setTimeout(() => {
        grDecisionCard.classList.remove('is-out');
        decIdx += 1;
        grAnimating = false;
        renderGr();
      }, 220);
    };

    $('#grApproveBtn')?.addEventListener('click', () => advanceDecision(true));
    $('#grSkipBtn')?.addEventListener('click', () => advanceDecision(false));
    $('#grResetBtn')?.addEventListener('click', () => {
      decIdx = 0;
      approved = 0;
      ledger = BASE_LEDGER.slice();
      renderGr();
    });
    renderGr();
  }

  /* ---------- 8. Pricing Tabs & Editable Vendor Comparison (#pricing) ---------- */
  const pTabs = $$('[data-ptab]');
  if (pTabs.length) {
    const selectPTab = (idx, focus = false) => {
      pTabs.forEach((t, i) => {
        const on = i === idx;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = $(`#${t.getAttribute('aria-controls')}`);
        if (panel) panel.hidden = !on;
      });
      if (focus) pTabs[idx]?.focus();
    };
    pTabs.forEach((t, i) => t.addEventListener('click', () => selectPTab(i)));
    wireTablistKeys(pTabs, selectPTab);
  }

  const prPlansGrid = $('#prPlansGrid');
  if (prPlansGrid && !reduce) {
    $$('.pr-card', prPlansGrid).forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      });
    });
  }

  const billsList = $('#billsList');
  if (billsList) {
    const billInputs = $$('input[type="number"]', billsList);
    const billPresetBtns = $$('[data-bill-preset]');
    const BILL_PRESETS = {
      typical: [1200, 950, 450, 350, 299, 250],
      lean: [0, 850, 250, 200, 199, 0],
      multi: [2200, 1650, 750, 500, 450, 450],
      zero: [0, 0, 0, 0, 0, 0]
    };

    updateBillsComparison = () => {
      let activeBills = 0;
      const sum = billInputs.reduce((acc, el) => {
        const v = Math.max(0, Number(el.value) || 0);
        if (v > 0) activeBills += 1;
        el.closest('.pr-bill-row')?.classList.toggle('is-active', v > 0);
        return acc + v;
      }, 0);
      const billDiff = sum - currentRetainerFee;
      const combined = billDiff + currentJobProfit;
      const maxBill = Math.max(sum, currentRetainerFee, 1);

      const vcEl = $('#billsVendorCount');
      if (vcEl) vcEl.textContent = activeBills === 0 ? '0 bills \u2192 1 bill' : `${activeBills} ${activeBills === 1 ? 'bill' : 'bills'} \u2192 1 bill`;

      $('#billsCurrentTotal').textContent = `${money(sum)}/mo`;
      $('#billsPwFee').textContent = `${money(currentRetainerFee)}/mo`;

      const nowBar = $('#billsNowBar');
      const pwBar = $('#billsPwBar');
      if (nowBar) nowBar.style.width = `${Math.round((sum / maxBill) * 100)}%`;
      if (pwBar) pwBar.style.width = `${Math.round((currentRetainerFee / maxBill) * 100)}%`;

      const deltaEl = $('#billsDirectDelta');
      if (deltaEl) {
        deltaEl.textContent = `${billDiff >= 0 ? '+' : ''}${money(billDiff)}/mo`;
        deltaEl.className = billDiff >= 0 ? 'is-good' : 'is-more';
      }
      const jobEl = $('#billsJobProfit');
      if (jobEl) {
        jobEl.textContent = `+${money(currentJobProfit)}/mo`;
        jobEl.className = 'is-good';
      }

      const head = $('#billsHeadline');
      const body = $('#billsBody');
      const lbl = $('#billsImpactLbl');
      const annEl = $('#billsAnnual');
      const annBox = $('#billsAnnualBox');
      head.classList.toggle('is-more', combined < 0);
      if (annBox) annBox.classList.toggle('is-more', combined < 0);

      if (combined >= 0) {
        if (lbl) lbl.textContent = 'Combined monthly bottom-line impact (modeled)';
        head.textContent = `+${money(combined)}/mo`;
        if (annEl) annEl.textContent = `+${money(combined * 12)}/yr`;
        if (billDiff > 0) {
          body.textContent = `+${money(billDiff)}/mo in direct bill savings (${money(sum)}/mo minus ${money(currentRetainerFee)}/mo) + ${money(currentJobProfit)}/mo in modeled profit from new booked jobs.`;
        } else if (billDiff === 0) {
          body.textContent = `Same monthly bill, plus +${money(currentJobProfit)}/mo in modeled profit from new booked jobs.`;
        } else {
          body.textContent = `Our retainer is ${money(-billDiff)}/mo more than your current bills, offset by +${money(currentJobProfit)}/mo in modeled profit from new booked jobs.`;
        }
      } else {
        if (lbl) lbl.textContent = 'Net monthly difference (modeled)';
        head.textContent = `${money(combined)}/mo`;
        if (annEl) annEl.textContent = `${money(combined * 12)}/yr`;
        body.textContent = `At these numbers we would cost ${money(-combined)}/mo more even after modeled new jobs. We would tell you that plainly on the call.`;
      }
    };

    billPresetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const vals = BILL_PRESETS[btn.dataset.billPreset];
        if (!vals) return;
        billPresetBtns.forEach((b) => b.classList.toggle('is-on', b === btn));
        billInputs.forEach((el, i) => { el.value = String(vals[i] ?? 0); });
        updateBillsComparison();
      });
    });

    billInputs.forEach((el) => el.addEventListener('input', () => {
      billPresetBtns.forEach((b) => b.classList.remove('is-on'));
      updateBillsComparison();
    }));
    updateBillsComparison();
  }

  /* ---------- 10b. Interactive 14-Day Switchover Cutover Rail (#swRail) ---------- */
  const swRail = $('#swRail');
  if (swRail) {
    const swSteps = $$('.sw-step', swRail);
    const selectSwStep = (idx) => {
      swSteps.forEach((el, i) => {
        const on = i === idx;
        el.classList.toggle('is-on', on);
        el.setAttribute('aria-expanded', String(on));
      });
    };
    swSteps.forEach((el, i) => {
      el.addEventListener('click', () => selectSwStep(i));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectSwStep(i);
        }
      });
      if (!reduce) {
        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          el.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
          el.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
        });
      }
    });
  }

  /* ---------- 11. FAQ Accordion (One Open at a Time) ---------- */
  const accDetails = $$('[data-acc] details');
  accDetails.forEach((d) => d.addEventListener('toggle', () => {
    if (d.open) accDetails.forEach((o) => { if (o !== d) o.open = false; });
  }));

  /* ---------- 12. 3-Step Progressive Checkup Form (#startForm) ---------- */
  const startForm = $('#startForm');
  if (startForm) {
    const fSteps = $$('[data-fstep]', startForm);
    const fBars = $$('.start-bars i', startForm);
    const fSite = $('#fsite');
    const fEmail = $('#femail');
    const fErr = $('#fErr');
    const fType = $('#ftype');
    const fName = $('#fname');
    const fPhone = $('#fphone');
    const fDoneMsg = $('#fDoneMsg');
    let fCur = 1;
    let step1Sent = false;
    const selectedPicks = new Set();

    const showFStep = (n) => {
      fCur = n;
      fSteps.forEach((el) => {
        const on = +el.dataset.fstep === n;
        el.hidden = !on;
        el.classList.toggle('is-on', on);
      });
      fBars.forEach((b, i) => b.classList.toggle('is-on', i < Math.min(n, 3)));
      if (n === 4) $('[data-fstep="4"]', startForm)?.focus();
    };

    fSite?.addEventListener('focus', () => mountTurnstile(startForm, 'light'), { once: true });
    fEmail?.addEventListener('focus', () => mountTurnstile(startForm, 'light'), { once: true });

    const fTargetPreview = $('#fTargetPreview');
    const fTargetText = $('#fTargetText');
    const updateTargetPreview = () => {
      if (!fTargetPreview || !fTargetText) return;
      const siteVal = (fSite?.value || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      const emailVal = (fEmail?.value || '').trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);
      const ready = siteVal.length >= 3 && emailOk;
      fTargetPreview.classList.toggle('is-ready', ready);
      if (ready) {
        fTargetText.textContent = `Ready to scan ${siteVal} · Passive read-only check`;
      } else if (siteVal.length >= 3) {
        fTargetText.textContent = `Target set: ${siteVal} · Add your work email to continue`;
      } else {
        fTargetText.textContent = 'Enter your website & email to queue your private Checkup Studio';
      }
    };
    fSite?.addEventListener('input', updateTargetPreview);
    fEmail?.addEventListener('input', updateTargetPreview);

    $$('[data-fpick]', startForm).forEach((btn) => {
      btn.addEventListener('click', () => {
        const label = btn.dataset.fpick;
        const on = !selectedPicks.has(label);
        if (on) selectedPicks.add(label);
        else selectedPicks.delete(label);
        btn.setAttribute('aria-pressed', String(on));
      });
    });

    $('#fNext1')?.addEventListener('click', async () => {
      fErr.textContent = '';
      if (startForm.company_fax?.value) return;
      const site = fSite.value.trim();
      const email = fEmail.value.trim();
      if (!site) {
        fErr.textContent = 'Add your website, or your business name and city.';
        fSite.focus();
        return;
      }
      if (!okEmail(email)) {
        fErr.textContent = 'Add a valid work email so we can send your report.';
        fEmail.focus();
        return;
      }

      // Capture lead immediately after Step 1 so partial drop-offs are never lost
      const btn = $('#fNext1');
      if (EDGE_API && !step1Sent) {
        btn.disabled = true;
        try {
          const res = await postLead({
            business: site,
            website: site.includes('.') ? site : '',
            email,
            planText: [$('#fSupport')?.value ? `Support: ${$('#fSupport').selectedOptions[0].textContent}` : '', `Entry page: ${window.pimentoLandingPage || '/'}`, attributionText()].filter(Boolean).join('\n'),
            source: leadSource('homepage-wizard-step1')
          }, startForm);
          if (!res.ok) {
            fErr.textContent = res.error || 'Complete the quick check above or email hello@pimentoworks.com.';
            btn.disabled = false;
            return;
          }
          step1Sent = true;
          trackLeadEvent('step1');
        } catch {
          fErr.textContent = 'Connection error. Please try again or email hello@pimentoworks.com.';
          btn.disabled = false;
          return;
        }
        btn.disabled = false;
      }
      showFStep(2);
    });

    $('#fNext2')?.addEventListener('click', () => showFStep(3));
    $$('[data-fback]', startForm).forEach((b) => b.addEventListener('click', () => showFStep(Math.max(1, fCur - 1))));

    startForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (fCur !== 3) return;
      if (startForm.company_fax?.value) return;
      const site = fSite.value.trim();
      const email = fEmail.value.trim();
      const name = fName.value.trim();
      const phone = fPhone.value.trim();
      const notes = [
        fType.value ? `Type: ${fType.value}` : '',
        $('#fSupport')?.value ? `Support: ${$('#fSupport').selectedOptions[0].textContent}` : '',
        selectedPicks.size ? `Goals: ${[...selectedPicks].join(', ')}` : ''
      ].filter(Boolean).join(' | ');

      if (EDGE_API && (name || phone || notes)) {
        try {
          await postLead({
            business: site,
            website: site.includes('.') ? site : '',
            contactName: name,
            name,
            email,
            phone,
            notes,
            planText: [notes, attributionText()].filter(Boolean).join('\n\n'),
            source: leadSource('homepage-wizard-complete')
          }, startForm);
        } catch { /* Step 1 already captured the lead */ }
      }
      trackLeadEvent('complete');

      const greeting = name ? `Thanks, ${name.split(/\s+/)[0]}. ` : '';
      fDoneMsg.textContent = `${greeting}We will email your interactive checkup for ${site} to ${email} within 2 business days. Want to walk through it together? Pick a time now.`;
      showFStep(4);
    });

    $('#fReset')?.addEventListener('click', () => {
      startForm.reset();
      step1Sent = false;
      selectedPicks.clear();
      $$('[data-fpick]', startForm).forEach((b) => b.setAttribute('aria-pressed', 'false'));
      fErr.textContent = '';
      showFStep(1);
    });
  }

  /* ---------- Footer Newsletter (#news) ---------- */
  const newsForm = $('#news');
  const newsEmailInput = $('#newsEmail');
  if (newsForm && newsEmailInput) {
    newsEmailInput.addEventListener('focus', () => mountTurnstile(newsForm, 'dark'), { once: true });
    newsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('#newsMsg');
      const email = newsEmailInput.value.trim();
      if (!okEmail(email)) {
        msg.textContent = 'Please enter a valid email address.';
        newsEmailInput.focus();
        return;
      }
      msg.textContent = 'Saving...';
      try {
        await mountTurnstile(newsForm, 'dark');
        const res = await postLead({
          business: 'Newsletter subscriber',
          email,
          source: 'homepage-newsletter'
        }, newsForm);
        if (!res.ok) {
          msg.textContent = res.error || 'Complete the quick check below and click Subscribe again.';
          return;
        }
        msg.textContent = 'You are on the list. First recipe card lands next month.';
        newsEmailInput.value = '';
      } catch {
        msg.textContent = 'Could not save right now. Please try again.';
      }
    });
  }

  /* ---------- Option 2: Safe Client Automation Catalog (/automations/) ---------- */
  const CLIENT_AUTOMATIONS = [
    { id: 'auto-01', number: '01', actionType: 'internal_lead_triage_alert', title: 'Instant Internal Lead Triage Alert', category: 'Speed-to-Lead & Intake', authority: 'L1_RECOMMEND', authorityBadge: 'Internal Alert (L1)', tierLabel: 'Growth', trigger: 'New form or tracked call.', action: 'Pings Slack, Teams, or staff email under 10s with zip fit and channel.', outcome: 'Cuts lead delay from hours to minutes.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: true },
    { id: 'auto-02', number: '02', actionType: 'crm_native_workflow_config', title: 'CRM-Native Lead Capture & Dedupe', category: 'Speed-to-Lead & Intake', authority: 'CRM_NATIVE', authorityBadge: 'CRM-Native Rail', tierLabel: 'Foundation Sprint', trigger: 'Qualified web booking request.', action: 'Sends clean lead fields + GCLID directly into Jobber, ServiceTitan, Housecall Pro, or HubSpot.', outcome: 'Ends manual front-desk copy-pasting.', verticals: ['all', 'hvac', 'roofing', 'auto'], hipaaSafeMode: false, featured: false },
    { id: 'auto-03', number: '03', actionType: 'overnight_triage_call_sheet', title: '7:30 AM Overnight Triage Call Sheet', category: 'Speed-to-Lead & Intake', authority: 'L1_RECOMMEND', authorityBadge: 'Internal Digest (L1)', tierLabel: 'Growth', trigger: 'Weekday 7:30 AM local schedule.', action: 'Ranks overnight leads, web requests, and voicemails by ticket size and zip code.', outcome: 'First call goes to best-margin jobs.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-04', number: '04', actionType: 'unanswered_call_escalation', title: 'Unanswered Ad-Call Internal Escalation', category: 'Speed-to-Lead & Intake', authority: 'L1_RECOMMEND', authorityBadge: 'Internal Alert (L1)', tierLabel: 'Growth', trigger: 'Paid call unanswered > 25s.', action: 'Alerts backup dispatcher internally with campaign attribution so a human calls back fast.', outcome: 'Protects paid ad clicks without spam bots.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-05', number: '05', actionType: 'unclosed_estimate_watchdog_draft', title: 'Unclosed Estimate Watchdog', category: 'Estimate & Pipeline Recovery', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Open quote idle 48h, 7d, or 14d.', action: 'Surfaces stalled pipeline dollars and queues 1-click follow-up drafts for owner sign-off.', outcome: 'Recovers $10k-$50k+ in forgotten quotes.', verticals: ['all', 'hvac', 'roofing', 'auto'], hipaaSafeMode: false, featured: true },
    { id: 'auto-06', number: '06', actionType: 'high_ticket_stall_alert', title: 'High-Ticket Job Stall Alert', category: 'Estimate & Pipeline Recovery', authority: 'L1_RECOMMEND', authorityBadge: 'Owner Alert (L1)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Install/roof quote > threshold idle 72h.', action: 'Pings owner directly with margin tier and days elapsed for a high-trust call.', outcome: 'Keeps major installs from stalling out.', verticals: ['all', 'hvac', 'roofing'], hipaaSafeMode: false, featured: false },
    { id: 'auto-07', number: '07', actionType: 'crm_native_quote_booking_setup', title: 'CRM-Native Quote & Booking Activation', category: 'Estimate & Pipeline Recovery', authority: 'CRM_NATIVE', authorityBadge: 'CRM-Native Rail', tierLabel: 'Foundation Sprint', trigger: '30-day Foundation Sprint onboarding.', action: 'Turns on native online booking windows, quote approvals, and arrival alerts inside your own CRM.', outcome: 'Uses SaaS features you already pay for.', verticals: ['all', 'hvac', 'roofing', 'auto'], hipaaSafeMode: false, featured: false },
    { id: 'auto-08', number: '08', actionType: 'crm_native_previsit_prep', title: 'Pre-Appointment Prep & No-Show Cut', category: 'Estimate & Pipeline Recovery', authority: 'CRM_NATIVE', authorityBadge: 'CRM-Native Rail', tierLabel: 'Growth', trigger: 'Confirmed booking in CRM or PMS.', action: 'Configures compliant prep checklists and reminders inside your CRM or HIPAA Dentrix/Weave rail.', outcome: 'Cuts day-of no-shows & wasted truck rolls.', verticals: ['all', 'hvac', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-09', number: '09', actionType: 'crm_native_post_invoice_review', title: 'Post-Invoice Review Trigger', category: 'Reputation & Reviews', authority: 'CRM_NATIVE', authorityBadge: 'CRM-Native Rail', tierLabel: 'Foundation Sprint', trigger: 'Completed visit or paid invoice.', action: 'Fires native CRM review requests paired with crew/chair QR review cards.', outcome: 'Sustains steady monthly 5-star reviews.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-10', number: '10', actionType: 'review_reply_copilot_draft', title: 'AI Review-Reply Co-Pilot', category: 'Reputation & Reviews', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Growth', trigger: 'New Google, Yelp, or FB review.', action: 'Drafts localized reply (strictly non-confirming HIPAA safe mode for dental/medical) for 1-click send.', outcome: '100% authentic reply cadence, zero PHI risk.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: true },
    { id: 'auto-11', number: '11', actionType: 'low_star_recovery_brief', title: '1-3 Star Service-Recovery Escalation', category: 'Reputation & Reviews', authority: 'L2_PREPARE', authorityBadge: 'Alert + Draft (L2)', tierLabel: 'Growth', trigger: '1-3 star review detected.', action: 'Escalates within minutes with calm public response draft plus private recovery call script.', outcome: 'Resolves issues fast before scores drop.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-12', number: '12', actionType: 'tech_review_leaderboard', title: 'Tech & Staff 5-Star Leaderboard', category: 'Reputation & Reviews', authority: 'L1_RECOMMEND', authorityBadge: 'Internal Digest (L1)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Weekly Friday review rollup.', action: 'Tallies verified crew, advisor, or hygienist shout-outs from new 5-star reviews.', outcome: 'Powers effortless monthly crew spiffs.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-13', number: '13', actionType: 'field_photo_gbp_pipeline_draft', title: 'Field-Photo-to-GBP & Social Pipeline', category: 'Field Proof & GEO', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Tech drops job photo + 1-line note.', action: 'Strips EXIF GPS & PII, then queues neighborhood GBP post, social caption, and project card for approval.', outcome: 'Fresh Map Pack & AI search proof weekly.', verticals: ['all', 'hvac', 'roofing', 'auto'], hipaaSafeMode: false, featured: true },
    { id: 'auto-14', number: '14', actionType: 'seasonal_campaign_draft', title: 'Seasonal Weather & Demand Drafting', category: 'Field Proof & GEO', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Heatwave, freeze, hail, or Q4 benefits.', action: 'Pre-stages seasonal GBP offers, hero callouts, and FAQ schema additions for 1-click sign-off.', outcome: 'Captures peak demand weeks ahead.', verticals: ['all', 'hvac', 'roofing', 'dental'], hipaaSafeMode: true, featured: false },
    { id: 'auto-15', number: '15', actionType: 'competitor_geo_shift_radar', title: 'Competitor & AI-Search Shift Radar', category: 'Field Proof & GEO', authority: 'L0_OBSERVE', authorityBadge: 'Guardrail (L0)', tierLabel: 'Growth', trigger: 'Scheduled 5x5 grid, AI answer samples & Search Console.', action: 'Logs Map Pack rank moves, sampled ChatGPT/Claude/Gemini/Perplexity/Google AI answers, and Google AI impressions and clicks by page from your own Search Console, kept as separate evidence.', outcome: 'Auditable evidence drives next month play.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-16', number: '16', actionType: 'pulse_uptime_form_watch', title: '24/7 Website Uptime & Form Watch', category: '24/7 Revenue Guardrails', authority: 'L0_OBSERVE', authorityBadge: '24/7 Guardrail (L0)', tierLabel: 'Foundation Sprint', trigger: 'Scheduled client site health probes.', action: 'Monitors uptime, SSL, speed, and authorized client form routing (post-close only).', outcome: 'Catches silent broken forms in minutes.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: true },
    { id: 'auto-17', number: '17', actionType: 'pulse_tag_integrity_monitor', title: 'GA4, Call-Tracking & Tag Monitor', category: '24/7 Revenue Guardrails', authority: 'L0_OBSERVE', authorityBadge: '24/7 Guardrail (L0)', tierLabel: 'Foundation Sprint', trigger: 'Post-deploy and scheduled checks.', action: 'Detects dropped GA4 conversion IDs, GTM containers, or call-pool script failures immediately.', outcome: 'Zero blind weeks on cost-per-booking.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-18', number: '18', actionType: 'gbp_description_update', title: 'Google Profile Edit & Rollback Shield', category: '24/7 Revenue Guardrails', authority: 'L2_PREPARE', authorityBadge: 'Guardrail + Rollback (L2)', tierLabel: 'Foundation Sprint', trigger: 'Unauthorized GBP edit suggested.', action: 'Alerts on category/hours/phone changes and prepares clean JSON rollback snapshot.', outcome: 'Stops competitor profile tampering fast.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-19', number: '19', actionType: 'negative_keyword_hygiene', title: 'Weekly Negative-Keyword Waste Sweep', category: '24/7 Revenue Guardrails', authority: 'L3_EXECUTE', authorityBadge: 'Policy-Capped ($0 Delta)', tierLabel: 'Growth', trigger: 'Weekly Google Ads search audit.', action: 'Filters DIY queries, job seekers, and out-of-territory clicks under $0 spend-delta rollback rules.', outcome: 'Stops wasted ad clicks every week.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-20', number: '20', actionType: 'crew_capacity_ad_pacing_draft', title: 'Crew-Capacity Ad Pacing Watchdog', category: '24/7 Revenue Guardrails', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Dispatch/bay schedule nears full.', action: 'Proposes shifting spend from low-ticket tune-ups toward high-margin installs or throttling.', outcome: 'Matches ad spend to open truck/chair slots.', verticals: ['all', 'hvac', 'roofing', 'auto'], hipaaSafeMode: false, featured: false },
    { id: 'auto-21', number: '21', actionType: 'closed_loop_crm_attribution_sync', title: 'Closed-Loop Read-Only CRM Sync', category: 'Attribution & Briefs', authority: 'L0_OBSERVE', authorityBadge: 'Read-Only Sync (L0)', tierLabel: 'Expansion', trigger: 'Scheduled read-only CRM export.', action: 'Ties ad clicks and Maps calls to collected revenue in Jobber/ServiceTitan/non-PHI Dentrix.', outcome: 'Proves true cost per booked job & profit.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: true },
    { id: 'auto-22', number: '22', actionType: 'monday_executive_brief', title: 'Monday Executive Brief & Ask Pimento', category: 'Attribution & Briefs', authority: 'L1_RECOMMEND', authorityBadge: 'Weekly Brief (L1)', tierLabel: 'Growth', trigger: 'Every Monday morning schedule.', action: 'Emails 2-minute summary of shipped Ledger work, 0% markup spend split, and Ask Pimento citation links.', outcome: 'Replaces 40-page agency fluff PDFs.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-23', number: '23', actionType: 'recurring_maintenance_recall_digest', title: 'Recurring Maintenance & Recall Digest', category: 'Estimate & Pipeline Recovery', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Customer reaches 6- or 12-month service interval in CRM.', action: 'Surfaces due-for-service accounts in Growth Room with 1-click approval to fire your native CRM reminder rail (HIPAA non-PHI safe).', outcome: 'Turns one-time repairs into repeat bookings.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-24', number: '24', actionType: 'gbp_qa_watchdog_draft', title: 'Google Q&A & Maps Question Watchdog', category: 'Reputation & Reviews', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Growth', trigger: 'New public question posted on Google Business Profile.', action: 'Alerts manager immediately and drafts a verified, keyword-clean answer for 1-click publishing.', outcome: 'Captures high-intent Maps shoppers before rivals answer.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-25', number: '25', actionType: 'citation_nap_drift_guardrail', title: 'Citation & Directory NAP Drift Guardrail', category: '24/7 Revenue Guardrails', authority: 'L0_OBSERVE', authorityBadge: '24/7 Guardrail (L0)', tierLabel: 'Foundation Sprint', trigger: 'Weekly parity scan across Apple Maps, Bing, Yelp & GBP.', action: 'Flags mismatched phone numbers, addresses, or holiday hours and logs exact fix steps in the Ledger.', outcome: 'Protects Map Pack trust and stops misrouted calls.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-26', number: '26', actionType: 'missed_call_hour_audit_brief', title: 'Unanswered Call & Peak-Hour Leak Audit', category: 'Attribution & Briefs', authority: 'L1_RECOMMEND', authorityBadge: 'Weekly Brief (L1)', tierLabel: 'Growth', trigger: 'Weekly read-only call-tracking & answer-rate rollup.', action: 'Breaks down missed vs. answered calls by hour, day, and ad campaign so you can fix staffing gaps without spam bots.', outcome: 'Plugs front-desk leak hours with zero extra ad spend.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false }
  ];

  const autoGrid = $('#autoGrid');
  if (autoGrid) {
    let activeVert = 'all';
    let activeCat = 'all';
    let searchQuery = '';
    let showAllAuto = autoGrid.dataset.showAll === 'true';
    const AUTO_CATEGORIES = [
      { key: 'Speed-to-Lead & Intake', num: '01', desc: 'Route new inquiries to your team in under 60 seconds with zero lost leads.' },
      { key: 'Estimate & Pipeline Recovery', num: '02', desc: 'Surface stalled quotes, high-ticket follow-ups, and native CRM booking rails.' },
      { key: 'Reputation & Reviews', num: '03', desc: 'Prepare draft review replies, flag negative ratings, and track crew shout-outs.' },
      { key: 'Field Proof & GEO', num: '04', desc: 'Turn job photos, seasonal demand, and local rankings into weekly proof.' },
      { key: '24/7 Revenue Guardrails', num: '05', desc: 'Catch broken forms, dropped tags, GBP edits, and ad-spend waste early.' },
      { key: 'Attribution & Briefs', num: '06', desc: 'Connect ad clicks and Maps calls to booked revenue in a 2-minute Monday brief.' }
    ];
    const openCats = new Set(['Speed-to-Lead & Intake']);
    const shortlist = new Set();
    const expandBtn = $('#autoExpandBtn');
    const toggleAllBtn = $('#autoToggleAll');
    const toolbarHint = $('#autoToolbarHint');
    const searchInput = $('#autoSearch');
    const countEl = $('#autoCount');
    const slBar = $('#autoShortlistBar');
    const slCount = $('#autoShortlistCount');
    const slNames = $('#autoShortlistNames');
    const slClear = $('#autoShortlistClear');

    const updateShortlistBar = () => {
      if (!slBar) return;
      const items = CLIENT_AUTOMATIONS.filter((w) => shortlist.has(w.id));
      slBar.hidden = items.length === 0;
      if (slCount) slCount.textContent = `${items.length} ${items.length === 1 ? 'workflow' : 'workflows'} shortlisted`;
      if (slNames) {
        const preview = items.slice(0, 3).map((w) => `#${w.number} ${w.title}`).join(' · ');
        slNames.textContent = items.length > 3 ? `${preview} +${items.length - 3} more` : preview;
      }
    };

    const renderAutos = () => {
      const q = searchQuery.trim().toLowerCase();
      const filtered = CLIENT_AUTOMATIONS.filter((w) => {
        const vertOk = activeVert === 'all' || w.verticals.includes(activeVert);
        const catOk = activeCat === 'all' || w.category === activeCat;
        const qOk = !q || `${w.title} ${w.category} ${w.trigger} ${w.action} ${w.outcome} ${w.authorityBadge} ${w.tierLabel}`.toLowerCase().includes(q);
        return vertOk && catOk && qOk;
      });
      const defaultSet = activeVert === 'all' && activeCat === 'all' && !q && !showAllAuto;
      const list = defaultSet ? filtered.filter((w) => w.featured).slice(0, 6) : filtered;

      if (countEl) countEl.textContent = `${list.length} / ${CLIENT_AUTOMATIONS.length}`;

      if (!list.length) {
        autoGrid.innerHTML = `<div class="ax-empty"><strong>No workflows match "${searchQuery}"</strong><p>Try clearing the search or switching trade/category filters.</p></div>`;
        return;
      }

      const WORKFLOW_SCENES = {
        'auto-01': { kind: 'form', url: 'peachtreehvac.com/repair', s1Label: 'Customer Form', s2Label: 'Routed in 6s', brand: 'Peachtree Comfort HVAC', pill: 'Same-Day', chip: 'AC Not Cooling', fieldLbl: 'Zip:', fieldVal: '30030', fieldOk: 'In Area', btn: 'Request Service', n1Ico: '#', n1Title: '#dispatch-leads · New AC Lead', n1Sub: 'Zip 30030 (In Area) · Google Maps', n1Tag: '6s', n2Ico: '✉', n2Title: 'To: dispatch@peachtreehvac.com', n2Sub: 'New Same-Day AC Lead · Call now', n2Tag: 'Sent' },
        'auto-02': { kind: 'form', url: 'peachtreehvac.com/book', s1Label: 'Web Booking', s2Label: 'CRM Synced', brand: 'Online Booking Request', pill: 'GCLID Tagged', chip: 'Heat Pump', fieldLbl: 'Lead:', fieldVal: 'Sarah M.', fieldOk: 'Verified', btn: 'Confirm Request', n1Ico: 'J', n1Title: 'Jobber CRM · New Request Created', n1Sub: 'Sarah M. · GCLID + Source attached', n1Tag: 'Synced', n2Ico: '✓', n2Title: 'Dedupe Guard · 0 Duplicates', n2Sub: 'Matched to existing customer record', n2Tag: 'Clean' },
        'auto-03': { kind: 'form', url: '7:30 AM Daily Schedule', s1Label: 'Overnight Queue', s2Label: 'Sheet Emailed', brand: 'Overnight Lead Rollup', pill: '4 Leads', chip: '$4,800 Install', fieldLbl: 'Top Zip:', fieldVal: '30030', fieldOk: 'High Margin', btn: 'Build Call Sheet', n1Ico: '✉', n1Title: '7:30 AM Priority Call Sheet', n1Sub: '4 overnight leads ranked by margin & zip', n1Tag: '7:30 AM', n2Ico: '★', n2Title: '#1 Call: Emergency AC Install', n2Sub: 'Submitted 11:14 PM · Zip 30030', n2Tag: 'Top Pick' },
        'auto-04': { kind: 'form', url: 'Call Tracking · Google Ads', s1Label: 'Missed Ad Call', s2Label: 'Escalated', brand: 'Inbound Paid Ad Call', pill: 'Google Ads', chip: 'No Answer 25s', fieldLbl: 'Keyword:', fieldVal: 'ac repair', fieldOk: 'Logged', btn: 'Alert Backup', n1Ico: '!', n1Title: 'Backup Dispatcher Alerted', n1Sub: 'Paid ad call missed · Campaign attached', n1Tag: 'Instant', n2Ico: '☎', n2Title: 'Human Callback Queued', n2Sub: 'Zero SMS spam bots · Real staff calls back', n2Tag: 'Safe' },

        'auto-05': { kind: 'pipeline', url: 'Jobber · Open Estimates', s1Label: 'Idle 7 Days', s2Label: '1-Click OK', deal: '$4,800', dealTitle: 'Heat Pump Install #4812', age: 'Idle 7d · Unopened', crm: 'Jobber', pct: 78, n1Ico: 'L2', n1Title: 'Growth Room · Approval Ready', n1Sub: 'Calm check-in drafted for $4,800 quote', n1Tag: '1-Click OK', n2Ico: 'J', n2Title: 'Sends Only After Owner Sign-Off', n2Sub: 'Logs directly inside your Jobber rail', n2Tag: 'Protected' },
        'auto-06': { kind: 'pipeline', url: 'Pipeline · High-Ticket', s1Label: 'Idle 72h', s2Label: 'Owner Alerted', deal: '$14,200', dealTitle: 'Full Roof Replacement', age: 'Idle 72h · High Margin', crm: 'ServiceTitan', pct: 90, n1Ico: '★', n1Title: 'Direct Owner Escalation', n1Sub: '$14,200 roof quote idle 72h · High margin', n1Tag: 'Priority', n2Ico: '☎', n2Title: 'High-Trust Follow-Up Ready', n2Sub: 'Full estimate history attached', n2Tag: 'Sent' },
        'auto-07': { kind: 'pipeline', url: 'CRM Native Activation', s1Label: 'Setup Rail', s2Label: 'Rails Active', deal: '100%', dealTitle: 'Native Booking & Quote Rail', age: 'Jobber / ServiceTitan', crm: 'Client-Owned', pct: 100, n1Ico: '✓', n1Title: 'Native CRM Booking Active', n1Sub: 'Uses software you already pay for', n1Tag: 'Live', n2Ico: '✓', n2Title: 'Arrival & Quote Reminders On', n2Sub: '100% client-owned credentials', n2Tag: 'Yours' },
        'auto-08': { kind: 'pipeline', url: 'CRM Appointment Rail', s1Label: 'Booked Visit', s2Label: 'Prep Sent', deal: '9:00 AM', dealTitle: 'Confirmed Visit #4819', age: 'Tomorrow · Tech Assigned', crm: 'CRM / Dentrix', pct: 64, n1Ico: '✓', n1Title: 'Prep Checklist Fired in CRM', n1Sub: 'Clear window + arrival prep sent', n1Tag: 'Sent', n2Ico: '✓', n2Title: 'No-Show Risk Reduced', n2Sub: 'HIPAA-safe & CRM-native rail', n2Tag: 'Verified' },

        'auto-09': { kind: 'review', url: 'Invoice Paid · Job #4812', s1Label: 'Job Complete', s2Label: 'Review Asked', stars: '★★★★★', reviewer: 'Invoice Paid · $1,140', quote: 'Tech Marcus finished install · Ready for review request + crew QR card.', badge: 'Paid', n1Ico: '★', n1Title: 'CRM Review Request Sent', n1Sub: 'Native Jobber / Housecall Pro email', n1Tag: 'Triggered', n2Ico: 'QR', n2Title: 'Paired With Crew QR Card', n2Sub: 'Steady monthly 5-star review velocity', n2Tag: 'Active' },
        'auto-10': { kind: 'review', url: 'Google Business Profile', s1Label: 'New 5★ Review', s2Label: '1-Click OK', stars: '★★★★★', reviewer: 'David R. · Verified Local', quote: '"Showed up same day, upfront price, AC blowing cold in an hour."', badge: 'Just now', n1Ico: 'L2', n1Title: 'Localized Reply Drafted', n1Sub: 'Non-confirming HIPAA-safe wording', n1Tag: '1-Click OK', n2Ico: 'G', n2Title: 'Posts Only On Your Approval', n2Sub: '100% authentic owner reply cadence', n2Tag: 'Ready' },
        'auto-11': { kind: 'review', url: 'Reputation Guardrail', s1Label: '2★ Alert', s2Label: 'Escalated', stars: '★★☆☆☆', reviewer: 'Dana K. · Google Review', quote: '"Tech arrived late and left a dusty filter box in the hallway."', badge: '2 Min SLA', n1Ico: '!', n1Title: 'Manager Escalation Sent', n1Sub: 'Private recovery call script attached', n1Tag: '2 Min', n2Ico: 'L2', n2Title: 'Calm Public Reply Drafted', n2Sub: 'Awaiting owner 1-click approval', n2Tag: '1-Click OK' },
        'auto-12': { kind: 'review', url: 'Friday Weekly Rollup', s1Label: '9 New 5★', s2Label: 'Digest Sent', stars: '★★★★★', reviewer: 'Weekly Crew Shout-Outs', quote: 'Marcus (4 mentions) · Elena (3 mentions) · Sam (2 mentions)', badge: 'Friday', n1Ico: '★', n1Title: 'Crew Leaderboard Emailed', n1Sub: 'Marcus (4) · Elena (3) · Sam (2)', n1Tag: 'Friday', n2Ico: '$', n2Title: 'Ready For Monthly Spiffs', n2Sub: 'Zero manual spreadsheet counting', n2Tag: 'Emailed' },

        'auto-13': { kind: 'media', url: 'Field Photo Pipeline', s1Label: 'EXIF Strip', s2Label: 'GBP Queued', mediaTag: 'IMG_4029.jpg', mediaSub: 'Heat Pump Install · Decatur', scanLbl: 'Stripping GPS EXIF & PII...', n1Ico: 'G', n1Title: 'Neighborhood GBP Post Ready', n1Sub: 'EXIF GPS & license plates stripped', n1Tag: '1-Click OK', n2Ico: 'AI', n2Title: 'Project Card + Social Staged', n2Sub: 'Fresh Map Pack & AI proof weekly', n2Tag: 'Queued' },
        'auto-14': { kind: 'media', url: 'Local Weather & Demand', s1Label: '95°F Forecast', s2Label: 'Offer Staged', mediaTag: '95°F HEATWAVE', mediaSub: 'Peak AC Demand · 5-Day Alert', scanLbl: 'Staging seasonal GBP & FAQ schema...', n1Ico: 'L2', n1Title: 'Seasonal GBP Offer Staged', n1Sub: 'Hero banner + FAQ schema prepared', n1Tag: '1-Click OK', n2Ico: '✓', n2Title: 'Live Weeks Before Rivals', n2Sub: 'Publishes only when you click OK', n2Tag: 'Ready' },
        'auto-15': { kind: 'media', url: '5x5 Grid & AI Radar', s1Label: 'Weekly Scan', s2Label: 'Shift Logged', mediaTag: '5×5 MAP + 5 AI', mediaSub: '25 Grid Pins · 5 AI Surfaces', scanLbl: 'Auditing ChatGPT, Claude & Gemini...', n1Ico: '◎', n1Title: 'Map Pack Shift Logged', n1Sub: '4/25 -> 7/25 Top-3 intersections', n1Tag: 'Logged', n2Ico: 'AI', n2Title: '5-Surface AI Citation Check', n2Sub: 'ChatGPT, Claude, Gemini, Perplexity, Google', n2Tag: 'Audited' },

        'auto-16': { kind: 'monitor', url: '24/7 Site Health Probe', s1Label: 'Live Probe', s2Label: '200 OK', m1: ['SSL', 'Valid'], m2: ['Mobile LCP', '0.9s'], m3: ['Form', '200 OK'], n1Ico: '✓', n1Title: 'Site & Form Verified 200 OK', n1Sub: 'SSL, speed, and form routing healthy', n1Tag: '200 OK', n2Ico: '!', n2Title: 'Instant Alert If Anything Drops', n2Sub: 'Catches silent broken forms in minutes', n2Tag: '24/7' },
        'auto-17': { kind: 'monitor', url: 'Tag Integrity Monitor', s1Label: 'Tag Audit', s2Label: 'Verified', m1: ['GA4 ID', 'Active'], m2: ['GTM', 'Loaded'], m3: ['Call Pool', '100%'], n1Ico: '✓', n1Title: 'All Conversion Tags Healthy', n1Sub: 'GA4, GTM, and call-tracking intact', n1Tag: 'Verified', n2Ico: '✓', n2Title: 'Zero Blind Attribution Weeks', n2Sub: 'Instant alert if any tag drops', n2Tag: 'Guarded' },
        'auto-18': { kind: 'monitor', url: 'GBP Rollback Shield', s1Label: 'Edit Flagged', s2Label: 'Shielded', m1: ['Hours', 'Edited!'], m2: ['Snapshot', 'Locked'], m3: ['Status', 'Alert'], n1Ico: '!', n1Title: 'Profile Tampering Flagged', n1Sub: 'External hours/category edit caught', n1Tag: 'Alert', n2Ico: '↺', n2Title: '1-Click JSON Rollback Ready', n2Sub: 'Restores verified profile instantly', n2Tag: 'Shielded' },
        'auto-19': { kind: 'monitor', url: 'Google Ads Hygiene', s1Label: 'Waste Audit', s2Label: 'Cleaned', m1: ['DIY Terms', '18 Found'], m2: ['Spend Delta', '$0'], m3: ['Rollback', 'Ready'], n1Ico: '✓', n1Title: '18 Wasted Terms Blocked', n1Sub: 'DIY, job seekers & out-of-area filtered', n1Tag: 'Cleaned', n2Ico: '↺', n2Title: '$0 Delta · Rollback Logged', n2Sub: 'Every change recorded in Ledger', n2Tag: 'Logged' },
        'auto-20': { kind: 'monitor', url: 'Capacity Ad Pacing', s1Label: '92% Full', s2Label: '1-Click OK', m1: ['Trucks', '92% Full'], m2: ['Open Slots', '2 Left'], m3: ['Action', 'Shift'], n1Ico: 'L2', n1Title: 'Ad Pacing Shift Proposed', n1Sub: 'Pause tune-ups -> push installs', n1Tag: '1-Click OK', n2Ico: '✓', n2Title: 'Spend Matches Crew Capacity', n2Sub: 'Never pay for jobs you cannot run', n2Tag: 'Aligned' },

        'auto-21': { kind: 'ledger', url: 'Read-Only CRM Sync', s1Label: 'Revenue Sync', s2Label: 'Matched', b1: ['Maps', '$14', 88], b2: ['Ads', '$41', 64], b3: ['Forms', '$33', 46], n1Ico: '$', n1Title: 'True Cost/Booked Job Updated', n1Sub: 'Maps $14/job · Ads $41/job', n1Tag: 'Synced', n2Ico: '✓', n2Title: 'Read-Only · Zero Write-Back', n2Sub: 'HIPAA non-PHI compliant export', n2Tag: 'Safe' },
        'auto-22': { kind: 'ledger', url: 'Monday 8:00 AM Brief', s1Label: 'Weekly Brief', s2Label: 'Emailed', b1: ['Booked', '44', 92], b2: ['Receipts', '6', 68], b3: ['Markup', '0%', 22], n1Ico: '✉', n1Title: 'Monday Executive Brief Sent', n1Sub: 'Shipped work, booked jobs & spend split', n1Tag: '8:00 AM', n2Ico: '?', n2Title: 'Ask Pimento Citations Linked', n2Sub: 'Replaces 40-page agency fluff PDFs', n2Tag: '2 Min' },
        'auto-23': { kind: 'pipeline', url: 'CRM Service Intervals', s1Label: '12 Due Soon', s2Label: '1-Click OK', deal: '12 Accts', dealTitle: '6-Month Tune-Up & Recall Batch', age: 'Due This Month · Native CRM', crm: 'Jobber / Dentrix', pct: 84, n1Ico: 'L2', n1Title: 'Growth Room · Recall List Ready', n1Sub: '12 past customers due for routine service', n1Tag: '1-Click OK', n2Ico: '✓', n2Title: 'Fires Inside Your Own CRM Rail', n2Sub: 'HIPAA non-PHI compliant · Zero spam bots', n2Tag: 'Protected' },
        'auto-24': { kind: 'review', url: 'Google Maps Q&A', s1Label: 'New Question', s2Label: '1-Click OK', stars: 'Q&A', reviewer: 'Public Google Maps Shopper', quote: '"Do you service zip 30030 for same-day AC compressor repair?"', badge: 'High Intent', n1Ico: 'L2', n1Title: 'Verified Answer Drafted', n1Sub: 'Exact service area & same-day hours included', n1Tag: '1-Click OK', n2Ico: 'G', n2Title: 'Publishes Only On Your Approval', n2Sub: 'Stops random Local Guides answering for you', n2Tag: 'Ready' },
        'auto-25': { kind: 'monitor', url: 'Directory Parity Scan', s1Label: 'NAP Audit', s2Label: 'Mismatch Caught', m1: ['GBP', 'Matched'], m2: ['Apple Maps', 'Old Suite'], m3: ['Yelp', 'Matched'], n1Ico: '!', n1Title: 'Apple Maps Address Drift Flagged', n1Sub: 'Old suite # detected before rankings slip', n1Tag: 'Alert', n2Ico: '✓', n2Title: 'Exact Fix Logged In Ledger', n2Sub: 'Keeps NAP citations 100% consistent', n2Tag: 'Guarded' },
        'auto-26': { kind: 'ledger', url: 'Call-Tracking Rollup', s1Label: 'Answer Audit', s2Label: 'Brief Sent', b1: ['8-11 AM', '94%', 94], b2: ['12-1 PM', '61%', 61], b3: ['2-5 PM', '89%', 89], n1Ico: '☎', n1Title: 'Lunch-Hour Leak Highlighted', n1Sub: '12-1 PM accounted for 58% of missed ad calls', n1Tag: 'Insight', n2Ico: '✓', n2Title: 'Staffing Fix · Zero Spam Bots', n2Sub: 'Recovers paid leads without extra ad spend', n2Tag: 'Emailed' }
      };

      const renderScene1 = (s) => {
        if (s.kind === 'form') {
          return `
            <div class="wfc-ui wfc-ui--paper wfc-form">
              <div class="wfc-form__top">
                <strong>${s.brand}</strong>
                <span class="wfc-tag wfc-tag--sage">${s.pill}</span>
              </div>
              <div class="wfc-form__chips">
                <span class="wfc-chip">${s.chip}</span>
                <span class="wfc-chip wfc-chip--muted">Other issue</span>
              </div>
              <div class="wfc-form__row">
                <div class="wfc-input"><span>${s.fieldLbl} <b class="wfc-val"></b></span><em class="wfc-ok">&#10003; ${s.fieldOk}</em></div>
                <div class="wfc-cta">${s.btn}</div>
              </div>
              <svg class="wfc-cur" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 3l7.2 17.2 2.4-6.4 6.4-2.4L4 3z" fill="#181b16" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>
            </div>`;
        }
        if (s.kind === 'pipeline') {
          return `
            <div class="wfc-ui wfc-ui--paper wfc-pipe">
              <div class="wfc-pipe__top">
                <span class="wfc-tag wfc-tag--ink">${s.crm}</span>
                <strong class="wfc-pipe__amt">${s.deal}</strong>
              </div>
              <div class="wfc-pipe__title">${s.dealTitle}</div>
              <div class="wfc-pipe__meta"><span>${s.age}</span><em>Watching SLA</em></div>
              <div class="wfc-pipe__track"><i style="--p:${s.pct}%"></i></div>
            </div>`;
        }
        if (s.kind === 'review') {
          return `
            <div class="wfc-ui wfc-ui--paper wfc-rev">
              <div class="wfc-rev__top">
                <span class="wfc-rev__stars">${s.stars}</span>
                <span class="wfc-tag wfc-tag--gold">${s.badge}</span>
              </div>
              <strong class="wfc-rev__who">${s.reviewer}</strong>
              <p class="wfc-rev__quote">${s.quote}</p>
            </div>`;
        }
        if (s.kind === 'media') {
          return `
            <div class="wfc-ui wfc-ui--dark wfc-media">
              <div class="wfc-media__vp">
                <span class="wfc-media__tag">${s.mediaTag}</span>
                <span class="wfc-media__laser"></span>
                <div class="wfc-media__grid"><i></i><i></i><i></i><i></i><i></i><i></i></div>
              </div>
              <div class="wfc-media__meta">
                <strong>${s.mediaSub}</strong>
                <span>${s.scanLbl}</span>
              </div>
            </div>`;
        }
        if (s.kind === 'monitor') {
          return `
            <div class="wfc-ui wfc-ui--dark wfc-mon">
              <div class="wfc-mon__kpis">
                <div><span>${s.m1[0]}</span><strong>${s.m1[1]}</strong></div>
                <div><span>${s.m2[0]}</span><strong>${s.m2[1]}</strong></div>
                <div><span>${s.m3[0]}</span><strong>${s.m3[1]}</strong></div>
              </div>
              <div class="wfc-mon__wave">
                <svg viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">
                  <path class="wfc-ecg" d="M0 20 H48 L58 20 L66 6 L76 31 L84 13 L92 20 H152 L160 10 L168 27 L176 20 H240" />
                </svg>
              </div>
            </div>`;
        }
        return `
          <div class="wfc-ui wfc-ui--paper wfc-led">
            <div class="wfc-led__head">
              <strong>Weekly Rollup</strong>
              <span class="wfc-tag wfc-tag--sage">Verified</span>
            </div>
            <div class="wfc-led__bars">
              <div class="wfc-lb"><span>${s.b1[0]}</span><div><i style="--w:${s.b1[2]}%"></i></div><strong>${s.b1[1]}</strong></div>
              <div class="wfc-lb"><span>${s.b2[0]}</span><div><i style="--w:${s.b2[2]}%"></i></div><strong>${s.b2[1]}</strong></div>
              <div class="wfc-lb"><span>${s.b3[0]}</span><div><i style="--w:${s.b3[2]}%"></i></div><strong>${s.b3[1]}</strong></div>
            </div>
          </div>`;
      };

      const cardTimers = new WeakMap();
      const clearCardTimers = (card) => {
        const arr = cardTimers.get(card);
        if (arr) { arr.forEach(clearTimeout); cardTimers.set(card, []); }
      };

      const resetCardScene = (card) => {
        clearCardTimers(card);
        const s = WORKFLOW_SCENES[card.dataset.workflowId];
        if (!s) return;
        card.classList.remove('is-playing', 'is-done');
        $('.wfc__s1', card)?.classList.remove('is-out');
        $('.wfc__s2', card)?.classList.remove('is-in');
        $('.wfc-chip', card)?.classList.remove('is-on');
        $('.wfc-input', card)?.classList.remove('is-focus');
        const val = $('.wfc-val', card);
        if (val) val.textContent = '';
        $('.wfc-ok', card)?.classList.remove('is-on');
        const cta = $('.wfc-cta', card);
        if (cta) { cta.classList.remove('is-press', 'is-sent'); cta.textContent = s.btn; }
        const cur = $('.wfc-cur', card);
        if (cur) { cur.style.opacity = '0'; cur.style.transform = 'translate(220px, 92px)'; }
        const bdg = $('.wfc__bdg', card);
        if (bdg) bdg.textContent = s.s1Label;
        const pf = $('.wfc__pf', card);
        if (pf) {
          pf.style.transition = 'none';
          pf.style.transform = 'scaleX(0)';
        }
      };

      const playCardScene = (card) => {
        resetCardScene(card);
        const s = WORKFLOW_SCENES[card.dataset.workflowId];
        if (!s) return;
        const arr = [];
        const at = (ms, fn) => arr.push(setTimeout(fn, ms));
        cardTimers.set(card, arr);

        const s1 = $('.wfc__s1', card);
        const s2 = $('.wfc__s2', card);
        const bdg = $('.wfc__bdg', card);
        const pf = $('.wfc__pf', card);

        if (reduce) {
          s1?.classList.add('is-out');
          s2?.classList.add('is-in');
          card.classList.add('is-playing', 'is-done');
          if (bdg) bdg.textContent = s.s2Label;
          if (pf) {
            pf.style.transition = 'none';
            pf.style.transform = 'scaleX(1)';
          }
          return;
        }

        card.classList.add('is-playing');

        const chars = s.kind === 'form' ? s.fieldVal.split('') : [];
        const afterType = 1020 + chars.length * 70;
        const totalMs = s.kind === 'form' ? afterType + 780 : 1080;

        if (pf) {
          void pf.offsetWidth;
          pf.style.transition = `transform ${totalMs}ms cubic-bezier(0.25, 0.8, 0.25, 1)`;
          pf.style.transform = 'scaleX(1)';
        }

        if (s.kind === 'form') {
          const cur = $('.wfc-cur', card);
          const chip = $('.wfc-chip', card);
          const inp = $('.wfc-input', card);
          const val = $('.wfc-val', card);
          const ok = $('.wfc-ok', card);
          const cta = $('.wfc-cta', card);

          if (cur) { cur.style.opacity = '1'; cur.style.transform = 'translate(220px, 92px)'; }
          at(160, () => { if (cur) cur.style.transform = 'translate(62px, 44px)'; });
          at(480, () => { chip?.classList.add('is-on'); });
          at(720, () => {
            if (cur) cur.style.transform = 'translate(94px, 82px)';
            inp?.classList.add('is-focus');
          });
          chars.forEach((ch, idx) => {
            at(920 + idx * 70, () => {
              if (val) val.textContent += ch;
            });
          });
          at(afterType, () => { ok?.classList.add('is-on'); if (cur) cur.style.transform = 'translate(228px, 84px)'; });
          at(afterType + 300, () => { cta?.classList.add('is-press'); });
          at(afterType + 440, () => {
            cta?.classList.remove('is-press');
            cta?.classList.add('is-sent');
            if (cta) cta.textContent = '✓ Sent';
            if (cur) cur.style.opacity = '0';
          });
          at(totalMs, () => {
            s1?.classList.add('is-out');
            s2?.classList.add('is-in');
            card.classList.add('is-done');
            if (bdg) bdg.textContent = s.s2Label;
          });
        } else {
          at(totalMs, () => {
            s1?.classList.add('is-out');
            s2?.classList.add('is-in');
            card.classList.add('is-done');
            if (bdg) bdg.textContent = s.s2Label;
          });
        }
      };

      const renderCard = (w) => {
        const railTone = w.authority === 'L2_PREPARE' ? 'is-l2' : w.authority === 'L3_EXECUTE' ? 'is-l3' : 'is-safe';
        const authCls = w.authority === 'L2_PREPARE' ? 'wfc-pill wfc-pill--l2' : w.authority === 'L3_EXECUTE' ? 'wfc-pill wfc-pill--l3' : 'wfc-pill';
        const hipaaBadge = w.hipaaSafeMode && activeVert === 'dental'
          ? '<span class="wfc-pill wfc-pill--hipaa">HIPAA Non-PHI</span>'
          : '';
        const picked = shortlist.has(w.id);
        const s = WORKFLOW_SCENES[w.id];
        return `
          <article class="wfc ${railTone}${picked ? ' is-picked' : ''}" data-workflow-id="${w.id}">
            <div class="wfc__canvas wfc__canvas--${s.kind}" data-axs-play title="Hover or click to preview workflow">
              <div class="wfc__ctop">
                <span class="wfc__url">${s.url}</span>
                <span class="wfc__status"><i></i><em class="wfc__bdg">${s.s1Label}</em></span>
              </div>
              <div class="wfc__stage">
                <div class="wfc__scene wfc__s1">${renderScene1(s)}</div>
                <div class="wfc__scene wfc__s2">
                  <div class="wfc-notif wfc-notif--1">
                    <span class="wfc-notif__ico">${s.n1Ico}</span>
                    <div class="wfc-notif__txt"><strong>${s.n1Title}</strong><small>${s.n1Sub}</small></div>
                    <em class="wfc-notif__tag">${s.n1Tag}</em>
                  </div>
                  <div class="wfc-notif wfc-notif--2">
                    <span class="wfc-notif__ico is-g">${s.n2Ico}</span>
                    <div class="wfc-notif__txt"><strong>${s.n2Title}</strong><small>${s.n2Sub}</small></div>
                    <em class="wfc-notif__tag is-g">${s.n2Tag}</em>
                  </div>
                </div>
              </div>
              <span class="wfc__cue">Hover or click to run</span>
              <div class="wfc__prog"><i class="wfc__pf"></i></div>
            </div>
            <div class="wfc__body">
              <div class="wfc__meta">
                <span class="wfc__num">#${w.number}</span>
                <span class="${authCls}">${w.authorityBadge}</span>
                ${hipaaBadge}
                <span class="wfc__tier">${w.tierLabel}</span>
              </div>
              <h4 class="wfc__title">${w.title}</h4>
              <p class="wfc__outcome">${w.outcome}</p>
              <div class="wfc__details" hidden>
                <p><strong>Trigger:</strong> ${w.trigger}</p>
                <p><strong>Action:</strong> ${w.action}</p>
              </div>
              <div class="wfc__foot">
                <button type="button" class="wfc__detbtn" data-toggle-pipe aria-expanded="false">How it works &#9662;</button>
                <button type="button" class="wfc__pickbtn${picked ? ' is-picked' : ''}" data-pick-auto="${w.id}" aria-pressed="${picked}">
                  ${picked ? '&#10003; Shortlisted' : '+ Shortlist'}
                </button>
              </div>
            </div>
          </article>
        `;
      };

      const useGrouped = showAllAuto && autoGrid.dataset.showAll === 'true';
      autoGrid.classList.toggle('ax-grid--grouped', useGrouped);

      if (useGrouped) {
        const autoOpenAll = !!q || activeCat !== 'all';
        const groups = AUTO_CATEGORIES
          .map((cat) => ({ cat, items: list.filter((w) => w.category === cat.key) }))
          .filter((g) => g.items.length > 0);

        autoGrid.innerHTML = groups.map(({ cat, items }) => {
          const isOpen = autoOpenAll || openCats.has(cat.key);
          const countTxt = `${items.length} ${items.length === 1 ? 'workflow' : 'workflows'}`;
          return `
            <section class="ax-group${isOpen ? ' is-open' : ''}" data-ax-group="${cat.key}">
              <button type="button" class="ax-group__head" data-ax-toggle="${cat.key}" aria-expanded="${isOpen}">
                <span class="ax-group__num">${cat.num}</span>
                <span class="ax-group__meta">
                  <strong>${cat.key}</strong>
                  <span>${cat.desc}</span>
                </span>
                <span class="ax-group__right">
                  <span class="ax-group__count">${countTxt}</span>
                  <span class="ax-group__chev" aria-hidden="true">&#9662;</span>
                </span>
              </button>
              <div class="ax-group__body"${isOpen ? '' : ' hidden'}>
                <div class="ax-group__grid">
                  ${items.map(renderCard).join('')}
                </div>
              </div>
            </section>
          `;
        }).join('');

        const syncToolbar = () => {
          const groupEls = $$('.ax-group', autoGrid);
          const openCount = groupEls.filter((g) => g.classList.contains('is-open')).length;
          const totalGroups = groupEls.length;
          const allOpen = totalGroups > 0 && openCount === totalGroups;
          if (toggleAllBtn) {
            toggleAllBtn.hidden = totalGroups <= 1;
            toggleAllBtn.setAttribute('aria-expanded', String(allOpen));
            toggleAllBtn.textContent = allOpen ? 'Collapse all' : `Expand all ${totalGroups}`;
          }
          if (toolbarHint) {
            toolbarHint.textContent = totalGroups === 1
              ? `Showing 1 category (${list.length} ${list.length === 1 ? 'workflow' : 'workflows'})`
              : `${openCount} of ${totalGroups} categories open · Click any header to toggle`;
          }
        };

        $$('[data-ax-toggle]', autoGrid).forEach((btn) => {
          btn.addEventListener('click', () => {
            const key = btn.dataset.axToggle;
            const grp = btn.closest('.ax-group');
            const body = $('.ax-group__body', grp);
            if (!grp || !body) return;
            const willOpen = !grp.classList.contains('is-open');
            grp.classList.toggle('is-open', willOpen);
            body.hidden = !willOpen;
            btn.setAttribute('aria-expanded', String(willOpen));
            if (willOpen) openCats.add(key);
            else openCats.delete(key);
            syncToolbar();
          });
        });

        syncToolbar();
      } else {
        autoGrid.innerHTML = list.map(renderCard).join('');
      }

      $$('.wfc', autoGrid).forEach((card) => {
        card.addEventListener('mouseenter', () => playCardScene(card));
        card.addEventListener('mouseleave', () => resetCardScene(card));
        $('[data-axs-play]', card)?.addEventListener('click', () => playCardScene(card));
      });

      $$('[data-toggle-pipe]', autoGrid).forEach((btn) => {
        btn.addEventListener('click', () => {
          const card = btn.closest('.wfc');
          const box = $('.wfc__details', card);
          if (!box) return;
          const open = box.hidden;
          box.hidden = !open;
          btn.setAttribute('aria-expanded', String(open));
          btn.innerHTML = open ? 'Hide details &#9652;' : 'How it works &#9662;';
        });
      });

      $$('[data-pick-auto]', autoGrid).forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pickAuto;
          if (shortlist.has(id)) shortlist.delete(id);
          else shortlist.add(id);
          updateShortlistBar();
          renderAutos();
        });
      });

      if (!reduce) {
        $$('.wfc', autoGrid).forEach((card) => {
          card.addEventListener('pointermove', (e) => {
            const r = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
            card.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
          });
        });
      }

      if (expandBtn) {
        const isFiltered = activeVert !== 'all' || activeCat !== 'all' || !!q;
        expandBtn.hidden = isFiltered;
        expandBtn.setAttribute('aria-expanded', String(showAllAuto));
        expandBtn.querySelector('span').textContent = showAllAuto ? 'Show flagship 6' : `Show all ${CLIENT_AUTOMATIONS.length} workflows`;
      }
    };

    toggleAllBtn?.addEventListener('click', () => {
      const groupEls = $$('.ax-group', autoGrid);
      const allOpen = groupEls.length > 0 && groupEls.every((g) => g.classList.contains('is-open'));
      if (allOpen) {
        openCats.clear();
      } else {
        groupEls.forEach((g) => openCats.add(g.dataset.axGroup));
      }
      renderAutos();
    });

    $$('[data-auto-vert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeVert = btn.dataset.autoVert;
        $$('[data-auto-vert]').forEach((b) => b.classList.toggle('is-on', b === btn));
        renderAutos();
      });
    });

    $$('[data-auto-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.autoCat;
        $$('[data-auto-cat]').forEach((b) => b.classList.toggle('is-on', b === btn));
        if (activeCat !== 'all') openCats.add(activeCat);
        renderAutos();
      });
    });

    searchInput?.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderAutos();
    });

    slClear?.addEventListener('click', () => {
      shortlist.clear();
      updateShortlistBar();
      renderAutos();
    });

    /* ---------- Workflow Sprint Scope Modal (#autoScopeDialog) ---------- */
    const scopeDialog = $('#autoScopeDialog');
    const scopeOpenBtn = $('#autoScopeOpen');
    const scopeCloseBtn = $('#autoScopeClose');
    const scopeForm = $('#autoScopeForm');
    const scopeDone = $('#autoScopeDone');
    const asChips = $('#asChips');
    const asPickedHeading = $('#asPickedHeading');
    const asTierHint = $('#asTierHint');
    const asErr = $('#asErr');

    const renderScopeModal = () => {
      const items = CLIENT_AUTOMATIONS.filter((w) => shortlist.has(w.id));
      if (asPickedHeading) {
        asPickedHeading.textContent = `${items.length} ${items.length === 1 ? 'workflow' : 'workflows'} carried over`;
      }
      if (asTierHint) {
        asTierHint.textContent = items.length >= 6
          ? 'Expansion (Custom scope · Full catalog included)'
          : 'Workflow Automation Sprint (Starts from $2,500 · 3 weeks)';
      }
      if (asChips) {
        asChips.innerHTML = items.map((w) => `
          <span class="scope-chip">
            <b>#${w.number}</b> ${w.title}
            <button type="button" data-rm-scope="${w.id}" aria-label="Remove ${w.title}">&times;</button>
          </span>
        `).join('');
        $$('[data-rm-scope]', asChips).forEach((rm) => {
          rm.addEventListener('click', () => {
            shortlist.delete(rm.dataset.rmScope);
            updateShortlistBar();
            renderAutos();
            if (shortlist.size === 0) scopeDialog?.close();
            else renderScopeModal();
          });
        });
      }
    };

    scopeOpenBtn?.addEventListener('click', () => {
      if (!scopeDialog || shortlist.size === 0) return;
      renderScopeModal();
      if (scopeForm) scopeForm.hidden = false;
      if (scopeDone) scopeDone.hidden = true;
      if (asErr) asErr.textContent = '';
      scopeDialog.showModal();
      mountTurnstile(scopeForm, 'light');
    });
    scopeCloseBtn?.addEventListener('click', () => scopeDialog?.close());
    scopeDialog?.addEventListener('click', (e) => {
      if (e.target === scopeDialog) scopeDialog.close();
    });

    scopeForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const biz = $('#asBiz')?.value.trim() || '';
      const email = $('#asEmail')?.value.trim() || '';
      const crm = $('#asCrm')?.value || '';
      const extra = $('#asNotes')?.value.trim() || '';
      if (biz.length < 2) {
        if (asErr) asErr.textContent = 'Please enter your business name or website.';
        $('#asBiz')?.focus();
        return;
      }
      if (!okEmail(email)) {
        if (asErr) asErr.textContent = 'Please enter a valid work email.';
        $('#asEmail')?.focus();
        return;
      }
      if (asErr) asErr.textContent = '';
      const items = CLIENT_AUTOMATIONS.filter((w) => shortlist.has(w.id));
      const workflowList = items.map((w) => `#${w.number} ${w.title}`).join(', ');
      const notes = [
        `CRM: ${crm}`,
        `Shortlisted (${items.length}): ${workflowList}`,
        extra ? `Notes: ${extra}` : ''
      ].filter(Boolean).join(' | ');

      const btn = $('#asSubmit');
      if (btn) btn.disabled = true;
      try {
        const res = await postLead({
          business: biz,
          website: biz.includes('.') ? biz : '',
          email,
          notes,
          source: 'automations-sprint-scope'
        }, scopeForm);
        if (!res.ok) {
          if (asErr) asErr.textContent = res.error || 'Complete the quick check above and try again.';
          if (btn) btn.disabled = false;
          return;
        }
        if (scopeForm) scopeForm.hidden = true;
        if (scopeDone) {
          scopeDone.hidden = false;
          const dm = $('#asDoneMsg');
          if (dm) dm.textContent = `Sent ${items.length} shortlisted ${items.length === 1 ? 'workflow' : 'workflows'} (${crm}) for ${biz} to Christian. We will reply to ${email} within 1 business day.`;
        }
      } catch {
        if (asErr) asErr.textContent = 'Connection error. Please try again or email hello@pimentoworks.com.';
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    expandBtn?.addEventListener('click', () => {
      showAllAuto = !showAllAuto;
      renderAutos();
    });

    renderAutos();
  }

  /* ---------- Progressive WebMCP Tool Registration ---------- */
  const webMcpTools = [
    {
      name: 'pimento_get_offer_pricing',
      description: 'Return Pimento Works locked offer ladder, Foundation Sprint pricing, Workflow Automation Sprint add-on, retainer ranges, and zero-markup media spend policy.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => ({
        currency: 'USD',
        mediaSpendPolicy: 'Paid directly by client to Google/Meta with 0% agency markup.',
        ownershipPolicy: 'Client owns 100% of domain, website, GA4, GBP, Search Console, ad accounts, and Layer B workflow blueprints.',
        googleAiReporting: 'Included in Foundation, Growth, Expansion and Enterprise at no extra fee. Quick Fix and Growth Desk do not include managed AI reporting. Google Search Console reports Google AI clicks and impressions by page, not the exact question asked, and not bookings. Sampled answers from other AI services are labeled Observed with the question and date.',
        tiers: [
          { name: 'Free Checkup Studio', price: '$0', term: 'One-time diagnostic wedge, passive and login-free, with sampled AI answers' },
          { name: 'Pimento Quick Fix', price: '$500', term: 'One-time Google Profile Tune-Up, one verified profile, written scope before payment', url: 'https://pimentoworks.com/quick-fix/' },
          { name: 'Owner’s Growth Desk', price: '$500/mo', term: 'One location, month-to-month, owner implements', url: 'https://pimentoworks.com/owners-growth-desk/' },
          { name: 'Growth Desk Plus', price: '$1,000/mo', term: 'One location, month-to-month, more preparation and feedback; owner implements', url: 'https://pimentoworks.com/owners-growth-desk/#plus' },
          { name: 'Foundation Sprint', price: '$2,500-$4,500', term: 'One-time (30 days), includes client-owned Search Console setup and a dated AI baseline' },
          { name: 'Growth', price: '$2,500-$4,500/mo (default $3,000/mo)', term: '1 location, 90d start then month-to-month, includes a monthly AI report from the client\'s Search Console' },
          { name: 'Workflow Automation Sprint', price: '$2,500-$4,500', term: 'Optional 3-week Growth add-on for custom CRM & L2 workflows' },
          { name: 'Expansion', price: '$5,000-$8,500+/mo', term: '2-5 locations, includes the full Layer A+B automation catalog and location-page AI reporting' },
          { name: 'Enterprise', price: 'Custom', term: '6+ locations' }
        ]
      })
    },
    {
      name: 'pimento_compute_capacity_roi',
      description: 'Compute deterministic capacity-capped, contribution-margin-adjusted monthly ROI for a local business.',
      inputSchema: {
        type: 'object',
        properties: {
          avgJobValue: { type: 'number' },
          monthlyOpportunities: { type: 'number' },
          closeRatePct: { type: 'number' },
          captureRatePct: { type: 'number' },
          monthlyJobCapacity: { type: 'number' },
          contributionMarginPct: { type: 'number' },
          retainerMonthly: { type: 'number' }
        }
      },
      execute: async (args = {}) => {
        const avgJobValue = Math.max(0, Number(args.avgJobValue ?? 1100));
        const monthlyOpportunities = Math.max(0, Number(args.monthlyOpportunities ?? 48));
        const closeRatePct = Math.min(100, Math.max(0, Number(args.closeRatePct ?? 40)));
        const captureRatePct = Math.min(100, Math.max(0, Number(args.captureRatePct ?? 50)));
        const monthlyJobCapacity = Math.max(1, Number(args.monthlyJobCapacity ?? 12));
        const contributionMarginPct = Math.min(100, Math.max(5, Number(args.contributionMarginPct ?? 45)));
        const retainerMonthly = Math.max(0, Number(args.retainerMonthly ?? 3000));

        const potentialJobs = monthlyOpportunities * (closeRatePct / 100) * (captureRatePct / 100);
        const bookedJobs = Math.min(potentialJobs, monthlyJobCapacity);
        const grossRevenueMonthly = bookedJobs * avgJobValue;
        const contributionProfitMonthly = grossRevenueMonthly * (contributionMarginPct / 100);
        const netMonthlyImpact = contributionProfitMonthly - retainerMonthly;
        return {
          status: 'modeled',
          isCapacityCapped: potentialJobs > monthlyJobCapacity,
          potentialJobs: Number(potentialJobs.toFixed(2)),
          bookedJobs: Number(bookedJobs.toFixed(2)),
          grossRevenueMonthly: Math.round(grossRevenueMonthly),
          contributionProfitMonthly: Math.round(contributionProfitMonthly),
          retainerMonthly,
          netMonthlyImpact: Math.round(netMonthlyImpact)
        };
      }
    },
    {
      name: 'pimento_inspect_methodology',
      description: 'Return Pimento Works Two-Layer Truth epistemic taxonomy, passive-only audit rules, Option 2 included Layer A+B automations, and Layer C V1 exclusions.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => ({
        epistemicStatuses: ['Observed', 'Verified', 'Modeled', 'Demo Data', 'Unavailable'],
        passiveCollectionPolicy: 'Read-only public HTTP/DOM inspection only. Never submits prospect forms or bypasses logins/CAPTCHAs.',
        cohortSuppressionRule: 'k >= 10 distinct opt-in tenants required for published benchmarks.',
        includedAutomationLayers: [
          'Layer A: Managed Growth & Weekly Pulse Guardrails',
          'Layer B: CRM-Native & Human-Approved (L2) Client Operational Workflows (full catalog)'
        ],
        layerCExclusions: [
          '24/7 AI/voice call reception or overflow reception',
          'Automated missed-call SMS text-back bots',
          'Unsupervised automated outbound quote/estimate follow-up SMS bots',
          'Automated outbound past-customer reactivation or SMS promo blasts',
          'Unapproved two-way CRM dispatch write-back bots or PHI-exposing medical workflows'
        ]
      })
    },
    {
      name: 'pimento_list_client_automations',
      description: 'Return the safe Layer A + Layer B operational client workflows and 5 hard-excluded Layer C consumer bot boundaries.',
      inputSchema: {
        type: 'object',
        properties: {
          vertical: { type: 'string' },
          category: { type: 'string' }
        }
      },
      execute: async (args = {}) => {
        const vert = args.vertical ? String(args.vertical).toLowerCase() : 'all';
        const cat = args.category ? String(args.category) : 'all';
        const workflows = CLIENT_AUTOMATIONS.filter((w) =>
          (vert === 'all' || w.verticals.includes(vert)) &&
          (cat === 'all' || w.category === cat)
        );
        return {
          totalCatalog: CLIENT_AUTOMATIONS.length,
          matched: workflows.length,
          workflows,
          layerCExclusions: [
            'ai_voice_receptionist',
            'missed_call_sms_bot',
            'outbound_quote_followup_bot',
            'outbound_reactivation_blast',
            'crm_two_way_dispatch_write'
          ]
        };
      }
    }
  ];

  window.PimentoWebMCP = { schema: 'webmcp/0.1', tools: webMcpTools };
  if (typeof navigator !== 'undefined' && navigator.modelContext && typeof navigator.modelContext.registerTool === 'function') {
    webMcpTools.forEach((tool) => {
      try { navigator.modelContext.registerTool(tool); } catch {}
    });
  }

  /* ---------- Interactive 90-Day Playbook Blueprint Drawer (about/index.html) ---------- */
  const pbDrawer = $('#pbDrawer');
  const pbCards = $$('.pb-card');
  if (pbDrawer && pbCards.length) {
    const PB_DATA = [
      {
        eyebrow: 'Sample Playbook (Demo Data) · Home Services',
        title: 'HVAC & Lawn Care Group',
        href: '../studio/?preset=hvac',
        cta: 'Open live HVAC Studio demo',
        d30: 'Fix 14 directory conflicts, rebuild mobile landing page under 1.2s LCP, verify GA4 call & form attribution, and complete 14-day zero-downtime vendor switchover.',
        d60: 'Publish city & emergency service pages, add LocalBusiness JSON-LD schema for ChatGPT, Claude, Gemini, Perplexity & Google AI, and launch L2 review replies.',
        d90: 'Shift ad budget toward lowest cost-per-booked-job neighborhoods, run weekly Layer A spend guardrails, and review monthly booked-job unit economics.'
      },
      {
        eyebrow: 'Sample Playbook (Demo Data) · Dental & Medical',
        title: 'Two-Location Family Practice',
        href: '../studio/?preset=dental',
        cta: 'Open live Dental Studio demo',
        d30: 'Separate location GBP profiles, verify GA4 appointment request tracking, launch bilingual EN/ES landing pages, and enforce strict non-PHI review reply templates.',
        d60: 'Build dedicated procedure pages (implants, pediatrics, emergency) with MedicalClinic schema across all 5 AI search surfaces and clean citation mismatches.',
        d90: 'Track new-patient cost by location and language channel, cut non-converting search terms weekly, and review capacity-capped chair utilization.'
      },
      {
        eyebrow: 'Sample Playbook (Demo Data) · Bakery & Retail',
        title: 'Neighborhood Bakery',
        href: '../studio/?preset=bakery',
        cta: 'Open live Bakery Studio demo',
        d30: 'Lock canonical hours across Google, Apple Maps, and Yelp, replace slow PDF menus with fast mobile HTML, and launch a 2-tap catering inquiry page.',
        d60: 'Refresh GBP weekly with fresh pastry & seasonal catering photos, deploy local schema for AI food recommendations, and set up counter QR review routine.',
        d90: 'Measure walk-in direction requests alongside catering form conversions, expand seasonal high-margin catering pages, and track repeat local visibility.'
      },
      {
        eyebrow: 'Sample Playbook (Demo Data) · Salon & Barber',
        title: 'Multi-Chair Barbershop',
        href: '../studio/?preset=lawn',
        cta: 'Open live Sample Studio demo',
        d30: 'Deploy sub-second 2-tap mobile booking site, optimize GBP primary/secondary categories and service menu, and clean duplicate local listings.',
        d60: 'Roll out chair-side QR review routine with 100% human-approved owner replies, add neighborhood service pages, and publish weekly cut-gallery updates.',
        d90: 'Track booked appointments by neighborhood, fill mid-week chair gaps with targeted local search ads, and review cost-per-booked-chair monthly.'
      },
      {
        eyebrow: 'Sample Playbook (Demo Data) · Restaurant',
        title: 'Corner Taqueria & Catering',
        href: '../studio/?preset=bakery',
        cta: 'Open live Sample Studio demo',
        d30: 'Replace slow PDF menu with instant mobile menu, launch dedicated corporate & event catering pages with GA4 tracking, and lock Google & Apple Maps hours.',
        d60: 'Publish bilingual English/Spanish local pages across Savannah & Chatham County, add Restaurant + Menu schema for AI search, and launch weekly GBP updates.',
        d90: 'Grow high-ticket catering inquiries with verified conversion tracking, monitor review velocity weekly, and report exact cost per catering lead.'
      }
    ];

    const selectPb = (idx) => {
      const d = PB_DATA[idx];
      if (!d) return;
      pbCards.forEach((c, i) => {
        const on = i === idx;
        c.classList.toggle('is-on', on);
        c.setAttribute('aria-pressed', String(on));
      });
      if ($('#pbEyebrow')) $('#pbEyebrow').textContent = d.eyebrow;
      if ($('#pbTitle')) $('#pbTitle').textContent = d.title;
      if ($('#pbD30')) $('#pbD30').textContent = d.d30;
      if ($('#pbD60')) $('#pbD60').textContent = d.d60;
      if ($('#pbD90')) $('#pbD90').textContent = d.d90;
      const link = $('#pbStudioLink');
      if (link) {
        link.href = d.href;
        const sp = $('span', link);
        if (sp) sp.textContent = d.cta;
      }
    };

    pbCards.forEach((c, i) => {
      c.addEventListener('click', () => selectPb(i));
      if (!reduce) {
        c.addEventListener('pointermove', (e) => {
          const r = c.getBoundingClientRect();
          c.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
          c.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
        });
      }
    });
  }

  /* ---------- Floating Frosted-Glass Header Dock + Jump-to-Top Button ---------- */
  const siteHeader = $('#header');
  const bttBtn = $('#backToTop');
  const bttRingFg = $('#bttRingFg');
  const BTT_CIRC = 2 * Math.PI * 19; // ~119.38
  if (bttRingFg) {
    bttRingFg.style.strokeDasharray = `${BTT_CIRC}`;
    bttRingFg.style.strokeDashoffset = `${BTT_CIRC}`;
  }
  if (siteHeader || bttBtn) {
    let headerTick = false;
    const syncScrollChrome = () => {
      headerTick = false;
      const y = window.scrollY || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const frac = Math.min(1, Math.max(0, y / maxScroll));
      if (siteHeader) {
        siteHeader.classList.toggle('is-scrolled', y > 28);
        siteHeader.style.setProperty('--scroll-pct', `${(frac * 100).toFixed(1)}%`);
      }
      if (bttBtn) {
        const show = y > 480;
        bttBtn.hidden = !show;
        bttBtn.classList.toggle('is-vis', show);
        if (bttRingFg) {
          bttRingFg.style.strokeDashoffset = `${(BTT_CIRC * (1 - frac)).toFixed(1)}`;
        }
      }
    };
    window.addEventListener('scroll', () => {
      if (!headerTick) {
        headerTick = true;
        requestAnimationFrame(syncScrollChrome);
      }
    }, { passive: true });
    window.addEventListener('resize', syncScrollChrome, { passive: true });
    bttBtn?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
    syncScrollChrome();
  }

  /* ---------- Multi-Location Expansion Scoping Modal (#expansionDialog) ---------- */
  const expDialog = $('#expansionDialog');
  const expOpenBtn = $('#expansionOpenBtn');
  const expCloseBtn = $('#expansionCloseBtn');
  const expForm = $('#expansionForm');
  const expDone = $('#expansionDone');
  const expErr = $('#expErr');
  if (expDialog && expOpenBtn && expForm) {
    let selectedLocs = '2-3 locations';
    const locBtns = $$('[data-exp-loc]', expDialog);
    locBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedLocs = btn.dataset.expLoc;
        locBtns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', String(on));
        });
      });
    });

    expOpenBtn.addEventListener('click', () => {
      expForm.hidden = false;
      if (expDone) expDone.hidden = true;
      if (expErr) expErr.textContent = '';
      expDialog.showModal();
      mountTurnstile(expForm, 'light');
    });
    expCloseBtn?.addEventListener('click', () => expDialog.close());
    expDialog.addEventListener('click', (e) => {
      if (e.target === expDialog) expDialog.close();
    });

    expForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const site = $('#expSite')?.value.trim() || '';
      const email = $('#expEmail')?.value.trim() || '';
      const trade = $('#expTrade')?.value || '';
      const extra = $('#expNotes')?.value.trim() || '';
      if (site.length < 2) {
        if (expErr) expErr.textContent = 'Please enter your website or business name.';
        $('#expSite')?.focus();
        return;
      }
      if (!okEmail(email)) {
        if (expErr) expErr.textContent = 'Please enter a valid work email.';
        $('#expEmail')?.focus();
        return;
      }
      if (expErr) expErr.textContent = '';
      const notes = [
        `Locations: ${selectedLocs}`,
        `Trade: ${trade}`,
        extra ? `Notes: ${extra}` : ''
      ].filter(Boolean).join(' | ');

      const btn = $('#expSubmit');
      if (btn) btn.disabled = true;
      try {
        const res = await postLead({
          business: site,
          website: site.includes('.') ? site : '',
          email,
          notes,
          source: 'pricing-expansion-scope'
        }, expForm);
        if (!res.ok) {
          if (expErr) expErr.textContent = res.error || 'Complete the quick check above and try again.';
          if (btn) btn.disabled = false;
          return;
        }
        expForm.hidden = true;
        if (expDone) {
          expDone.hidden = false;
          const dm = $('#expDoneMsg');
          if (dm) dm.textContent = `Sent your ${selectedLocs} scope request (${trade}) for ${site} to Christian. We will reply to ${email} within 1 business day.`;
        }
      } catch {
        if (expErr) expErr.textContent = 'Connection error. Please try again or email hello@pimentoworks.com.';
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
/* Small-business offers: additive pricing and scope behavior (ADR-009). */
(() => {
 const $=s=>document.querySelector(s);
 const offers={
 fix:{title:'Pimento Quick Fix',kicker:'$500 one-time · One location',intro:'One Google Profile Tune-Up, completed and handed back. We confirm eligibility and access before accepting payment.',bullets:['Review categories, services, description, hours, and contact details.','Make approved corrections and check website and contact links.','Provide before-and-after evidence, pending-platform notes, and a handoff video.','Seven days to flag corrections to the agreed work.'],responsibility:'Pimento completes one agreed repair. You maintain the profile after handoff.',questions:[['What is eligible?','One existing, verified Google Business Profile with working owner access. Suspensions, verification, duplicates, ownership disputes, and review removal are outside the scope.'],['When is it finished?','Target: five business days after access and approvals. Google review times are outside our control; pending changes remain labeled pending. No ranking or lead-volume guarantee.'],['What if the issue is bigger?','Connected website, listing, tracking, and intake problems belong in Foundation. We explain the scope before you buy. Completed work is accounted for when scoping an upgrade; there is no blanket automatic credit.']],next:'Pimento would check your verified profile and access, then confirm the exact $500 scope before payment.'},
 desk:{title:'Owner’s Growth Desk',kicker:'$500/month · You implement',intro:'A practical plan and a person to work through it with. Built for an owner who can set aside time to implement each week.',bullets:['Three specific monthly priorities with instructions and matched templates.','One 30-minute working session per month.','One bounded review submission with one consolidated feedback pass.','One consolidated question thread each week, answered within two business days.'],responsibility:'Pimento plans, prepares, coaches, and reviews. You publish, make account changes, and manage daily follow-through.',questions:[['What counts as one review?','One post, one review-request message, or up to 600 words for one existing webpage. One feedback pass is included. Full websites, account audits, and multi-page campaigns require a separate scope.'],['What might a month look like?','Illustrative plan: adapt a review-request template, publish a recent-job post using the supplied framework, and improve one homepage call to action with our feedback. You send, publish, and update each item.'],['What are the boundaries?','No publishing, account implementation, website edits, paid-ad operations, custom integrations, ongoing monitoring, or managed Growth Room. Questions cover the monthly plan rather than emergency or live support.'],['How does the subscription work?','Terms: one location, month-to-month, cancel before the next billing cycle. Unused sessions, reviews, and question threads do not roll over. Exact terms are confirmed in writing before you start.']],next:'Pimento would confirm your implementation capacity, agree on your first priorities, and provide the $500 monthly scope and terms.'},
 plus:{title:'Growth Desk Plus',kicker:'$1,000/month · You implement',intro:'More working time and tailored drafts for an owner who wants deeper support while keeping responsibility for execution.',bullets:['Three monthly priorities with instructions and matched templates.','Two 30-minute working sessions per month, total.','Two bounded review submissions per month, total.','One tailored draft package for one agreed initiative.','One consolidated question thread per week, answered within two business days.'],responsibility:'Plus adds preparation and feedback. You still publish, implement, send, and manage the work.',questions:[['What is the tailored draft package?','Up to three short assets totaling 900 words for one agreed initiative, with one consolidated revision. For example: a review-request email, a reminder draft, and a staff script. You approve and send. Design production, code, and integrations are excluded.'],['What counts as a review?','Each submission is one post, one review-request message, or up to 600 words for one existing webpage, with one feedback pass. Two reviews are included in total.'],['Does Plus include implementation?','Both Desk levels provide guidance. Publishing, account management, website edits, paid-ad operations, integrations, monitoring, and the managed Growth Room stay with Foundation or Managed Growth.'],['How does the subscription work?','Terms: one location, month-to-month, cancel before the next billing cycle. Unused work does not roll over. Exact terms are confirmed in the agreement.']],next:'Pimento would confirm your implementation capacity and agree on the $1,000 monthly scope, including the draft package and working sessions.'}
 };
 const dialog=$('#ownerOfferDialog'),form=$('#ownerOfferForm');let selected='fix',opener,requestVersion=0;
 if(!dialog||!form)return;
 const pricingTitle=$('#pricingTitle'),managedTitle=pricingTitle.innerHTML;
 new MutationObserver(()=>{pricingTitle.innerHTML=$('#pt-owner').getAttribute('aria-selected')==='true'?'One practical fix. Or <em>a little direction.</em>':managedTitle;}).observe($('#pt-owner'),{attributes:true,attributeFilter:['aria-selected']});
 const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 const resetOfferVerification=()=>{const id=tsWidgets.get(form.querySelector('[data-turnstile-slot]'));try{if(id!==undefined&&self.turnstile)self.turnstile.reset(id);}catch{ /* server-side verification remains required */ }};
 function showOwnerPanel(scroll=true){$('#pt-owner').click();if(scroll)$('#pricing').scrollIntoView({behavior:motion()});}
 function openOffer(key,trigger){selected=key;opener=trigger;requestVersion++;const o=offers[key];$('#ownerOfferTitle').textContent=o.title;$('#ownerOfferKicker').textContent=o.kicker;$('#ownerOfferDetails').innerHTML=`<p>${o.intro}</p><ul class="pr-list">${o.bullets.map(t=>`<li>${t}</li>`).join('')}</ul><div class="scope-picked"><div class="scope-picked__top"><strong>Who does the work?</strong></div><p>${o.responsibility}</p></div><div class="acc">${o.questions.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`;form.reset();form.hidden=false;form.querySelector('button[type=submit]').disabled=false;$('#ownerOfferError').textContent='';$('#ownerOfferDone').hidden=true;dialog.showModal();resetOfferVerification();mountTurnstile(form,'light');}
 document.addEventListener('click',e=>{const offer=e.target.closest('[data-offer]');if(offer){e.preventDefault();showOwnerPanel(false);openOffer(offer.dataset.offer,offer);return;}if(e.target.closest('[data-owner-options]')){e.preventDefault();showOwnerPanel();history.replaceState(null,'','#small-business');}if(e.target.closest('[data-managed-options]')){e.preventDefault();$('#pt-plans').click();$('#pricing').scrollIntoView({behavior:motion()});}if(e.target.closest('[data-owner-close]'))dialog.close();});
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.addEventListener('close',()=>{requestVersion++;opener?.focus();});
 form.addEventListener('submit',async e=>{
  e.preventDefault();const error=$('#ownerOfferError'),button=form.querySelector('button[type=submit]');
  if(button.disabled||form.elements.company_fax.value)return;
  const business=form.elements.business.value.trim(),email=form.elements.email.value.trim();
  if(business.length<2||!okEmail(email)){error.textContent='Enter your business or website and a valid email.';return;}
  if(!EDGE_API){error.textContent='The inquiry service is unavailable. Please email hello@pimentoworks.com.';return;}
  const version=requestVersion,key=selected,offer=offers[key];button.disabled=true;error.textContent='';
  try{
   const result=await postLead({business,website:business.includes('.')?business:'',email,source:`homepage-offer-${key}`,notes:`Interested in ${offer.title}: ${offer.kicker}`,planText:[`Offer: ${offer.title}. ${offer.kicker}.`,offer.responsibility,`Entry page: ${window.pimentoLandingPage||'/'}`,attributionText()].filter(Boolean).join('\n')},form);
   if(version!==requestVersion)return;
   if(!result.ok||result.offline){resetOfferVerification();error.textContent=result.error||'Complete the verification and try again, or email hello@pimentoworks.com.';return;}
   form.hidden=true;$('#ownerOfferDone').hidden=false;$('#ownerOfferNext').textContent=`We received your interest in ${offer.title}. We will review fit and confirm the scope with you by email before any payment.`;$('#ownerOfferDone').focus();trackLeadEvent('offer-inquiry');
  }catch{if(version===requestVersion)error.textContent='Connection error. Please try again or email hello@pimentoworks.com.';}
  finally{if(version===requestVersion)button.disabled=false;}
 });
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.querySelectorAll('#ownerPlansGrid .pr-card').forEach(card=>card.addEventListener('pointermove',e=>{const r=card.getBoundingClientRect();card.style.setProperty('--mx',`${(e.clientX-r.left).toFixed(1)}px`);card.style.setProperty('--my',`${(e.clientY-r.top).toFixed(1)}px`);}));
 const offerParam=new URLSearchParams(location.search).get('offer');const offerKeys={'quick-fix':'fix','owners-growth-desk':'desk','growth-desk-plus':'plus'};if(offerKeys[offerParam]&&$('#fSupport'))$('#fSupport').value=offerKeys[offerParam];
 const route=()=>{if(location.hash==='#small-business')showOwnerPanel();const key=location.hash.replace('#offer-','');if(location.hash.startsWith('#offer-')&&offers[key]){showOwnerPanel(false);openOffer(key,document.querySelector(`[data-offer="${key}"]`));}};
 window.addEventListener('DOMContentLoaded',route);window.addEventListener('hashchange',route);
})();

})();



