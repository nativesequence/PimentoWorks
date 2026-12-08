/* Pimento Works - Unified Interactive Application (Dependency-Free) */
(() => {
  const doc = document.documentElement;
  doc.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

  /* ---------- Fullscreen Menu ---------- */
  const menuBtn = $('#menuBtn');
  const menu = $('#menu');
  const isMenuOpen = () => doc.classList.contains('menu-open');
  const setMenu = (open) => {
    doc.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.setAttribute('aria-hidden', !open);
    if ('inert' in menu) menu.inert = !open;
    if (open) setTimeout(() => $('a', menu)?.focus(), 260);
  };
  if ('inert' in menu) menu.inert = true;
  menuBtn.addEventListener('click', () => setMenu(!isMenuOpen()));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isMenuOpen()) { setMenu(false); menuBtn.focus(); }
  });
  $$('a[href^="#"]', menu).forEach((a) => a.addEventListener('click', () => setMenu(false)));

  /* ---------- Scroll Reveals ---------- */
  const rev = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-in');
    rev.unobserve(e.target);
  }), { threshold: 0.14 });
  $$('.rise').forEach((el) => rev.observe(el));

  /* ---------- Hero Orb Pointer Follow ---------- */
  const orb = $('#orb');
  if (orb && !reduce && finePointer) {
    addEventListener('pointermove', (e) => {
      const r = orb.getBoundingClientRect();
      orb.style.setProperty('--ox', clamp((e.clientX - (r.left + r.width / 2)) / 380, -1, 1) * 18 + '%');
      orb.style.setProperty('--oy', clamp((e.clientY - (r.top + r.height / 2)) / 380, -1, 1) * 18 + '%');
    }, { passive: true });
  }

  /* ---------- Hero Status Card Cycle ---------- */
  const statusItems = $$('.status-card li');
  let statusIdx = 0;
  if (statusItems.length && !reduce) {
    setInterval(() => {
      statusIdx = (statusIdx + 1) % statusItems.length;
      statusItems.forEach((li, i) => li.classList.toggle('is-on', i === statusIdx));
    }, 2400);
  }

  /* ---------- Magnetic Buttons ---------- */
  if (!reduce && finePointer) {
    $$('.magnetic').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.14}px, ${(e.clientY - r.top - r.height / 2) * 0.24}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  /* ---------- Header, Services Dropdown, Scrollspy, Panels, Bleed, Georgia Map ---------- */
  const header = $('#header');
  const darkSections = $$('.calc-sec, .bleed, .reach, .plan, .footer');
  const navLinks = $$('.capsule > a, .capsule > .nav-dd > a');
  const navTargets = navLinks.map((a) => {
    const href = a.getAttribute('href');
    return href?.startsWith('#') ? $(href) : null;
  });
  const servicesDd = $('#servicesDropdown');
  const servicesTrigger = $('#servicesTrigger');
  const isServicesOpen = () => Boolean(servicesDd?.classList.contains('is-open'));
  let suppressFocusOpen = false;
  const setServicesOpen = (open, dismissed = false) => {
    if (!servicesDd || !servicesTrigger) return;
    servicesDd.classList.toggle('is-open', open);
    servicesDd.classList.toggle('is-dismissed', !open && dismissed);
    servicesTrigger.setAttribute('aria-expanded', String(open));
  };
  if (servicesDd && servicesTrigger) {
    servicesDd.addEventListener('pointerenter', () => setServicesOpen(true));
    servicesDd.addEventListener('pointerleave', () => {
      if (!servicesDd.matches(':focus-within')) setServicesOpen(false, false);
      else servicesDd.classList.remove('is-open');
    });
    servicesDd.addEventListener('focusin', () => {
      if (!suppressFocusOpen && !servicesDd.classList.contains('is-dismissed')) setServicesOpen(true);
    });
    servicesDd.addEventListener('focusout', (e) => {
      if (!servicesDd.contains(e.relatedTarget)) {
        if (!servicesDd.matches(':hover')) setServicesOpen(false, false);
        else servicesDd.classList.remove('is-open');
      }
    });
    $$('#servicesMenu a').forEach((link) => {
      link.addEventListener('click', () => {
        setServicesOpen(false, true);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && (isServicesOpen() || servicesDd.matches(':hover, :focus-within'))) {
        suppressFocusOpen = true;
        setServicesOpen(false, true);
        if (servicesDd.contains(document.activeElement)) servicesTrigger.focus();
        suppressFocusOpen = false;
      }
    });
    document.addEventListener('click', (e) => {
      if (isServicesOpen() && !servicesDd.contains(e.target)) {
        setServicesOpen(false, true);
        if (document.activeElement instanceof HTMLElement && servicesDd.contains(document.activeElement)) {
          document.activeElement.blur();
        }
      }
    });
  }

  const hero = $('.hero');
  const panels = $$('.panel');
  const bleed = $('.bleed');
  const fab = $('[data-fab]');
  const planEl = $('#plan');
  let lastY = scrollY;

  const reach = $('#reach');
  const reachPath = $('#reachPath');
  let onReach = () => {};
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
      const pt = reachPath.getPointAtLength(len * p);
      const ctm = svg.getScreenCTM();
      const box = walker.parentElement.getBoundingClientRect();
      if (ctm) {
        walker.style.transform = `translate(${pt.x * ctm.a + ctm.e - box.left}px, ${pt.y * ctm.d + ctm.f - box.top}px)`;
      }
      walker.style.opacity = p > 0.01 && p < 0.99 ? 1 : 0;
    };
    onReach = () => {
      if (reduce) return setReach(1);
      const r = reach.getBoundingClientRect();
      setReach(clamp((innerHeight * 0.85 - r.top) / (r.height * 0.72)));
    };
  }

  let ticking = false;
  const onFrame = () => {
    const y = scrollY;
    header.classList.toggle('is-scrolled', y > 36);
    header.classList.toggle('is-hidden', y > 320 && y > lastY + 3 && !isMenuOpen() && !isServicesOpen());
    if (y < lastY - 3) header.classList.remove('is-hidden');
    lastY = y;

    const overDark = darkSections.some((s) => {
      const r = s.getBoundingClientRect();
      return r.top <= 42 && r.bottom >= 42;
    });
    header.classList.toggle('is-dark', overDark);

    const maxScroll = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty('--p', maxScroll > 0 ? (y / maxScroll).toFixed(4) : 0);

    const mid = innerHeight * 0.38;
    let active = -1;
    navTargets.forEach((t, i) => {
      if (!t) return;
      const r = t.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) active = i;
    });
    navLinks.forEach((a, i) => a.classList.toggle('is-active', i === active));

    if (fab && hero && planEl) {
      const pr = planEl.getBoundingClientRect();
      fab.classList.toggle('is-on', hero.getBoundingClientRect().bottom < innerHeight * 0.35 && !(pr.top < innerHeight && pr.bottom > 0));
    }

    if (!reduce) {
      panels.forEach((p, i) => {
        const next = panels[i + 1];
        if (!next) return;
        const r = p.getBoundingClientRect();
        const n = next.getBoundingClientRect();
        const k = clamp((r.bottom - n.top) / r.height);
        p.style.setProperty('--s', (1 - k * 0.05).toFixed(4));
        p.style.setProperty('--b', (1 - k * 0.1).toFixed(3));
      });
      if (bleed) {
        const r = bleed.getBoundingClientRect();
        const k = clamp((innerHeight - r.top) / (innerHeight + r.height));
        bleed.style.setProperty('--by', (-10 + k * 10).toFixed(2) + '%');
      }
      const jarWrap = $('.about__media--jar');
      if (jarWrap) {
        const r = jarWrap.getBoundingClientRect();
        const k = clamp((innerHeight - r.top) / (innerHeight + r.height));
        jarWrap.style.setProperty('--as', (1.06 - k * 0.06).toFixed(4));
      }
    }

    onReach();
    onStoryScrub();
    onFillSync();
    ticking = false;
  };

  /* ---------- Brand Intro Scribble Reveal ---------- */
  const introSec = $('#intro');
  if (introSec) rev.observe(introSec);

  /* ---------- Sticky Phone Mockups (.fill) ---------- */
  const fillSec = $('#fill');
  const fillSteps = $$('.fill__step');
  const fillMocks = $$('.mock');
  const fillPills = $$('[data-m-btn]');
  const fillCapNum = $('#fillCapNum');
  const fillCapTitle = $('#fillCapTitle');
  const fillCapBody = $('#fillCapBody');
  const fillGrid = $('.fill__grid');
  const routeTimer = $('.route__t');
  let activeFillIdx = -1;
  let manualHoldUntil = 0;
  let fillEnteredOnce = false;
  let mockAnimToken = 0;
  let mockTimers = [];
  let callSec = 0;
  let callInterval = 0;

  const clearMockTimers = () => {
    mockTimers.forEach((id) => clearTimeout(id));
    mockTimers = [];
    if (callInterval) {
      clearInterval(callInterval);
      callInterval = 0;
    }
    $$('.is-typing', fillSec || document).forEach((el) => el.classList.remove('is-typing'));
  };

  const restoreAllMockText = (mock) => {
    $$('[data-type]', mock).forEach((el) => { el.textContent = el.dataset.type || ''; });
  };

  const typeInto = (container, el, text, charMs, token, onDone) => {
    container.classList.add('is-typing');
    el.textContent = '';
    let idx = 0;
    const step = () => {
      if (token !== mockAnimToken) return;
      idx += 1;
      el.textContent = text.slice(0, idx);
      if (idx < text.length) {
        mockTimers.push(setTimeout(step, charMs));
      } else {
        container.classList.remove('is-typing');
        onDone();
      }
    };
    mockTimers.push(setTimeout(step, 120));
  };

  const playMockAnimation = (i) => {
    const mock = fillMocks.find((m) => +m.dataset.m === i);
    if (!mock) return;
    clearMockTimers();
    const token = ++mockAnimToken;

    if (reduce) {
      fillMocks.forEach((m) => {
        restoreAllMockText(m);
        m.classList.add('is-results');
      });
      if (routeTimer) routeTimer.textContent = '0:08';
      return;
    }

    mock.classList.remove('is-results');
    const typedEl = $('[data-type]', mock);

    if (typedEl) {
      const targetText = typedEl.dataset.type || '';
      const hostBox = typedEl.closest('.mock__search, .bubble--q, .browser') || typedEl.parentElement;
      const charMs = i === 0 ? 36 : i === 1 ? 24 : 22;
      typeInto(hostBox, typedEl, targetText, charMs, token, () => {
        if (token !== mockAnimToken) return;
        mockTimers.push(setTimeout(() => {
          if (token === mockAnimToken) mock.classList.add('is-results');
        }, 180));
      });
      return;
    }

    if (i === 3 && routeTimer) {
      callSec = 0;
      routeTimer.textContent = '0:00';
      callInterval = setInterval(() => {
        if (token !== mockAnimToken) return;
        callSec = callSec >= 8 ? 8 : callSec + 1;
        routeTimer.textContent = '0:0' + callSec;
        if (callSec >= 8) {
          clearInterval(callInterval);
          callInterval = 0;
        }
      }, 280);
    }

    mockTimers.push(setTimeout(() => {
      if (token === mockAnimToken) mock.classList.add('is-results');
    }, 90));
  };

  const setMock = (i, forceReplay = false) => {
    if (i === activeFillIdx && !forceReplay) return;
    activeFillIdx = i;
    fillSteps.forEach((s) => s.classList.toggle('is-on', +s.dataset.m === i));
    fillMocks.forEach((m) => {
      const on = +m.dataset.m === i;
      m.classList.toggle('is-on', on);
      if (!on && !reduce) m.classList.remove('is-results');
    });
    fillPills.forEach((p) => {
      const on = +p.dataset.mBtn === i;
      p.classList.toggle('is-on', on);
      p.setAttribute('aria-selected', on);
    });
    const activeStep = fillSteps[i];
    if (activeStep && fillCapNum && fillCapTitle && fillCapBody) {
      fillCapNum.textContent = $('span', activeStep)?.textContent || '';
      fillCapTitle.textContent = $('h3', activeStep)?.textContent || '';
      fillCapBody.textContent = $('p', activeStep)?.textContent || '';
    }
    if (fillEnteredOnce || forceReplay || reduce) {
      playMockAnimation(i);
    }
  };

  if (fillSteps.length && fillMocks.length) {
    setMock(0);
    fillSteps.forEach((s) => {
      s.addEventListener('click', () => {
        manualHoldUntil = performance.now() + 1200;
        setMock(+s.dataset.m, true);
      });
    });
    fillPills.forEach((p) => {
      p.addEventListener('click', () => {
        manualHoldUntil = performance.now() + 1500;
        setMock(+p.dataset.mBtn, true);
      });
    });

    const fillDevice = $('.device', fillSec);
    if ((fillDevice || fillSec) && !reduce && 'IntersectionObserver' in window) {
      const fillObs = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting) && !fillEnteredOnce) {
          fillEnteredOnce = true;
          playMockAnimation(Math.max(0, activeFillIdx));
          fillObs.disconnect();
        }
      }, { threshold: 0.15 });
      fillObs.observe(fillDevice || fillSec);
    } else {
      fillEnteredOnce = true;
      playMockAnimation(0);
    }
  }

  const onFillSync = () => {
    if (!fillSteps.length || performance.now() < manualHoldUntil) return;
    if (innerWidth <= 639 && fillGrid) {
      const gr = fillGrid.getBoundingClientRect();
      const scrollSpan = Math.max(1, gr.height - innerHeight);
      const prog = clamp(-gr.top / scrollSpan);
      const idx = Math.min(fillSteps.length - 1, Math.floor(prog * fillSteps.length));
      setMock(idx);
      return;
    }
    const focalY = innerHeight * 0.48;
    let bestIdx = 0;
    let bestDist = Infinity;
    fillSteps.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const dist = Math.abs((r.top + r.height * 0.45) - focalY);
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    });
    setMock(bestIdx);
  };

  /* ---------- Scroll-Revealed Story Sentence (.story) ---------- */
  const storySec = $('#story');
  const storyText = $('#storyText');
  let storyWords = [];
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
    storyWords = $$('.w', storyText);
  }
  const onStoryScrub = () => {
    if (!storySec || !storyWords.length) return;
    if (reduce) { storySec.classList.add('is-done'); return; }
    const r = storySec.getBoundingClientRect();
    const p = clamp((innerHeight * 0.78 - r.top) / (r.height * 0.72));
    const litCount = Math.round(p * storyWords.length);
    storyWords.forEach((w, i) => w.classList.toggle('is-lit', i < litCount));
    storySec.classList.toggle('is-done', p > 0.58);
  };

  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(onFrame); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onFrame();

  /* ---------- Dark Browser Demo (.see [data-demo]) ---------- */
  const demo = $('[data-demo]');
  if (demo) {
    const dTabs = $$('[data-tab]', demo);
    const dSlides = $$('[data-slide]', demo);
    const dScreens = $$('.scr', demo);
    const pauseBtn = $('[data-pause]', demo);
    const typeEl = $('[data-type]', demo);
    const DUR = 5200;
    let dIdx = 0, dTimer = 0, dPaused = reduce, dVis = false, typeTimer = 0;
    demo.style.setProperty('--dur', DUR + 'ms');

    const runType = () => {
      if (!typeEl) return;
      clearInterval(typeTimer);
      const full = typeEl.dataset.type;
      if (reduce) { typeEl.textContent = full; return; }
      let i = 0;
      typeEl.textContent = '';
      typeTimer = setInterval(() => {
        typeEl.textContent = full.slice(0, ++i);
        if (i >= full.length) clearInterval(typeTimer);
      }, 52);
    };
    const scheduleDemo = () => {
      clearTimeout(dTimer);
      if (!dPaused && dVis) dTimer = setTimeout(() => showDemo(dIdx + 1), DUR);
    };
    const showDemo = (n) => {
      dIdx = (n + dTabs.length) % dTabs.length;
      dTabs.forEach((t, i) => {
        const on = i === dIdx;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', on);
      });
      dSlides.forEach((s, i) => s.classList.toggle('is-on', i === dIdx));
      dScreens.forEach((s, i) => s.classList.toggle('is-on', i === dIdx));
      const bar = $('i', dTabs[dIdx]);
      if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
      if (dIdx === 0) runType();
      scheduleDemo();
    };
    dTabs.forEach((t, i) => t.addEventListener('click', () => showDemo(i)));
    const setDemoPaused = (v) => {
      dPaused = v;
      demo.classList.toggle('is-paused', v);
      pauseBtn.setAttribute('aria-pressed', v);
      pauseBtn.setAttribute('aria-label', v ? 'Play demo' : 'Pause demo');
    };
    pauseBtn.addEventListener('click', () => {
      setDemoPaused(!dPaused);
      if (!dPaused) showDemo(dIdx + 1);
      else clearTimeout(dTimer);
    });
    if (reduce) setDemoPaused(true);
    new IntersectionObserver(([e]) => {
      dVis = e.isIntersecting;
      if (dVis) showDemo(dIdx);
      else clearTimeout(dTimer);
    }, { threshold: 0.25 }).observe(demo);
  }

  /* =========================================================================
     SECTION 1: INTERACTIVE LOCAL BUSINESS CHECKUP STUDIO
     ========================================================================= */
  const STUDIO_DATA = {
    hvac: {
      name: 'Peachtree Comfort HVAC',
      city: 'Decatur, GA',
      category: 'Home Services',
      wizardType: 'Home services',
      baseLeak: 7800,
      query: 'ac repair near me decatur ga',
      aiPrompt: 'Who is the most reliable HVAC company in Decatur, GA?',
      pillars: [
        {
          id: 'maps', name: 'Google Maps', score: 62, note: '#6 in 3-pack',
          title: 'Google Maps & Business Profile',
          desc: 'Ranking #6 for emergency AC repair in Decatur puts you below the fold on mobile, where 74% of local clicks go to the top three listings.',
          checks: [
            { ok: true, text: 'Verified GBP with accurate Decatur service radius' },
            { ok: false, text: 'Missing 8 secondary service categories (Heat Pump, Ductless)' },
            { ok: false, text: 'No GBP updates or job photos posted in 7 months' }
          ],
          mockType: 'maps',
          mockRows: [
            { rank: 1, name: 'DeKalb Air Pros', meta: '4.8★ (312 reviews) · Open 24 hrs', badge: 'Top 3', good: true },
            { rank: 2, name: 'Southside Heating & Cool', meta: '4.9★ (204 reviews) · Same-day', badge: 'Top 3', good: true },
            { rank: 6, name: '{{BIZ}}', meta: '4.7★ (64 reviews) · Below fold', badge: 'Needs lift', good: false, isYou: true }
          ]
        },
        {
          id: 'web', name: 'Website & GA4', score: 54, note: '4.8s mobile load',
          title: 'Website Speed, Conversion & GA4',
          desc: 'Mobile visitors wait nearly five seconds for hero assets and have to hunt for a booking form. GA4 is installed but does not track phone clicks or quote submissions.',
          checks: [
            { ok: true, text: 'SSL active and clear service phone number in header' },
            { ok: false, text: 'No dedicated city pages for Avondale, Tucker, or Kirkwood' },
            { ok: false, text: 'GA4 missing conversion events for calls and form submits' }
          ],
          mockType: 'web',
          speed: '4.8s load (Target < 2.0s)',
          ctaNote: 'Booking form buried below 4 scrolls on mobile',
          ga4Note: 'GA4 tracking pageviews only, zero call/form attribution'
        },
        {
          id: 'reviews', name: 'Reviews', score: 71, note: '4.7★ · 64 total',
          title: 'Reviews & Reputation Velocity',
          desc: 'Your rating is strong, but competitors average 14 new reviews a month while you had 2 in the last 90 days. Eleven recent reviews have no owner reply.',
          checks: [
            { ok: true, text: 'Strong 4.7-star average across Google and Yelp' },
            { ok: false, text: 'Slow review velocity (2 new reviews in 90 days)' },
            { ok: false, text: '11 recent customer reviews left unanswered' }
          ],
          mockType: 'reviews',
          rating: '4.7 ★',
          velocity: '0.7 reviews / mo (Top-3 avg: 12 / mo)',
          unanswered: '11 unanswered Google reviews'
        },
        {
          id: 'listings', name: 'Web Listings', score: 46, note: '14 mismatches',
          title: 'Web-Wide Directory & Citation Accuracy',
          desc: 'Fourteen major directories still display an old Suite number or tracking phone number, weakening local trust signals for Google and Apple Maps.',
          checks: [
            { ok: true, text: 'Google Business Profile NAP matches website footer' },
            { ok: false, text: 'Apple Maps and Bing list an outdated street suite' },
            { ok: false, text: 'Old call-tracking number stuck on Yelp and Nextdoor' }
          ],
          mockType: 'nap',
          napRows: [
            { dir: 'Google Business', status: 'Matched', ok: true },
            { dir: 'Apple Maps', status: 'Wrong suite #', ok: false },
            { dir: 'Yelp', status: 'Old phone #', ok: false },
            { dir: 'Bing Places', status: 'Unclaimed', ok: false },
            { dir: 'Nextdoor', status: 'Old phone #', ok: false }
          ]
        },
        {
          id: 'ai', name: 'AI Search (GEO)', score: 34, note: 'Not cited yet',
          title: 'AI Search & Generative Visibility (GEO)',
          desc: 'When homeowners ask ChatGPT, Gemini, or Google AI Overviews who to hire in Decatur, your business is omitted because structured service, pricing, and FAQ schema are missing.',
          checks: [
            { ok: false, text: 'Not mentioned in ChatGPT or Perplexity Decatur HVAC prompts' },
            { ok: false, text: 'Missing LocalBusiness, Service, and FAQPage JSON-LD schema' },
            { ok: false, text: 'No third-party neighborhood press or local authority citations' }
          ],
          mockType: 'ai',
          aiReply: 'For same-day AC repair in Decatur, homeowners frequently recommend <mark>DeKalb Air Pros</mark> and <mark>Southside Heating & Cool</mark>. Both have 200+ recent reviews and transparent dispatch windows.',
          aiNote: '{{BIZ}} was not cited in 4 of 4 tested AI engines.'
        },
        {
          id: 'social', name: 'Social Pages', score: 66, note: 'Last post 6w ago',
          title: 'Local Social Pages & Proof',
          desc: 'Great real crew photos when posted, but a 6-week gap makes active local homeowners wonder if the shop is still taking new customers.',
          checks: [
            { ok: true, text: 'Authentic team and truck photos outperform stock graphics' },
            { ok: false, text: 'No Instagram or Facebook posts in 44 days' },
            { ok: false, text: 'Bio link points to homepage instead of fast booking page' }
          ],
          mockType: 'social',
          socialStats: [
            { label: 'Instagram', val: 'Last post 44 days ago · No booking CTA' },
            { label: 'Facebook', val: '3 unanswered Messenger quote inquiries' },
            { label: 'Nextdoor', val: 'Unclaimed neighborhood business page' }
          ]
        }
      ],
      working: [
        { title: '4.7-Star Customer Satisfaction', text: 'Customers praise punctuality and clean installs whenever reviews come in.' },
        { title: 'Strong Decatur Service Demand', text: 'High-intent emergency searches are growing 18% year-over-year in your zip codes.' },
        { title: 'Real Crew Credibility', text: 'Local truck branding and team photos build instant trust once visitors see them.' }
      ],
      broken: [
        { title: 'Invisible Below Maps Top 3 & AI Search', text: 'Sitting at #6 on Maps and absent from ChatGPT/Gemini hands high-ticket installs to rivals.' },
        { title: '14 Mismatched Web Listings', text: 'Wrong suite and old phone numbers on Apple Maps, Yelp, and Bing suppress map authority.' },
        { title: 'Slow Mobile UX & Missing GA4 Tracking', text: '4.8s mobile load and zero call/form conversion tracking mean paid clicks cannot be tied to booked jobs.' }
      ],
      wins: [
        { title: 'Sync 14 Directories & GBP Categories', text: 'Add missing HVAC categories, weekly photo posts, and lock NAP across Apple, Yelp & Bing.' },
        { title: 'Fix Mobile Conversion UX & GA4 Tracking', text: 'Cut mobile LCP under 2s, put tap-to-call above the fold, and verify call/form attribution.' },
        { title: 'Deploy Local Service Pages + GEO Schema', text: 'Publish Decatur, Tucker & Kirkwood pages structured so Google and AI engines cite you.' }
      ],
      fixes: [
        { id: 'f1', title: 'Fix 14 mismatched web listings & optimize GBP categories', sub: 'Foundation Sprint (Days 1-30): Aligns Google, Apple Maps, Yelp & Bing', scoreBoost: 11, revGain: 1650 },
        { id: 'f2', title: 'Rebuild mobile conversion UX, tap-to-call & GA4 call tracking', sub: 'Foundation Sprint (Days 1-30): Fixes 4.8s load & ties ad spend to real jobs', scoreBoost: 10, revGain: 2450 },
        { id: 'f3', title: 'Launch AI Search (GEO) schema & neighborhood service pages', sub: 'Growth (Days 31-60): Targets citations across ChatGPT, Gemini & Google AI', scoreBoost: 12, revGain: 1500 },
        { id: 'f4', title: 'Launch guided review velocity playbook & 100% owner replies', sub: 'Growth (Days 31-60): Closes the 90-day review gap against top-3 rivals', scoreBoost: 8, revGain: 1200 }
      ]
    },
    dental: {
      name: 'Magnolia Family Dental',
      city: 'Alpharetta, GA',
      category: 'Dental & Medical',
      wizardType: 'Dental, medical & wellness',
      baseLeak: 9400,
      query: 'family dentist alpharetta ga',
      aiPrompt: 'Best family dentist in Alpharetta accepting new patients?',
      pillars: [
        {
          id: 'maps', name: 'Google Maps', score: 68, note: '#4 on Maps',
          title: 'Google Maps & Business Profile',
          desc: 'One spot outside the coveted 3-pack for Alpharetta family and cosmetic dentistry. Adding treatment services and Q&A closes the gap fast.',
          checks: [
            { ok: true, text: '4.9-star average with warm patient photography' },
            { ok: false, text: 'Missing individual service entries (Invisalign, Implants, Emergency)' },
            { ok: false, text: 'Appointment booking link not wired directly on GBP' }
          ],
          mockType: 'maps',
          mockRows: [
            { rank: 1, name: 'North Point Smile Studio', meta: '4.9★ (418 reviews) · Book online', badge: 'Top 3', good: true },
            { rank: 2, name: 'Windward Dental Care', meta: '4.8★ (289 reviews) · Open Sat', badge: 'Top 3', good: true },
            { rank: 4, name: '{{BIZ}}', meta: '4.9★ (112 reviews) · Just outside', badge: '1 spot away', good: false, isYou: true }
          ]
        },
        {
          id: 'web', name: 'Website & GA4', score: 52, note: 'No online book',
          title: 'Website Speed, Booking & GA4',
          desc: 'Parents researching at 9 p.m. have to fill out a 9-field contact form and wait for a callback. Insurance details are buried in a PDF.',
          checks: [
            { ok: true, text: 'Clean brand design and friendly doctor bios' },
            { ok: false, text: 'No real-time online scheduling or two-tap request flow' },
            { ok: false, text: 'No GA4 tracking on new-patient phone calls or form starts' }
          ],
          mockType: 'web',
          speed: '3.9s load · PDF insurance list hurts mobile UX',
          ctaNote: '9-field contact form causes 68% mobile abandonment',
          ga4Note: 'Paid Google Ads clicks not connected to booked new patients'
        },
        {
          id: 'reviews', name: 'Reviews', score: 82, note: '4.9★ · 112 total',
          title: 'Reviews & Patient Proof',
          desc: 'Patients love the practice, but there is no consistent front-desk QR review playbook or regular owner reply cadence.',
          checks: [
            { ok: true, text: '4.9-star Google rating with heartfelt parent reviews' },
            { ok: true, text: 'Zero negative reviews in the past 12 months' },
            { ok: false, text: 'No structured front-desk review playbook or reply workflow' }
          ],
          mockType: 'reviews',
          rating: '4.9 ★',
          velocity: '3 reviews / mo (Top-3 avg: 14 / mo)',
          unanswered: '6 patient reviews awaiting a warm reply'
        },
        {
          id: 'listings', name: 'Web Listings', score: 61, note: '9 mismatches',
          title: 'Healthcare & Local Directory Accuracy',
          desc: 'Healthgrades, Zocdoc, and Apple Maps show conflicting Friday office hours, confusing prospective patients.',
          checks: [
            { ok: true, text: 'Google and Facebook office hours are up to date' },
            { ok: false, text: 'Apple Maps lists Friday as closed despite morning hours' },
            { ok: false, text: 'Healthgrades & WebMD still list a former associate' }
          ],
          mockType: 'nap',
          napRows: [
            { dir: 'Google Business', status: 'Matched', ok: true },
            { dir: 'Apple Maps', status: 'Wrong Fri hours', ok: false },
            { dir: 'Healthgrades', status: 'Outdated doctor', ok: false },
            { dir: 'Yelp', status: 'No booking URL', ok: false },
            { dir: 'Bing Places', status: 'Matched', ok: true }
          ]
        },
        {
          id: 'ai', name: 'AI Search (GEO)', score: 41, note: 'Rarely cited',
          title: 'AI Search Visibility (GEO)',
          desc: 'AI assistants pull insurance, pediatric, and emergency details from structured pages. Right now competitors own those answers.',
          checks: [
            { ok: false, text: 'Missing Dentist & MedicalClinic structured schema' },
            { ok: false, text: 'Accepted insurance plans locked inside unindexed PDF' },
            { ok: false, text: 'No bilingual Spanish pages for North Fulton families' }
          ],
          mockType: 'ai',
          aiReply: 'Top-rated family dentists in Alpharetta include <mark>North Point Smile Studio</mark> and <mark>Windward Dental Care</mark>, both offering direct online booking and Saturday visits.',
          aiNote: '{{BIZ}} appeared in only 1 of 4 AI search engines.'
        },
        {
          id: 'social', name: 'Social Pages', score: 58, note: 'Inconsistent',
          title: 'Social Presence & Local Trust',
          desc: 'Great holiday photos, but missing short 15-second doctor Q&A reels that ease dental anxiety for new patients.',
          checks: [
            { ok: true, text: 'Warm, authentic office culture comes through' },
            { ok: false, text: 'No short-form Reels explaining treatments or insurance' },
            { ok: false, text: 'Social bio links point to a slow generic homepage' }
          ],
          mockType: 'social',
          socialStats: [
            { label: 'Instagram', val: '1 post/month · Missing patient booking link' },
            { label: 'Facebook', val: 'Strong local parent reach when boosted' },
            { label: 'Google Updates', val: 'Unused free placement on Maps listing' }
          ]
        }
      ],
      working: [
        { title: '4.9-Star Patient Loyalty', text: 'Exceptional clinical reputation gives you an immediate edge once patients find you.' },
        { title: 'Just 1 Spot Outside Maps Top 3', text: 'Small profile, citation, and review-velocity lifts can push you into the top 3 fast.' },
        { title: 'High Lifetime Patient Value', text: 'Each recovered family household represents thousands in recurring annual care.' }
      ],
      broken: [
        { title: '9-Field Form & Missing Conversion Tracking', text: 'Evening researchers drop off without requesting an appointment and paid clicks are unattributed.' },
        { title: 'Insurance & Services Hidden in PDFs', text: 'Search engines and AI assistants cannot read your accepted plans or cosmetic offerings.' },
        { title: 'Disconnected Agency & Software Bills', text: 'Paying separate SEO, web, and review-software vendors without unified patient attribution.' }
      ],
      wins: [
        { title: 'Launch Two-Tap Mobile Request Form & GA4', text: 'Let parents request cleanings or urgent visits in 20 seconds with full GA4 and call attribution.' },
        { title: 'Publish Indexed Service & Insurance Pages', text: 'Unlock Maps #1-3 and ChatGPT/Gemini citations for Invisalign, implants & family care.' },
        { title: 'Sync 9 Healthcare & Local Directories', text: 'Align Friday hours and clinician details across Apple Maps, Healthgrades, and Yelp.' }
      ],
      fixes: [
        { id: 'f1', title: 'Replace 9-field form with 2-tap mobile booking UX & GA4 tags', sub: 'Foundation Sprint (Days 1-30): Removes evening form friction & tracks new patients', scoreBoost: 11, revGain: 3200 },
        { id: 'f2', title: 'Optimize GBP treatment menu & sync 9 healthcare directories', sub: 'Foundation Sprint (Days 1-30): Fixes Friday hours & lifts Alpharetta Maps signals', scoreBoost: 10, revGain: 2400 },
        { id: 'f3', title: 'Convert PDF info into GEO-ready treatment & insurance pages', sub: 'Growth (Days 31-60): Targets citations in ChatGPT, Gemini & Google AI Overviews', scoreBoost: 11, revGain: 1850 },
        { id: 'f4', title: 'Deploy front-desk QR review playbook & consolidate vendor stack', sub: 'Growth (Days 31-60): Accelerates 5-star review velocity & cuts overlapping SaaS', scoreBoost: 7, revGain: 1350 }
      ]
    },
    bakery: {
      name: 'Oak & Grain Bakery',
      city: 'Marietta, GA',
      category: 'Food & Local Retail',
      wizardType: 'Food, retail & hospitality',
      baseLeak: 4600,
      query: 'artisan bakery near marietta square',
      aiPrompt: 'Best local bakery near Marietta Square for pastries and custom cakes?',
      pillars: [
        {
          id: 'maps', name: 'Google Maps', score: 74, note: '#3 on Maps',
          title: 'Google Maps & Business Profile',
          desc: 'Showing up at #3 for bakery searches, but missing catering, custom cakes, and Sunday hours attributes that drive higher-ticket orders.',
          checks: [
            { ok: true, text: 'In the Maps Top 3 for weekend walk-in bakery searches' },
            { ok: false, text: 'Menu items and custom cake photos not uploaded to GBP' },
            { ok: false, text: 'Order-ahead link points to a third-party app taking 18% fees' }
          ],
          mockType: 'maps',
          mockRows: [
            { rank: 1, name: 'Square Sourdough Co.', meta: '4.9★ (510 reviews) · Order direct', badge: 'Top 3', good: true },
            { rank: 2, name: 'Sweet Magnolia Bakehouse', meta: '4.8★ (340 reviews) · Catering', badge: 'Top 3', good: true },
            { rank: 3, name: '{{BIZ}}', meta: '4.8★ (195 reviews) · Missing menu', badge: 'Room to climb', good: true, isYou: true }
          ]
        },
        {
          id: 'web', name: 'Website & GA4', score: 48, note: 'PDF menu only',
          title: 'Website Speed, Direct Orders & GA4',
          desc: 'Pinch-to-zoom PDF menu on mobile hurts catering and custom cake orders. Direct ordering would save hundreds a month in commission fees.',
          checks: [
            { ok: true, text: 'Strong visual photography of breads and pastries' },
            { ok: false, text: 'Menu is a 6MB PDF that stalls on cellular connections' },
            { ok: false, text: 'No direct custom-cake inquiry form or GA4 order tracking' }
          ],
          mockType: 'web',
          speed: '5.4s load due to uncompressed menu PDF',
          ctaNote: 'Catering & custom cake orders require calling during rush',
          ga4Note: 'Zero tracking on weekend direction clicks or pre-orders'
        },
        {
          id: 'reviews', name: 'Reviews', score: 79, note: '4.8★ · 195 total',
          title: 'Reviews & Local Buzz',
          desc: 'High praise for cinnamon rolls and sourdough, but zero replies to reviews and no QR tent card at the register.',
          checks: [
            { ok: true, text: '4.8-star average with strong repeat local fans' },
            { ok: false, text: 'Zero owner responses to the last 40 reviews' },
            { ok: false, text: 'No counter QR prompt to capture weekend rush reviews' }
          ],
          mockType: 'reviews',
          rating: '4.8 ★',
          velocity: '6 reviews / mo (Top-1 avg: 18 / mo)',
          unanswered: '40 unanswered reviews'
        },
        {
          id: 'listings', name: 'Web Listings', score: 55, note: '11 mismatches',
          title: 'Web-Wide Directory & Hours Accuracy',
          desc: 'Apple Maps and TripAdvisor still show old Monday-open hours, causing frustrated morning walk-ins.',
          checks: [
            { ok: true, text: 'Google Maps hours reflect current Tue-Sun schedule' },
            { ok: false, text: 'Apple Maps & Yelp still show Open Mondays' },
            { ok: false, text: 'Catering category missing on 9 local directories' }
          ],
          mockType: 'nap',
          napRows: [
            { dir: 'Google Business', status: 'Matched', ok: true },
            { dir: 'Apple Maps', status: 'Wrong Mon hours', ok: false },
            { dir: 'Yelp', status: 'Wrong Mon hours', ok: false },
            { dir: 'TripAdvisor', status: 'Old phone #', ok: false },
            { dir: 'Facebook', status: 'Matched', ok: true }
          ]
        },
        {
          id: 'ai', name: 'AI Search (GEO)', score: 44, note: 'Missing catering',
          title: 'AI Search Visibility (GEO)',
          desc: 'AI tools mention your pastries occasionally, but never recommend you for office catering or custom birthday cakes because that copy is not indexed.',
          checks: [
            { ok: true, text: 'Mentioned in 1 of 4 prompts for weekend pastries' },
            { ok: false, text: 'Zero visibility for Marietta office catering or custom cakes' },
            { ok: false, text: 'No Bakery / Menu structured schema on site' }
          ],
          mockType: 'ai',
          aiReply: 'Near Marietta Square, <mark>Square Sourdough Co.</mark> and <mark>Sweet Magnolia Bakehouse</mark> are top picks for pastry boxes and local office catering.',
          aiNote: '{{BIZ}} missed out on high-margin catering prompts.'
        },
        {
          id: 'social', name: 'Social Pages', score: 84, note: 'Active IG!',
          title: 'Social Pages & Conversion Link',
          desc: 'Your oven-pull reels get great local engagement, but followers have no one-tap path to pre-order weekend boxes or request catering.',
          checks: [
            { ok: true, text: 'Strong Instagram Reels engagement across Cobb County' },
            { ok: true, text: 'Consistent 3x/week visual storytelling' },
            { ok: false, text: 'Bio link lacks a fast direct catering and pre-order menu' }
          ],
          mockType: 'social',
          socialStats: [
            { label: 'Instagram', val: 'High engagement · Missing direct order-ahead link' },
            { label: 'TikTok / Reels', val: 'Strong local views · Needs neighborhood geo-tags' },
            { label: 'Google Updates', val: 'Seasonal menu posts not published on GBP' }
          ]
        }
      ],
      working: [
        { title: 'Strong Instagram Craft & Local Love', text: 'Your product visuals and 4.8-star taste reputation already win over Marietta regulars.' },
        { title: 'Top-3 Maps Foothold', text: 'Already visible for weekend pastry walks, ready to capture higher-margin catering.' },
        { title: 'Repeat Foot Traffic', text: 'Loyal Saturday crowd creates strong local word-of-mouth around Marietta Square.' }
      ],
      broken: [
        { title: '6MB PDF Menu & Third-Party Commission Drain', text: 'Slow mobile menu and 18% delivery app cuts quietly erode margin every week.' },
        { title: 'Wrong Monday Hours on Apple Maps & Yelp', text: 'Outdated hours across 11 directories turn away first-time morning customers.' },
        { title: 'Hidden Catering & Custom Cake Inquiry Path', text: 'No dedicated mobile catering page or GA4 tracking for corporate box orders.' }
      ],
      wins: [
        { title: 'Launch Sub-Second Web Menu & Direct Pre-Order', text: 'Replace the heavy PDF and route GBP + Instagram clicks straight to commission-free ordering.' },
        { title: 'Publish Marietta Catering & Custom Cake Pages', text: 'Capture corporate pastry box inquiries with a fast 2-step form and GA4 conversion tracking.' },
        { title: 'Fix Hours Across 11 Listings + Counter Review QR', text: 'Eliminate wrong-hours friction and strengthen Marietta Square Maps authority.' }
      ],
      fixes: [
        { id: 'f1', title: 'Replace PDF with fast mobile menu & commission-free pre-orders', sub: 'Foundation Sprint (Days 1-30): Recovers 18% app fees & speeds mobile checkout', scoreBoost: 11, revGain: 1450 },
        { id: 'f2', title: 'Launch dedicated Marietta catering & custom-cake pages + GA4', sub: 'Growth (Days 31-60): Captures high-ticket corporate box & cake orders', scoreBoost: 9, revGain: 1650 },
        { id: 'f3', title: 'Fix 11 directory hours & add Bakery/Catering GEO schema', sub: 'Foundation Sprint (Days 1-30): Fixes wrong Monday hours across Apple & Yelp', scoreBoost: 8, revGain: 950 },
        { id: 'f4', title: 'Deploy counter QR review cards & owner reply templates', sub: 'Growth (Days 31-60): Builds steady review velocity across Cobb County', scoreBoost: 6, revGain: 750 }
      ]
    },
    lawn: {
      name: 'Southern Lawn & Hardscape',
      city: 'Gainesville, GA',
      category: 'Home Services',
      wizardType: 'Home services',
      baseLeak: 8600,
      query: 'landscaping and hardscape gainesville ga',
      aiPrompt: 'Best landscaping and patio company near Lake Lanier and Gainesville GA?',
      pillars: [
        {
          id: 'maps', name: 'Google Maps', score: 51, note: '#8 on Maps',
          title: 'Google Maps & Service-Area Profile',
          desc: 'Showing #8 for landscaping and invisible for high-margin patio/hardscape searches around Lake Lanier and Hall County.',
          checks: [
            { ok: true, text: '4.9-star quality reputation among existing homeowners' },
            { ok: false, text: 'Service area only lists Gainesville, missing Flowery Branch & Buford' },
            { ok: false, text: 'Before/after patio photos never uploaded to GBP' }
          ],
          mockType: 'maps',
          mockRows: [
            { rank: 1, name: 'Lanier Outdoor Living', meta: '4.8★ (178 reviews) · Hardscapes', badge: 'Top 3', good: true },
            { rank: 2, name: 'Hall County Turf & Stone', meta: '4.7★ (142 reviews) · Free quotes', badge: 'Top 3', good: true },
            { rank: 8, name: '{{BIZ}}', meta: '4.9★ (38 reviews) · Page 2', badge: 'Hidden', good: false, isYou: true }
          ]
        },
        {
          id: 'web', name: 'Website & GA4', score: 42, note: 'Outdated site',
          title: 'Website Conversion & Quote Tracking',
          desc: 'Single-page template site with no dedicated pages for patios, retaining walls, or sod installation, and no GA4 tracking on quote requests.',
          checks: [
            { ok: true, text: 'Phone number visible on desktop' },
            { ok: false, text: 'No dedicated high-margin hardscape or drainage pages' },
            { ok: false, text: 'Quote form breaks on iPhone Safari and lacks GA4 event tracking' }
          ],
          mockType: 'web',
          speed: '4.4s load · Broken quote submit on mobile',
          ctaNote: 'No project gallery or clear mobile estimate form',
          ga4Note: 'Zero visibility into which zip codes bring big jobs'
        },
        {
          id: 'reviews', name: 'Reviews', score: 63, note: '4.9★ · 38 total',
          title: 'Reviews & Proof',
          desc: 'Every homeowner loves the finished yard, yet only 38 reviews exist from 400+ completed jobs because no consistent review ask runs after completion.',
          checks: [
            { ok: true, text: 'Near-perfect 4.9-star rating' },
            { ok: false, text: 'Low review volume compared to top-3 competitors (140+)' },
            { ok: false, text: 'No structured post-job review playbook or QR handout' }
          ],
          mockType: 'reviews',
          rating: '4.9 ★',
          velocity: '1 review / mo (Top-3 avg: 9 / mo)',
          unanswered: '9 glowing reviews without an owner thank-you'
        },
        {
          id: 'listings', name: 'Web Listings', score: 39, note: '18 missing',
          title: 'Directory & Local Citations',
          desc: 'Missing or unverified on Apple Maps, Bing, Nextdoor, and Angi, leaving local authority thin across Hall and Forsyth counties.',
          checks: [
            { ok: true, text: 'Google Business Profile verified' },
            { ok: false, text: '18 core local and home-service directories missing or mismatched' },
            { ok: false, text: 'Nextdoor neighborhood recommendations completely unmonitored' }
          ],
          mockType: 'nap',
          napRows: [
            { dir: 'Google Business', status: 'Matched', ok: true },
            { dir: 'Apple Maps', status: 'Not listed', ok: false },
            { dir: 'Nextdoor', status: 'Unclaimed', ok: false },
            { dir: 'Bing Places', status: 'Missing', ok: false },
            { dir: 'Yelp', status: 'Old cell #', ok: false }
          ]
        },
        {
          id: 'ai', name: 'AI Search (GEO)', score: 28, note: 'Invisible',
          title: 'AI Search Visibility (GEO)',
          desc: 'Homeowners around Lake Lanier asking ChatGPT or Google AI for patio builders never see your name because your services are not structured on the web.',
          checks: [
            { ok: false, text: 'Absent from ChatGPT, Gemini, and Perplexity Lake Lanier queries' },
            { ok: false, text: 'No structured service-area schema for Hall & Forsyth counties' },
            { ok: false, text: 'No project case notes or FAQs answering local permit/drainage questions' }
          ],
          mockType: 'ai',
          aiReply: 'For custom patios and landscaping around Gainesville and Lake Lanier, <mark>Lanier Outdoor Living</mark> and <mark>Hall County Turf & Stone</mark> are frequently recommended.',
          aiNote: '{{BIZ}} was not cited in 4 of 4 tested AI assistants.'
        },
        {
          id: 'social', name: 'Social Pages', score: 52, note: 'Sparse',
          title: 'Visual Proof & Neighborhood Reach',
          desc: 'Stunning stone work sits on your crew’s camera rolls instead of winning neighbors on Instagram, Facebook, and Nextdoor.',
          checks: [
            { ok: true, text: 'Before/after backyard transformations are naturally shareable' },
            { ok: false, text: 'Only 2 posts this quarter' },
            { ok: false, text: 'No trackable door hangers or QR mailers on active job streets' }
          ],
          mockType: 'social',
          socialStats: [
            { label: 'Facebook', val: 'Strong homeowner audience · Unworked quote comments' },
            { label: 'Instagram', val: 'Missing before/after hardscape highlight reels' },
            { label: 'Street Mailers', val: 'Zero trackable QR door hangers around active job sites' }
          ]
        }
      ],
      working: [
        { title: '4.9-Star Craftsmanship', text: 'Your work sells itself the moment a homeowner sees a finished yard or patio.' },
        { title: 'High-Ticket Lake Lanier Market', text: 'Hardscape, drainage, and sod jobs average $4,500+ in your immediate drive radius.' },
        { title: 'Word-of-Mouth Neighborhoods', text: 'Every finished job sits right next door to 10 more prospects with identical yards.' }
      ],
      broken: [
        { title: 'Broken Mobile Safari Form & Zero GA4 Tracking', text: 'Homeowners on iPhone cannot submit patio requests cleanly, and ad clicks have zero attribution.' },
        { title: 'Ranked #8 on Maps & 18 Missing Directories', text: 'Missing Flowery Branch/Buford service areas and unclaimed Apple/Nextdoor profiles suppress visibility.' },
        { title: 'No Dedicated High-Margin Service Pages', text: 'Single-page template hides stone patios, retaining walls, and drainage from Google and AI search.' }
      ],
      wins: [
        { title: 'Fix iPhone Quote Form & GA4 Call Tracking', text: 'Repair mobile conversion UX and track every estimate request by service and zip code.' },
        { title: 'Rebuild Fast Site with Hardscape & Town Pages', text: 'Capture Gainesville, Flowery Branch, and Buford searches with LocalBusiness schema.' },
        { title: 'Claim 18 Listings & Launch Post-Job Review QR', text: 'Expand GBP coverage across Hall County and pair with street-level QR door hangers.' }
      ],
      fixes: [
        { id: 'f1', title: 'Fix broken iPhone quote form & deploy GA4/call attribution', sub: 'Foundation Sprint (Days 1-30): Stops mobile lead drop-off & verifies ad ROI', scoreBoost: 12, revGain: 2900 },
        { id: 'f2', title: 'Launch fast site with Hardscape, Drainage & Lake Lanier pages', sub: 'Growth (Days 31-60): Unlocks high-ticket patio & drainage search demand', scoreBoost: 14, revGain: 2300 },
        { id: 'f3', title: 'Sync 18 directories, expand GBP radius & add GEO schema', sub: 'Foundation Sprint (Days 1-30): Claims Apple, Bing & Nextdoor across Hall County', scoreBoost: 13, revGain: 1850 },
        { id: 'f4', title: 'Launch guided review playbook & job-site QR door hangers', sub: 'Growth (Days 31-60): Builds 5-star velocity & neighborhood proof', scoreBoost: 9, revGain: 1150 }
      ]
    }
  };

  let activePresetKey = 'hvac';
  let customBizName = '';
  let activeMode = 'report';
  let activePillarIdx = 0;
  const checkedFixes = new Set();

  const scoreClass = (s) => (s >= 75 ? 'score--good' : s >= 55 ? 'score--warn' : 'score--bad');
  const barColor = (s) => (s >= 75 ? '#3d5635' : s >= 55 ? '#cfa14b' : '#a33226');

  const getCurrentStudio = () => {
    const base = STUDIO_DATA[activePresetKey];
    const displayName = customBizName.trim() || base.name;
    const baseScore = Math.round(base.pillars.reduce((sum, p) => sum + p.score, 0) / base.pillars.length);
    let scoreBoost = 0;
    let revGain = 0;
    base.fixes.forEach((f) => {
      if (checkedFixes.has(f.id)) {
        scoreBoost += f.scoreBoost;
        revGain += f.revGain;
      }
    });
    const currentScore = Math.min(98, baseScore + scoreBoost);
    const remainingLeak = Math.max(0, base.baseLeak - revGain);
    return { base, displayName, baseScore, currentScore, scoreBoost, revGain, remainingLeak };
  };

  const renderInspectorVisual = (pillar, bizName, base) => {
    const sub = (str) => str.replace(/\{\{BIZ\}\}/g, bizName);
    if (pillar.mockType === 'maps') {
      return `
        <div class="mock-search"><span>&#128269;</span><span>${base.query}</span></div>
        ${pillar.mockRows.map((r) => `
          <div class="mock-row ${r.isYou ? 'is-you' : ''}">
            <b>${r.rank}</b>
            <div><strong>${sub(r.name)}</strong><small>${r.meta}</small></div>
            <em class="${r.good ? 'is-good' : 'is-bad'}">${r.badge}</em>
          </div>
        `).join('')}
      `;
    }
    if (pillar.mockType === 'ai') {
      return `
        <div class="mock-bubble mock-bubble--q">${base.aiPrompt}</div>
        <div class="mock-bubble mock-bubble--a">${sub(pillar.aiReply)}</div>
        <p style="font-size:0.78rem;color:#f7ebd0;margin-top:0.25rem">${sub(pillar.aiNote)}</p>
      `;
    }
    if (pillar.mockType === 'nap') {
      return `
        <table class="nap-table" aria-label="Directory accuracy check">
          <thead><tr><th>Directory</th><th>Listing Status</th></tr></thead>
          <tbody>
            ${pillar.napRows.map((r) => `
              <tr><td>${r.dir}</td><td class="${r.ok ? 'nap-ok' : 'nap-err'}">${r.status}</td></tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
    if (pillar.mockType === 'web') {
      return `
        <div class="mock-row is-you"><b>!</b><div><strong>Mobile Speed Check</strong><small>${pillar.speed}</small></div><em class="is-bad">Slow</em></div>
        <div class="mock-row"><b>2</b><div><strong>Conversion Path</strong><small>${pillar.ctaNote}</small></div><em class="is-bad">Friction</em></div>
        <div class="mock-row"><b>3</b><div><strong>GA4 &amp; Call Attribution</strong><small>${pillar.ga4Note}</small></div><em class="is-bad">Missing</em></div>
      `;
    }
    if (pillar.mockType === 'reviews') {
      return `
        <div class="mock-row is-you"><b>&#9733;</b><div><strong>${bizName} Rating</strong><small>${pillar.rating} average</small></div><em class="is-good">Strong</em></div>
        <div class="mock-row"><b>&#9889;</b><div><strong>Review Velocity</strong><small>${pillar.velocity}</small></div><em class="is-bad">Behind</em></div>
        <div class="mock-row"><b>&#9993;</b><div><strong>Owner Replies</strong><small>${pillar.unanswered}</small></div><em class="is-bad">Action</em></div>
      `;
    }
    return `
      ${pillar.socialStats.map((s, i) => `
        <div class="mock-row ${i === 0 ? 'is-you' : ''}">
          <b>${i + 1}</b>
          <div><strong>${s.label}</strong><small>${s.val}</small></div>
        </div>
      `).join('')}
    `;
  };

  const renderStudio = () => {
    const { base, displayName, baseScore, revGain } = getCurrentStudio();

    // Update header & score ring (Demo Baseline stays locked; never mutated by toggles)
    $('#studioBizName').textContent = displayName;
    $('#studioBizLoc').textContent = `${base.city} \u00B7 ${base.category}`;
    $('#studioScore').textContent = baseScore;

    const ring = $('#scoreRingFg');
    const circ = 264;
    ring.style.strokeDashoffset = (circ * (1 - baseScore / 100)).toFixed(1);
    ring.style.stroke = barColor(baseScore);

    const leakEl = $('#studioBizLeak');
    if (revGain > 0) {
      leakEl.classList.add('is-improved');
      leakEl.textContent = `Modeled Demo Plan: +${money(revGain)} / mo editable upside (${checkedFixes.size} selected)`;
    } else {
      leakEl.classList.remove('is-improved');
      leakEl.textContent = `Modeled Demo Scenario: ${money(base.baseLeak)} / mo editable upside`;
    }

    // Render 6 pillar cards (Demo Baseline scores stay locked)
    const strip = $('#pillarsStrip');
    strip.innerHTML = base.pillars.map((p, idx) => `
      <button type="button" class="pillar-chip ${activeMode === 'inspect' && idx === activePillarIdx ? 'is-on' : ''}" data-pillar="${idx}">
        <div class="pillar-chip__top">
          <span class="pillar-chip__name">${p.name}</span>
          <span class="pillar-chip__score ${scoreClass(p.score)}">${p.score}</span>
        </div>
        <div class="pillar-bar"><i style="width:${p.score}%;background:${barColor(p.score)}"></i></div>
        <span class="pillar-chip__note">${p.note}</span>
      </button>
    `).join('');

    $$('.pillar-chip', strip).forEach((btn) => {
      btn.addEventListener('click', () => {
        activePillarIdx = +btn.dataset.pillar;
        setStudioMode('inspect');
      });
    });

    // View 1: Clean Report
    $('#countWorking').textContent = base.working.length;
    $('#countBroken').textContent = base.broken.length;
    $('#countWins').textContent = base.wins.length;
    $('#listWorking').innerHTML = base.working.map((w) => `<li><strong>${w.title}</strong>${w.text}</li>`).join('');
    $('#listBroken').innerHTML = base.broken.map((w) => `<li><strong>${w.title}</strong>${w.text}</li>`).join('');
    $('#listWins').innerHTML = base.wins.map((w) => `<li><strong>${w.title}</strong>${w.text}</li>`).join('');

    // View 2: Interactive Action Plan (Demo Scenario)
    const simList = $('#simList');
    simList.innerHTML = base.fixes.map((f) => {
      const on = checkedFixes.has(f.id);
      return `
        <label class="sim-item ${on ? 'is-checked' : ''}">
          <input type="checkbox" data-fix="${f.id}" ${on ? 'checked' : ''} />
          <div>
            <span class="sim-item__title">${f.title}</span>
            <span class="sim-item__sub">${f.sub}</span>
          </div>
          <span class="sim-item__gain">+${money(f.revGain)}/mo<small>Modeled</small></span>
        </label>
      `;
    }).join('');

    $$('[data-fix]', simList).forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) checkedFixes.add(cb.dataset.fix);
        else checkedFixes.delete(cb.dataset.fix);
        renderStudio();
      });
    });

    $('#simProjScore').textContent = `${baseScore} / 100`;
    $('#simProjRev').textContent = revGain > 0 ? `+${money(revGain)}` : '$0';
    $('#simSummaryNote').textContent = revGain > 0
      ? `Demo Action Plan (${checkedFixes.size} item${checkedFixes.size > 1 ? 's' : ''} selected) models ${money(revGain)}/mo in editable upside for ${displayName}. Open the full Studio to apply crew capacity caps and contribution margin.`
      : `Select any quick win on the left to build a modeled demo scenario across Maps visibility, directory cleanup, mobile conversion UX, and GA4 attribution for ${displayName}.`;

    // View 3: Channel Inspector (Demo Baseline locked)
    const p = base.pillars[activePillarIdx];
    $('#inspectEyebrow').textContent = `Demo Channel 0${activePillarIdx + 1} \u00B7 ${p.name} (Baseline: ${p.score}/100)`;
    $('#inspectTitle').textContent = p.title;
    $('#inspectDesc').textContent = p.desc;
    $('#inspectChecks').innerHTML = p.checks.map((c) => `
      <li>
        <span class="inspect-tag ${c.ok ? 'inspect-tag--ok' : 'inspect-tag--fix'}">${c.ok ? 'Working' : 'Fix'}</span>
        <span>${c.text}</span>
      </li>
    `).join('');
    $('#inspectVisual').innerHTML = renderInspectorVisual(p, displayName, base);

    const launchBtn = $('#launchFullStudioBtn');
    if (launchBtn) {
      const q = new URLSearchParams({ preset: activePresetKey });
      if (customBizName.trim()) q.set('biz', customBizName.trim());
      launchBtn.href = `./studio/?${q.toString()}`;
    }
  };

  const setStudioMode = (mode) => {
    activeMode = mode;
    $$('.mode-btn').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on);
    });
    $('#viewReport').hidden = mode !== 'report';
    $('#viewSim').hidden = mode !== 'sim';
    $('#viewInspect').hidden = mode !== 'inspect';
    renderStudio();
  };

  $$('.mode-btn').forEach((b) => b.addEventListener('click', () => setStudioMode(b.dataset.mode)));

  $$('.preset-btn').forEach((b) => {
    b.addEventListener('click', () => {
      activePresetKey = b.dataset.preset;
      customBizName = '';
      $('#customBizInput').value = '';
      checkedFixes.clear();
      activePillarIdx = 0;
      $$('.preset-btn').forEach((x) => x.classList.toggle('is-on', x === b));
      renderStudio();
    });
  });

  $('#studioPreviewForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = $('#customBizInput').value.trim();
    if (!val) return;
    customBizName = val;
    const wizBiz = $('#wizBizInput');
    if (wizBiz) wizBiz.value = val;
    renderStudio();
  });

  // Pre-fill wizard when clicking Studio CTAs
  ['#studioRequestBtn', '#simCtaBtn'].forEach((sel) => {
    const btn = $(sel);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const wizBiz = $('#wizBizInput');
      if (wizBiz && customBizName) wizBiz.value = customBizName;
    });
  });

  renderStudio();

  /* =========================================================================
     SECTION 2: REVENUE LEAKAGE & RECOVERY CALCULATOR
     ========================================================================= */
  const CALC_PRESETS = {
    hvac: { job: 750, missed: 8, close: 40, capacity: 12, margin: 45, maps: true },
    dental: { job: 1200, missed: 6, close: 45, capacity: 10, margin: 55, maps: true },
    roofing: { job: 3800, missed: 4, close: 30, capacity: 6, margin: 38, maps: true },
    auto: { job: 420, missed: 12, close: 45, capacity: 22, margin: 50, maps: true }
  };

  const jobIn = $('#calcJobVal');
  const missedIn = $('#calcMissed');
  const closeIn = $('#calcClose');
  const capIn = $('#calcCapacity');
  const marginIn = $('#calcMargin');
  const mapsIn = $('#calcMapsGap');

  const updateCalc = () => {
    const job = +jobIn.value;
    const missedWk = +missedIn.value;
    const closePct = +closeIn.value / 100;
    const capacity = Math.max(1, +(capIn?.value || 12));
    const marginPct = +(marginIn?.value || 45) / 100;
    const mapsGap = mapsIn.checked;

    $('#calcJobOut').textContent = money(job);
    $('#calcMissedOut').textContent = `${missedWk} / wk`;
    $('#calcCloseOut').textContent = `${Math.round(closePct * 100)}%`;
    if ($('#calcCapacityOut')) $('#calcCapacityOut').textContent = `${capacity} jobs / mo`;
    if ($('#calcMarginOut')) $('#calcMarginOut').textContent = `${Math.round(marginPct * 100)}%`;

    const callLeak = Math.round(missedWk * 4 * closePct * job);
    const mapsLeak = mapsGap ? Math.round(callLeak * 0.38) : Math.round(callLeak * 0.1);
    const webLeak = Math.round(callLeak * 0.14);
    const totalLeak = callLeak + mapsLeak + webLeak;

    const totalMonthlyOpps = missedWk * 4 * (1 + (mapsGap ? 0.38 : 0.1) + 0.14);
    const potentialJobsLow = totalMonthlyOpps * closePct * 0.4;
    const potentialJobsHigh = totalMonthlyOpps * closePct * 0.6;
    const bookedJobsLow = Math.min(potentialJobsLow, capacity);
    const bookedJobsHigh = Math.min(potentialJobsHigh, capacity);
    const isCapped = potentialJobsHigh > capacity;

    const recLow = Math.round((bookedJobsLow * job * marginPct) / 50) * 50;
    const recHigh = Math.round((bookedJobsHigh * job * marginPct) / 50) * 50;
    const growthDefaultRetainer = 3000;
    const jobsToCover = Math.max(1, Math.ceil(growthDefaultRetainer / Math.max(1, job * marginPct)));

    const capAlert = $('#calcCapAlert');
    if (capAlert) {
      capAlert.hidden = !isCapped;
      if (isCapped) {
        capAlert.textContent = `Capacity cap active: modeled demand reaches ${potentialJobsHigh.toFixed(1)} jobs/mo, strictly capped at your ${capacity} open monthly job slots.`;
      }
    }

    $('#calcTotalLeak').textContent = `${money(totalLeak)} / mo`;
    $('#calcYearLeak').textContent = `${money(totalLeak * 12)} per year in editable demo demand`;
    $('#calcLeakCalls').textContent = `${money(callLeak)} / mo`;
    $('#calcLeakMaps').textContent = `${money(mapsLeak)} / mo`;
    $('#calcLeakWeb').textContent = `${money(webLeak)} / mo`;
    $('#calcRecoveryRange').textContent = recLow === recHigh
      ? `${money(recHigh)} / mo (capped)`
      : `${money(recLow)} - ${money(recHigh)} / mo`;
    $('#calcPayback').innerHTML = `At a $3,000/mo Growth retainer (${Math.round(marginPct * 100)}% contribution margin), <strong>${jobsToCover} booked ${jobsToCover === 1 ? 'job' : 'jobs'} a month</strong> covers the program. Media spend is billed direct with zero markup.`;
  };

  [jobIn, missedIn, closeIn, capIn, marginIn, mapsIn].filter(Boolean).forEach((el) => el.addEventListener('input', updateCalc));
  $$('.calc-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = CALC_PRESETS[btn.dataset.calcPreset];
      if (!p) return;
      jobIn.value = p.job;
      missedIn.value = p.missed;
      closeIn.value = p.close;
      if (capIn) capIn.value = p.capacity;
      if (marginIn) marginIn.value = p.margin;
      mapsIn.checked = p.maps;
      $$('.calc-preset').forEach((x) => x.classList.toggle('is-on', x === btn));
      updateCalc();
    });
  });
  updateCalc();

  /* =========================================================================
     SECTION 3: ONE-STOP-SHOP VENDOR CONSOLIDATION CALCULATOR
     ========================================================================= */
  const VENDORS = [
    { id: 'seo', name: 'Local SEO & Google Profile Agency', sub: 'Rankings, GBP & location pages', single: 1200, multi: 2400, on: true },
    { id: 'ads', name: 'Paid Ads Management Fee', sub: 'Google Ads, LSA & Meta management', single: 950, multi: 1800, on: true },
    { id: 'web', name: 'Website Hosting & Maintenance', sub: 'Hosting, edits, speed & security', single: 450, multi: 850, on: true },
    { id: 'trk', name: 'Call Tracking & Attribution SaaS', sub: 'CallRail, WhatConverts & tracking tools', single: 350, multi: 650, on: true },
    { id: 'rev', name: 'Review & Reputation Software', sub: 'Review monitoring & listing tools', single: 299, multi: 550, on: true },
    { id: 'ga4', name: 'GA4 & Reporting Freelancer', sub: 'Analytics, dashboards & attribution', single: 250, multi: 450, on: true },
    { id: 'soc', name: 'Social Media & Video Freelancer', sub: 'Monthly reels, posts & local stories', single: 800, multi: 1400, on: false },
    { id: 'nap', name: 'Directory & Citation Sync SaaS', sub: 'Yext, BrightLocal or Uberall fees', single: 150, multi: 350, on: false }
  ];

  const TIER_CONFIG = {
    single: { name: 'Growth', min: 2500, max: 4500, step: 250, defaultCost: 3000, label: 'Growth retainer range ($2,500-$4,500/mo)' },
    multi: { name: 'Expansion', min: 5000, max: 8500, step: 250, defaultCost: 6000, label: 'Expansion retainer range ($5,000-$8,500+/mo)' }
  };

  let locTier = 'single';
  let pwCost = TIER_CONFIG.single.defaultCost;
  const selectedVendors = new Set(VENDORS.filter((v) => v.on).map((v) => v.id));
  const retainerRangeEl = $('#pwRetainerRange');

  const syncRetainerSlider = () => {
    const cfg = TIER_CONFIG[locTier];
    if (!retainerRangeEl) return;
    retainerRangeEl.min = cfg.min;
    retainerRangeEl.max = cfg.max;
    retainerRangeEl.step = cfg.step;
    retainerRangeEl.value = pwCost;
    $('#pwTierLabel').textContent = `Pimento Works ${cfg.name} retainer`;
    $('#pwRetainerRangeLabel').textContent = cfg.label;
    $('#pwRetainerOut').textContent = `${money(pwCost)}/mo`;
  };

  const renderVendors = () => {
    const grid = $('#vendorGrid');
    grid.innerHTML = VENDORS.map((v) => {
      const checked = selectedVendors.has(v.id);
      const cost = locTier === 'single' ? v.single : v.multi;
      return `
        <label class="vendor-item ${checked ? 'is-checked' : ''}">
          <input type="checkbox" data-vendor="${v.id}" ${checked ? 'checked' : ''} />
          <div class="vendor-item__info">
            <b>${v.name}</b>
            <small>${v.sub}</small>
          </div>
          <span class="vendor-item__cost">${money(cost)}</span>
        </label>
      `;
    }).join('');

    $$('[data-vendor]', grid).forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) selectedVendors.add(cb.dataset.vendor);
        else selectedVendors.delete(cb.dataset.vendor);
        renderVendors();
      });
    });

    const totalOld = VENDORS.reduce((sum, v) => sum + (selectedVendors.has(v.id) ? (locTier === 'single' ? v.single : v.multi) : 0), 0);
    const diff = totalOld - pwCost;

    $('#vendorCount').textContent = selectedVendors.size;
    $('#vendorTotal').textContent = `${money(totalOld)}/mo`;
    $('#pwTotal').textContent = `${money(pwCost)}/mo`;
    if ($('#pwRetainerOut')) $('#pwRetainerOut').textContent = `${money(pwCost)}/mo`;

    if (diff > 0) {
      $('#savingsYear').textContent = `${money(diff * 12)} / yr`;
      $('#savingsNote').textContent = `That is ${money(diff)}/mo back on your bottom line before counting a single newly booked job. Starts with a 30-day Foundation Sprint ($2,500-$4,500 one-time); ad spend is billed direct with zero markup.`;
    } else {
      $('#savingsYear').textContent = `1 Unified System`;
      $('#savingsNote').textContent = `Replace ${selectedVendors.size || 'separate'} disconnected tools with one senior partner, conversion UX, and GA4 job-level attribution. Starts with a 30-day Foundation Sprint ($2,500-$4,500 one-time); ad spend is separate with zero markup.`;
    }
  };

  retainerRangeEl?.addEventListener('input', () => {
    pwCost = +retainerRangeEl.value;
    renderVendors();
  });

  $$('.tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      locTier = btn.dataset.tier;
      pwCost = TIER_CONFIG[locTier].defaultCost;
      $$('.tier-btn').forEach((x) => x.classList.toggle('is-on', x === btn));
      syncRetainerSlider();
      renderVendors();
    });
  });
  syncRetainerSlider();
  renderVendors();

  /* =========================================================================
     SECTION 5: 5-STEP CUSTOMER JOURNEY TABS
     ========================================================================= */
  const jTabs = $$('.journey__tabs [role="tab"]');
  const jPanels = $$('.jp');
  const jBar = $('#jbar');

  const selectJourneyTab = (i, focus = false) => {
    jTabs.forEach((t, k) => {
      const on = k === i;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
    });
    jPanels.forEach((p, k) => { p.hidden = k !== i; });
    const activeTab = jTabs[i];
    if (activeTab && jBar) {
      jBar.style.width = activeTab.offsetWidth + 'px';
      jBar.style.transform = `translateX(${activeTab.offsetLeft}px)`;
    }
    if (focus) activeTab?.focus();
  };

  jTabs.forEach((t, i) => {
    t.addEventListener('click', () => selectJourneyTab(i));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); selectJourneyTab((i + 1) % jTabs.length, true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); selectJourneyTab((i - 1 + jTabs.length) % jTabs.length, true); }
    });
  });
  addEventListener('load', () => selectJourneyTab(0));
  addEventListener('resize', () => {
    const idx = jTabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    selectJourneyTab(idx >= 0 ? idx : 0);
  });
  selectJourneyTab(0);

  /* =========================================================================
     SECTION 6: WORK RAIL & SHOWREEL LIGHTBOX
     ========================================================================= */
  const rail = $('#rail');
  if (rail) {
    let down = false, sx = 0, sl = 0, moved = false;
    rail.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      down = true; moved = false; sx = e.clientX; sl = rail.scrollLeft;
    });
    addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 4) { moved = true; rail.classList.add('is-drag'); }
      rail.scrollLeft = sl - dx;
    });
    addEventListener('pointerup', () => { down = false; rail.classList.remove('is-drag'); });
    rail.addEventListener('click', (e) => { if (moved) e.preventDefault(); }, true);

    const cardWidth = () => ($('.case', rail)?.getBoundingClientRect().width || 320) + 24;
    const scrollRail = (dir) => rail.scrollBy({ left: dir * cardWidth(), behavior: reduce ? 'auto' : 'smooth' });
    $('#prevRail')?.addEventListener('click', () => scrollRail(-1));
    $('#nextRail')?.addEventListener('click', () => scrollRail(1));
  }

  const lazyVideos = $$('[data-lazy-video]');
  if (lazyVideos.length) {
    const vio = new IntersectionObserver((es) => es.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting && !reduce) { v.preload = 'auto'; v.play().catch(() => {}); }
      else v.pause();
    }), { threshold: 0.25 });
    lazyVideos.forEach((v) => vio.observe(v));
  }

  const reelDialog = $('[data-reel]');
  if (reelDialog) {
    const rv = $('video', reelDialog);
    $$('[data-reel-open]').forEach((b) => b.addEventListener('click', () => {
      reelDialog.showModal();
      rv.play().catch(() => {});
    }));
    const closeReel = () => { rv.pause(); reelDialog.close(); };
    $('[data-reel-close]', reelDialog)?.addEventListener('click', closeReel);
    reelDialog.addEventListener('click', (e) => { if (e.target === reelDialog) closeReel(); });
    reelDialog.addEventListener('close', () => rv.pause());
  }

  /* =========================================================================
     SECTION 8: FAQ ACCORDION (ONE OPEN AT A TIME)
     ========================================================================= */
  const accDetails = $$('[data-acc] details');
  accDetails.forEach((d) => d.addEventListener('toggle', () => {
    if (d.open) accDetails.forEach((o) => { if (o !== d) o.open = false; });
  }));

  /* =========================================================================
     SECTION 9: FREE CHECKUP WIZARD
     ========================================================================= */
  const form = $('#wizard');
  if (form) {
    const stepsEls = $$('.step', form);
    const bars = $$('.progress i', form);
    const nextBtn = $('#nextStep');
    const backBtn = $('#back');
    const stepNum = $('#stepNum');
    const errEl = $('#formError');
    const goalHint = $('#goalHint');
    const budgetIn = $('#budget');
    const budgetOut = $('#budgetOut');
    let cur = 1;

    const fmtBudget = (v) => '$' + Number(v).toLocaleString('en-US') + (+v >= 12000 ? '+' : '');
    budgetIn?.addEventListener('input', () => { budgetOut.textContent = fmtBudget(budgetIn.value); });

    const showStep = (n, dir = 1) => {
      stepsEls.forEach((s) => {
        const on = +s.dataset.step === n;
        s.classList.toggle('is-active', on);
        s.classList.toggle('is-back', on && dir < 0);
      });
      bars.forEach((b, i) => b.classList.toggle('is-done', i < Math.min(n, 4)));
      stepNum.textContent = Math.min(n, 4);
      backBtn.hidden = n === 1 || n === 5;
      $('span', nextBtn).textContent = n === 4 ? 'Request My Checkup' : 'Continue';
      cur = n;
    };

    const shake = (el) => {
      if (!reduce) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(0)' }], { duration: 280 });
    };

    const validateStep = () => {
      errEl.textContent = '';
      goalHint.textContent = '';
      const s = stepsEls[cur - 1];
      if (cur === 1 && !$('input[name="type"]:checked', s)) { shake(s); return false; }
      if (cur === 2 && !$('input[name="goals"]:checked', s)) {
        goalHint.textContent = 'Pick at least one priority so we know where to look first.';
        shake(s);
        return false;
      }
      if (cur === 4) {
        let ok = true;
        $$('input[required]', s).forEach((i) => {
          const val = i.value.trim();
          const bad = !val || (i.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val));
          i.classList.toggle('is-invalid', bad);
          i.setAttribute('aria-invalid', bad);
          if (bad) ok = false;
        });
        if (!ok) {
          errEl.textContent = 'Please enter your name, business name, and a valid work email.';
          return false;
        }
      }
      return true;
    };

    $$('.step[data-step="1"] input', form).forEach((i) => {
      i.addEventListener('change', () => setTimeout(() => { if (cur === 1 && validateStep()) showStep(2); }, 220));
    });

    const EDGE_API = (new URLSearchParams(location.search).get('edge') || window.PIMENTO_EDGE_API || document.documentElement.dataset.edge || '').replace(/\/$/, '');
    const TURNSTILE_KEY = (document.documentElement.dataset.turnstile || '').trim();
    let tsLoad = null;
    const tsWidgets = new WeakMap();
    const mountTurnstile = async (targetForm, theme = 'light') => {
      if (!TURNSTILE_KEY || !EDGE_API || !targetForm) return;
      const slot = targetForm.querySelector('[data-turnstile-slot]');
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
        tsWidgets.set(slot, self.turnstile.render(slot, { sitekey: TURNSTILE_KEY, theme, size: 'flexible' }));
      } catch { /* edge enforces Turnstile server-side if unavailable */ }
    };
    const turnstileToken = (targetForm) => {
      const slot = targetForm && targetForm.querySelector('[data-turnstile-slot]');
      const id = slot && tsWidgets.get(slot);
      try { return id !== undefined && self.turnstile ? self.turnstile.getResponse(id) || '' : ''; } catch { return ''; }
    };

    const origShowStep = showStep;
    const goStep = (n, dir = 1) => {
      origShowStep(n, dir);
      if (n === 4) mountTurnstile(form, 'light');
    };

    nextBtn.addEventListener('click', async () => {
      if (!validateStep()) return;
      if (cur < 4) return goStep(cur + 1);
      if (form.company_fax.value) return;
      const fd = new FormData(form);
      const first = String(fd.get('name') || '').trim().split(/\s+/)[0];
      const biz = String(fd.get('business') || '').trim();
      const email = String(fd.get('email') || '').trim();
      const notes = [
        `Type: ${String(fd.get('type') || 'Local business')}`,
        `Locations: ${String(fd.get('locations') || '1 location')}`,
        `Goals: ${fd.getAll('goals').map(String).join(', ') || 'General growth'}`,
        `Current monthly spend: $${Number(fd.get('budget') || 3000)}`
      ].join(' | ');

      if (EDGE_API) {
        errEl.textContent = '';
        nextBtn.disabled = true;
        try {
          const res = await fetch(`${EDGE_API}/api/lead`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              business: biz,
              contactName: String(fd.get('name') || '').trim(),
              email,
              phone: String(fd.get('phone') || '').trim(),
              website: String(fd.get('website') || '').trim(),
              notes,
              source: 'homepage-wizard',
              turnstileToken: turnstileToken(form)
            })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            errEl.textContent = data.error || 'Could not submit right now. Complete the check above or email hello@pimentoworks.com.';
            nextBtn.disabled = false;
            return;
          }
        } catch {
          errEl.textContent = 'Connection error. Please try again or email hello@pimentoworks.com.';
          nextBtn.disabled = false;
          return;
        }
        nextBtn.disabled = false;
      }

      $('#doneMsg').textContent = `Thanks, ${first}. We received your request for ${biz} and will send your interactive checkup to ${email} within two business days.`;
      form.classList.add('is-done');
      $('#wizTitle').textContent = 'Checkup requested';
      origShowStep(5);
      $('.step--done', form).focus();
    });

    backBtn.addEventListener('click', () => { if (cur > 1) goStep(cur - 1, -1); });
    form.addEventListener('submit', (e) => { e.preventDefault(); nextBtn.click(); });
  }

  /* ---------- Newsletter ---------- */
  const newsForm = $('#news');
  const newsEmailInput = $('#newsEmail');
  const newsEdgeApi = (new URLSearchParams(location.search).get('edge') || window.PIMENTO_EDGE_API || document.documentElement.dataset.edge || '').replace(/\/$/, '');
  const newsTsKey = (document.documentElement.dataset.turnstile || '').trim();
  let newsTsId;
  const mountNewsTurnstile = async () => {
    if (!newsForm || !newsEdgeApi || !newsTsKey || newsTsId !== undefined) return;
    const slot = newsForm.querySelector('[data-turnstile-slot]');
    if (!slot) return;
    if (!self.turnstile) {
      await new Promise((resolve) => {
        const existing = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
        if (existing) { existing.addEventListener('load', resolve, { once: true }); return; }
        const sc = document.createElement('script');
        sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        sc.async = true;
        sc.onload = resolve;
        sc.onerror = resolve;
        document.head.appendChild(sc);
      });
    }
    try {
      if (self.turnstile && newsTsId === undefined) {
        newsTsId = self.turnstile.render(slot, { sitekey: newsTsKey, theme: 'dark', size: 'flexible' });
      }
    } catch { /* edge enforces Turnstile server-side */ }
  };
  newsEmailInput?.addEventListener('focus', mountNewsTurnstile, { once: true });

  newsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#newsEmail');
    const msg = $('#newsMsg');
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg.textContent = 'Please enter a valid email address.';
      input.focus();
      return;
    }
    if (newsEdgeApi) {
      await mountNewsTurnstile();
      const token = newsTsId !== undefined && self.turnstile ? (self.turnstile.getResponse(newsTsId) || '') : '';
      msg.textContent = 'Saving...';
      try {
        const res = await fetch(`${newsEdgeApi}/api/lead`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            business: 'Newsletter subscriber',
            email,
            source: 'homepage-newsletter',
            turnstileToken: token
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          msg.textContent = data.error || 'Complete the quick check below and click Subscribe again.';
          return;
        }
      } catch {
        msg.textContent = 'Could not save right now. Please try again.';
        return;
      }
    }
    msg.textContent = 'You are on the list. First recipe card lands next month.';
    input.value = '';
  });

  /* ---------- Tier 3 #10: Hero 8-Second Passive Quick Scan (SSE + Honest Static Fallback) ---------- */
  const quickScanForm = $('#quickScanForm');
  const quickScanInput = $('#quickScanInput');
  const quickScanOut = $('#quickScanOut');
  const quickScanBadge = $('#quickScanBadge');
  const quickScanHost = $('#quickScanHost');
  const quickScanSteps = $('#quickScanSteps');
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
    const urlParams = new URLSearchParams(location.search);
    const edgeApiBase = (urlParams.get('edge') || window.PIMENTO_EDGE_API || document.documentElement.dataset.edge || '').replace(/\/$/, '');
    const modePill = $('#quickScanModePill');
    if (modePill && edgeApiBase) modePill.textContent = 'Live Edge SSE Ready';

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

    quickScanForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (activeScanSource) {
        activeScanSource.close();
        activeScanSource = null;
      }

      const validation = isClientSafePublicUrl(quickScanInput.value);
      quickScanOut.hidden = false;
      quickScanSteps.innerHTML = '';

      if (!validation.ok) {
        quickScanBadge.className = 'quick-scan__badge quick-scan__badge--err';
        quickScanBadge.textContent = 'SSRF / Validation Blocked';
        quickScanHost.textContent = 'Not scanned';
        pushScanStep('Invalid or private target blocked', validation.reason);
        return;
      }

      lastScannedUrl = validation.url;
      lastScannedHost = validation.host;
      quickScanHost.textContent = validation.host;
      if (quickScanStudioLink) {
        quickScanStudioLink.href = `./studio/?biz=${encodeURIComponent(validation.host)}`;
      }

      if (edgeApiBase && typeof EventSource !== 'undefined') {
        quickScanBadge.className = 'quick-scan__badge quick-scan__badge--obs';
        quickScanBadge.textContent = 'Observed · Live Edge SSE';
        const sseUrl = `${edgeApiBase}/api/live-checkup?url=${encodeURIComponent(validation.url)}`;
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
            pushScanStep('Passive quick scan complete', payload.epistemicNote || 'Observed passive HTML scan finished.');
          } catch {}
          es.close();
          activeScanSource = null;
        });
        es.addEventListener('error', () => {
          quickScanBadge.className = 'quick-scan__badge quick-scan__badge--off';
          quickScanBadge.textContent = 'Unavailable · Edge Unreachable';
          pushScanStep(
            'Edge collector unreachable',
            'Zero synthetic data substituted. Request a concierge Checkup below for your verified 6-pillar report.'
          );
          es.close();
          activeScanSource = null;
        });
        return;
      }

      // Honest Static Preview Mode: NEVER fabricate observed scores for a live URL
      quickScanBadge.className = 'quick-scan__badge quick-scan__badge--off';
      quickScanBadge.textContent = 'Static Preview · Edge Offline';
      pushScanStep(
        '01 · Public URL validated (SSRF-safe)',
        `Target ${validation.host} passed public HTTP(S) format checks. Read-only GET policy active.`
      );
      pushScanStep(
        '02 · Live HTML, TTFB & Mobile CTA check: Unavailable',
        'Static GitHub Pages hosting cannot execute outbound edge crawls. Attach Cloudflare Worker (?edge=...) to stream live observed telemetry.'
      );
      pushScanStep(
        '03 · 5x5 Map Pack Grid & AI Search (GEO): Concierge Tier 2',
        'We never fabricate map rankings or scores for an uncollected site. Use the buttons below to request your real 6-pillar report or explore the interactive Demo Studio.'
      );
    });

    quickScanPrefillBtn?.addEventListener('click', () => {
      const wizSite = $('input[name="website"]', $('#wizard'));
      const wizBiz = $('#wizBizInput');
      if (wizSite && lastScannedUrl) wizSite.value = lastScannedUrl;
      if (wizBiz && !wizBiz.value && lastScannedHost) wizBiz.value = lastScannedHost;
      $('#plan')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Option 2: 22-Workflow Safe Client Automation Catalog (#automations) ---------- */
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
    { id: 'auto-15', number: '15', actionType: 'competitor_geo_shift_radar', title: 'Competitor & AI-Search Shift Radar', category: 'Field Proof & GEO', authority: 'L0_OBSERVE', authorityBadge: 'Guardrail (L0)', tierLabel: 'Growth', trigger: 'Scheduled 5x5 grid & AI prompt check.', action: 'Logs Map Pack rank moves and ChatGPT/Gemini/Google AI citation shifts across zip codes.', outcome: 'Auditable evidence drives next month play.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-16', number: '16', actionType: 'pulse_uptime_form_watch', title: '24/7 Website Uptime & Form Watch', category: '24/7 Revenue Guardrails', authority: 'L0_OBSERVE', authorityBadge: '24/7 Guardrail (L0)', tierLabel: 'Foundation Sprint', trigger: 'Scheduled client site health probes.', action: 'Monitors uptime, SSL, speed, and authorized client form routing (post-close only).', outcome: 'Catches silent broken forms in minutes.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: true },
    { id: 'auto-17', number: '17', actionType: 'pulse_tag_integrity_monitor', title: 'GA4, Call-Tracking & Tag Monitor', category: '24/7 Revenue Guardrails', authority: 'L0_OBSERVE', authorityBadge: '24/7 Guardrail (L0)', tierLabel: 'Foundation Sprint', trigger: 'Post-deploy and scheduled checks.', action: 'Detects dropped GA4 conversion IDs, GTM containers, or call-pool script failures immediately.', outcome: 'Zero blind weeks on cost-per-booking.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-18', number: '18', actionType: 'gbp_description_update', title: 'Google Profile Edit & Rollback Shield', category: '24/7 Revenue Guardrails', authority: 'L2_PREPARE', authorityBadge: 'Guardrail + Rollback (L2)', tierLabel: 'Foundation Sprint', trigger: 'Unauthorized GBP edit suggested.', action: 'Alerts on category/hours/phone changes and prepares clean JSON rollback snapshot.', outcome: 'Stops competitor profile tampering fast.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-19', number: '19', actionType: 'negative_keyword_hygiene', title: 'Weekly Negative-Keyword Waste Sweep', category: '24/7 Revenue Guardrails', authority: 'L3_EXECUTE', authorityBadge: 'Policy-Capped ($0 Delta)', tierLabel: 'Growth', trigger: 'Weekly Google Ads search audit.', action: 'Filters DIY queries, job seekers, and out-of-territory clicks under $0 spend-delta rollback rules.', outcome: 'Stops wasted ad clicks every week.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false },
    { id: 'auto-20', number: '20', actionType: 'crew_capacity_ad_pacing_draft', title: 'Crew-Capacity Ad Pacing Watchdog', category: '24/7 Revenue Guardrails', authority: 'L2_PREPARE', authorityBadge: 'Human-Approved (L2)', tierLabel: 'Expansion / Workflow Sprint', trigger: 'Dispatch/bay schedule nears full.', action: 'Proposes shifting spend from low-ticket tune-ups toward high-margin installs or throttling.', outcome: 'Matches ad spend to open truck/chair slots.', verticals: ['all', 'hvac', 'roofing', 'auto'], hipaaSafeMode: false, featured: false },
    { id: 'auto-21', number: '21', actionType: 'closed_loop_crm_attribution_sync', title: 'Closed-Loop Read-Only CRM Sync', category: 'Attribution & Briefs', authority: 'L0_OBSERVE', authorityBadge: 'Read-Only Sync (L0)', tierLabel: 'Expansion', trigger: 'Scheduled read-only CRM export.', action: 'Ties ad clicks and Maps calls to collected revenue in Jobber/ServiceTitan/non-PHI Dentrix.', outcome: 'Proves true cost per booked job & profit.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: true },
    { id: 'auto-22', number: '22', actionType: 'monday_executive_brief', title: 'Monday Executive Brief & Ask Pimento', category: 'Attribution & Briefs', authority: 'L1_RECOMMEND', authorityBadge: 'Weekly Brief (L1)', tierLabel: 'Growth', trigger: 'Every Monday morning schedule.', action: 'Emails 2-minute summary of shipped Ledger work, 0% markup spend split, and Ask Pimento citation links.', outcome: 'Replaces 40-page agency fluff PDFs.', verticals: ['all', 'hvac', 'roofing', 'dental', 'auto'], hipaaSafeMode: true, featured: false }
  ];

  const autoGrid = $('#autoGrid');
  if (autoGrid) {
    let activeVert = 'all';
    let activeCat = 'all';
    let showAllAuto = false;
    const expandBtn = $('#autoExpandBtn');

    const renderAutos = () => {
      const filtered = CLIENT_AUTOMATIONS.filter((w) => {
        const vertOk = activeVert === 'all' || w.verticals.includes(activeVert);
        const catOk = activeCat === 'all' || w.category === activeCat;
        return vertOk && catOk;
      });
      const defaultSet = activeVert === 'all' && activeCat === 'all' && !showAllAuto;
      const list = defaultSet ? filtered.filter((w) => w.featured).slice(0, 6) : filtered;

      autoGrid.innerHTML = list.map((w) => {
        const authCls = w.authority === 'L2_PREPARE' ? 'auto-pill auto-pill--l2' : 'auto-pill';
        const hipaaBadge = w.hipaaSafeMode && activeVert === 'dental'
          ? '<span class="auto-pill auto-pill--hipaa">HIPAA Non-PHI</span>'
          : '';
        return `
          <article class="auto-card" data-workflow-id="${w.id}">
            <div class="auto-card__top">
              <span class="auto-num">#${w.number}</span>
              <div class="auto-badges">
                <span class="${authCls}">${w.authorityBadge}</span>
                ${hipaaBadge}
              </div>
            </div>
            <h4>${w.title}</h4>
            <p class="auto-card__cat">${w.category} &middot; <span class="auto-card__tier">${w.tierLabel}</span></p>
            <p class="auto-card__detail"><strong>Trigger:</strong> ${w.trigger} <strong>Action:</strong> ${w.action}</p>
            <p class="auto-card__outcome">${w.outcome}</p>
          </article>
        `;
      }).join('');

      if (expandBtn) {
        const isFiltered = activeVert !== 'all' || activeCat !== 'all';
        expandBtn.hidden = isFiltered;
        expandBtn.setAttribute('aria-expanded', String(showAllAuto));
        expandBtn.querySelector('span').textContent = showAllAuto ? 'Show flagship 6' : `Show all ${CLIENT_AUTOMATIONS.length} workflows`;
      }
    };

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
        renderAutos();
      });
    });

    expandBtn?.addEventListener('click', () => {
      showAllAuto = !showAllAuto;
      renderAutos();
    });

    renderAutos();
  }

  /* ---------- Tier 3 #12: Progressive WebMCP Tool Registration ---------- */
  const webMcpTools = [
    {
      name: 'pimento_get_offer_pricing',
      description: 'Return Pimento Works locked offer ladder, Foundation Sprint pricing, Workflow Automation Sprint add-on, retainer ranges, and zero-markup media spend policy.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => ({
        currency: 'USD',
        mediaSpendPolicy: 'Paid directly by client to Google/Meta with 0% agency markup.',
        ownershipPolicy: 'Client owns 100% of domain, website, GA4, GBP, ad accounts, and Layer B workflow blueprints.',
        tiers: [
          { name: 'Free Checkup Studio', price: '$0', term: 'One-time diagnostic wedge' },
          { name: 'Foundation Sprint', price: '$2,500-$4,500', term: 'One-time (30 days)' },
          { name: 'Growth', price: '$2,500-$4,500/mo (default $3,000/mo)', term: '1 location, 90d start then month-to-month' },
          { name: 'Workflow Automation Sprint', price: '$2,500-$4,500', term: 'Optional 3-week Growth add-on for custom CRM & L2 workflows' },
          { name: 'Expansion', price: '$5,000-$8,500+/mo', term: '2-5 locations, includes all 22 Layer A+B workflows' },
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
        const avgJobValue = Math.max(0, Number(args.avgJobValue ?? 750));
        const monthlyOpportunities = Math.max(0, Number(args.monthlyOpportunities ?? 28));
        const closeRatePct = Math.min(100, Math.max(0, Number(args.closeRatePct ?? 35)));
        const captureRatePct = Math.min(100, Math.max(0, Number(args.captureRatePct ?? 45)));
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
          'Layer B: CRM-Native & Human-Approved (L2) Client Operational Workflows (22 catalog workflows)'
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
      description: 'Return the 22 safe Layer A + Layer B operational client workflows and 5 hard-excluded Layer C consumer bot boundaries.',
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
})();
