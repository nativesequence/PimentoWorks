import { SITE } from './site.config.mjs';
import { replaceBetween } from './html.mjs';

const primary = [
  ['How it works', '/#how'], ['Checkup Studio', '/studio/'], ['Automations', '/automations/'],
  ['Pricing', '/#pricing'], ['Fieldnotes', '/fieldnotes/'], ['About', '/about/']
];
const services = [
  ['Free checkup', '/#start'], ['Foundation Sprint', '/foundation-sprint/'],
  ['Quick Fix', '/quick-fix/'], ['Owner’s Growth Desk', '/owners-growth-desk/'],
  ['Safe automations', '/automations/'], ['Pricing', '/#pricing'], ['Cost calculator', '/#cost']
];
const explore = [
  ['How it works', '/#how'], ['Sample Studio', '/studio/'], ['Growth Room demo', '/growth-room/'],
  ['Fieldnotes', '/fieldnotes/'], ['About Pimento Works', '/about/'], ['FAQ', '/#faq']
];
const wordmark = `<a class="pw-wordmark" href="/" aria-label="Pimento Works home">
      <img src="/brand/mark.svg" width="32" height="32" alt="" />
      <span>pimento <b>works</b><i>.</i></span>
    </a>`;

export function renderSiteShell(html, path, newsletter = '') {
  const start = path === '/' || path === '/free-checkup/' ? '#start' : '/#start';
  const links = (items) => items.map(([label, href]) => {
    const current = href === path ? ' aria-current="page"' : '';
    const url = href === '/#start' ? start : href;
    return `<a href="${url}"${current}>${label}</a>`;
  }).join('\n          ');
  const booking = `<a href="${SITE.bookingUrl}">Book a call</a>`;
  const header = `<header class="site-header pw-header">
    <div class="pw-header-row">
      ${wordmark}
      <nav class="pw-primary" aria-label="Primary">
          ${links(primary)}
      </nav>
      <div class="pw-actions">
        <a class="pw-book" href="${SITE.bookingUrl}">Book a call</a>
        <a class="pw-checkup btn--pimento" href="${start}"${path === '/free-checkup/' ? ' data-lp-jump' : ''}>Free checkup</a>
        <details class="pw-menu">
          <summary id="menuBtn" aria-label="Site menu"><span aria-hidden="true"></span></summary>
          <nav aria-label="Mobile navigation">
          ${links([...primary, ['Foundation Sprint', '/foundation-sprint/'], ['Quick Fix', '/quick-fix/'], ['Owner’s Growth Desk', '/owners-growth-desk/']])}
          ${booking}
          </nav>
        </details>
      </div>
    </div>
  </header>`;
  const footer = `<footer class="pw-footer">
    <div class="pw-footer-inner">
      <div class="pw-footer-grid">
        <div class="pw-footer-about">
          ${wordmark}
          <p>A done-for-you local growth partner in Metro Atlanta. You own every account, from day one.</p>${newsletter ? '\n' + newsletter : ''}
        </div>
        <nav aria-label="Services"><h2>Services</h2>
          ${links(services)}
        </nav>
        <nav aria-label="Explore"><h2>Explore</h2>
          ${links(explore)}
        </nav>
        <div class="pw-contact"><h2>Get in touch</h2>
          <a href="mailto:hello@pimentoworks.com">hello@pimentoworks.com</a>
          <a href="tel:+17707505607">(770) 750-5607</a>
          <a href="${SITE.bookingUrl}">Book 30 min with the founder</a>
        </div>
      </div>
      <div class="pw-colophon"><span>&copy; 2026 Pimento Works. Made in Georgia.</span><span>English &amp; Espa&ntilde;ol</span></div>
    </div>
  </footer>`;
  for (const [name, content] of [['header', header], ['footer', footer]]) {
    html = replaceBetween(html, `<!-- shared:${name} -->`, `<!-- /shared:${name} -->`, '\n  ' + content + '\n  ');
  }
  return html;
}
