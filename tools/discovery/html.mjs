// Small, dependency-free HTML helpers for the discovery build: entity decoding,
// visible-text extraction and HTML-to-Markdown for the route twins.

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', rarr: '->', larr: '<-',
  rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', hellip: '...', ndash: '-', mdash: ' - ', times: 'x',
  copy: '(c)', reg: '(R)', trade: '(TM)', deg: ' degrees', bull: '-', check: 'check', darr: 'v', uarr: '^',
  le: '<=', ge: '>=', minus: '-', plus: '+', frac12: '1/2', eacute: 'é', ntilde: 'ñ', iexcl: '¡', iquest: '¿'
};

export function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => codepointText(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => codepointText(parseInt(n, 16)))
    .replace(/&([a-z][a-z0-9]*);/gi, (m, name) => (name in NAMED ? NAMED[name] : m));
}

function codepointText(cp) {
  if (cp === 0x2014) return ' - '; // never emit an em dash
  if (cp === 0x2013) return '-';
  if (cp === 0x2019 || cp === 0x2018) return "'";
  if (cp === 0x201c || cp === 0x201d) return '"';
  return String.fromCodePoint(cp);
}

export function stripTags(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

const VOID = new Set(['br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'wbr', 'area', 'col', 'embed', 'param', 'track']);
const SKIP = new Set([
  'script', 'style', 'svg', 'template', 'noscript', 'dialog', 'form', 'button', 'select', 'textarea',
  'iframe', 'canvas', 'video', 'audio', 'nav', 'header', 'footer', 'label', 'output', 'datalist', 'option'
]);
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'aside', 'main', 'ul', 'ol', 'table', 'thead', 'tbody', 'tr',
  'blockquote', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li'
]);

function attr(attrs, name) {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null;
}

function hasBoolAttr(attrs, name) {
  return new RegExp(`(?:^|\\s)${name}(?:\\s|=|$)`, 'i').test(attrs);
}

/**
 * Convert the visible content of an HTML fragment to clean Markdown.
 * Skips scripts, interactive controls, navigation, hidden and aria-hidden nodes.
 * `linkFor(href)` may return an absolute URL to keep a link, or null to keep text only.
 */
export function htmlToMarkdown(html, { linkFor = () => null } = {}) {
  const tokens = html.match(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g) || [];
  const stack = []; // { name, skip }
  let skipDepth = 0;
  let out = '';
  const linkStack = [];

  const emit = (s) => {
    if (!skipDepth) out += s;
  };

  for (const tok of tokens) {
    if (tok.startsWith('<!--')) continue;
    const m = tok.match(/^<(\/?)([a-zA-Z][\w-]*)([^>]*)>$/);
    if (!m) {
      emit(decodeEntities(tok).replace(/\s+/g, ' '));
      continue;
    }
    const [, closing, rawName, attrs] = m;
    const name = rawName.toLowerCase();

    if (closing) {
      // Pop to the matching open tag.
      let idx = stack.length - 1;
      while (idx >= 0 && stack[idx].name !== name) idx--;
      if (idx < 0) continue;
      while (stack.length > idx) {
        const top = stack.pop();
        if (top.skip) skipDepth--;
        else if (!skipDepth) closeTag(top.name);
      }
      continue;
    }

    if (VOID.has(name) || attrs.trim().endsWith('/')) {
      if (name === 'br') emit(stack.some((t) => /^h[1-6]$/.test(t.name)) ? ' ' : '\n');
      continue;
    }

    // Keep evidence-label buttons (for example the "Demo Data" chip) so twins stay honestly labeled.
    const keepLabel = name === 'button' && /popovertarget=/i.test(attrs) && !/popovertargetaction/i.test(attrs) && /demo/i.test(attrs);
    const skip =
      (SKIP.has(name) && !keepLabel) ||
      attr(attrs, 'aria-hidden') === 'true' ||
      hasBoolAttr(attrs, 'hidden') ||
      /(?:^|\s)class\s*=\s*"[^"]*\b(sr-only|visually-hidden)\b/.test(attrs);
    stack.push({ name, skip });
    if (skip) {
      skipDepth++;
      continue;
    }
    if (skipDepth) continue;
    openTag(name, attrs);
  }

  function openTag(name, attrs) {
    if (/^h[1-6]$/.test(name)) out += `\n\n${'#'.repeat(Number(name[1]))} `;
    else if (name === 'li') out += '\n- ';
    else if (name === 'tr') out += '\n- ';
    else if (name === 'td' || name === 'th') out += ' | ';
    else if (name === 'summary') out += '\n\n### ';
    else if (name === 'strong' || name === 'b') out += '**';
    else if (name === 'em' || name === 'i') out += '*';
    else if (name === 'code') out += '`';
    else if (name === 'button') out += ' (';
    else if (name === 'a') {
      const href = attr(attrs, 'href');
      const url = href ? linkFor(href) : null;
      linkStack.push(url);
      if (url) out += '[';
    } else if (BLOCK.has(name)) out += '\n\n';
  }

  function closeTag(name) {
    if (name === 'strong' || name === 'b') out += '**';
    else if (name === 'em' || name === 'i') out += '*';
    else if (name === 'code') out += '`';
    else if (name === 'button') out += ') ';
    else if (name === 'a') {
      const url = linkStack.pop();
      if (url) out += `](${url})`;
    } else if (/^h[1-6]$/.test(name) || BLOCK.has(name)) out += '\n\n';
  }

  return tidyMarkdown(out);
}

export function tidyMarkdown(md) {
  return md
    .split('\n')
    .map((l) =>
      l
        .replace(/[ \t]+/g, ' ')
        .replace(/\*\*\s*\*\*/g, '')
        .replace(/(?<!\*)\*\s*\*(?!\*)/g, '')
        .replace(/\[\s*\]\([^)]*\)/g, '')
        .replace(/\[\s+/g, '[')
        .replace(/\s+\]\(/g, '](')
        .replace(/\(\s+/g, '(')
        .replace(/\s+\)/g, ')')
        .replace(/^- \| /, '- ')
        .replace(/ \| \| /g, ' | ')
        .replace(/\*\*\s+([^*]+?)\s+\*\*/g, '**$1**')
        .trim()
    )
    .filter((l, i, arr) => !(l === '-' || l === '#' || /^#+$/.test(l)))
    .join('\n')
    .replace(/^(#+ )\s+/gm, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
}

export function extractBetween(html, startTag, endTag) {
  const a = html.indexOf(startTag);
  if (a < 0) return null;
  const b = html.indexOf(endTag, a + startTag.length);
  if (b < 0) return null;
  return html.slice(a + startTag.length, b);
}

export function replaceBetween(html, startMarker, endMarker, inner) {
  const a = html.indexOf(startMarker);
  const b = html.indexOf(endMarker);
  if (a < 0 || b < 0 || b < a) throw new Error(`Markers not found: ${startMarker}`);
  return html.slice(0, a + startMarker.length) + inner + html.slice(b);
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function escapeXml(s) {
  return escapeHtml(s).replace(/'/g, '&apos;');
}

/** Visible FAQ pairs from <details><summary>Q</summary><p>A</p></details>. */
export function extractFaqs(html) {
  const out = [];
  const re = /<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g;
  let m;
  while ((m = re.exec(html))) {
    out.push({ q: stripTags(m[1]), a: stripTags(m[2]) });
  }
  return out;
}
