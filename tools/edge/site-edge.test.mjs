import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleSiteRequest, prefersMarkdown, isPrivatePath } from './site-edge.mjs';

const html = (body = '<!doctype html><title>x</title>', status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

const assets = {
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname.endsWith('.md')) return new Response(`# twin of ${pathname}\n`, { headers: { 'Content-Type': 'application/octet-stream' } });
    return new Response('not found', { status: 404 });
  }
};

const run = (url, { accept, method = 'GET', next = () => Promise.resolve(html()) } = {}) =>
  handleSiteRequest(new Request(url, { method, headers: accept ? { Accept: accept } : {} }), next, { ASSETS: assets });

describe('site edge: hosts', () => {
  it('301s www to the apex, keeping path and query', async () => {
    const res = await run('https://www.pimentoworks.com/about/?utm_source=x');
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('Location'), 'https://pimentoworks.com/about/?utm_source=x');
  });

  it('upgrades http to https on production', async () => {
    const res = await run('http://pimentoworks.com/fieldnotes/');
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('Location'), 'https://pimentoworks.com/fieldnotes/');
  });

  it('serves Disallow: / and noindex on non-production hosts', async () => {
    for (const host of ['pimentoworks.pages.dev', 'feature-x.pimentoworks.pages.dev', 'pimento-studio-edge.christiangregory.workers.dev']) {
      const robots = await run(`https://${host}/robots.txt`);
      assert.match(await robots.text(), /User-agent: \*\nDisallow: \//);
      const page = await run(`https://${host}/`);
      assert.equal(page.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    }
  });

  it('lets production robots.txt and public pages through without noindex', async () => {
    for (const method of ['GET', 'HEAD']) {
      for (const accept of ['text/html', 'text/markdown']) {
        const page = await run('https://pimentoworks.com/', { method, accept });
        assert.equal(page.status, 200);
        assert.equal(page.headers.get('X-Robots-Tag'), null);
        assert.equal(page.headers.get('Link'), '<https://pimentoworks.com/>; rel="canonical", </manifest.discovery.json>; rel="describedby"; type="application/json"');
        assert.match(page.headers.get('Vary'), /Accept/);
      }
    }
    const robots = await run('https://pimentoworks.com/robots.txt', { next: () => Promise.resolve(new Response('User-agent: *\nAllow: /\n')) });
    assert.match(await robots.text(), /Allow: \//);
  });
});

describe('site edge: private surfaces', () => {
  it('marks every private path noindex and never caches its HTML', async () => {
    for (const p of ['/studio/?token=abc', '/studio-preview/', '/growth-room/', '/callback-desk/', '/growth-room-preview/', '/ops/', '/pipeline/']) {
      const res = await run(`https://pimentoworks.com${p}`);
      assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow', p);
      assert.equal(res.headers.get('Cache-Control'), 'private, no-store', p);
      assert.equal(res.headers.get('Link'), null, p);
    }
    assert.equal(isPrivatePath('/studio'), true);
    assert.equal(isPrivatePath('/fieldnotes/'), false);
  });
});

describe('site edge: canonical paths', () => {
  it('adds the trailing slash and drops index.html with a 301', async () => {
    let res = await run('https://pimentoworks.com/about');
    assert.equal(res.headers.get('Location'), 'https://pimentoworks.com/about/');
    res = await run('https://pimentoworks.com/automations/index.html');
    assert.equal(res.headers.get('Location'), 'https://pimentoworks.com/automations/');
    res = await run('https://pimentoworks.com/index.html');
    assert.equal(res.headers.get('Location'), 'https://pimentoworks.com/');
  });

  it('keeps the real 404 status for missing pages', async () => {
    const res = await run('https://pimentoworks.com/nope/', { next: () => Promise.resolve(html('missing', 404)) });
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('Link'), null);
  });
});

describe('site edge: Markdown for agents', () => {
  it('answers Accept: text/markdown with the route twin, canonical and Vary', async () => {
    const res = await run('https://pimentoworks.com/automations/', { accept: 'text/markdown' });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
    assert.equal(res.headers.get('Link'), '<https://pimentoworks.com/automations/>; rel="canonical"');
    assert.match(res.headers.get('Vary'), /Accept/);
    assert.equal(await res.text(), '# twin of /automations/index.md\n');
  });

  it('serves HTML to browsers that prefer it', async () => {
    const res = await run('https://pimentoworks.com/', { accept: 'text/html,application/xhtml+xml,text/markdown;q=0.5,*/*;q=0.8' });
    assert.match(res.headers.get('Content-Type'), /text\/html/);
  });

  it('labels direct .md requests as Markdown with the HTML page as canonical', async () => {
    const res = await run('https://pimentoworks.com/about/index.md', { next: () => Promise.resolve(new Response('# about\n')) });
    assert.equal(res.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
    assert.equal(res.headers.get('Link'), '<https://pimentoworks.com/about/>; rel="canonical"');
  });

  it('parses quality values', () => {
    assert.equal(prefersMarkdown('text/markdown'), true);
    assert.equal(prefersMarkdown('text/markdown, text/html;q=0.9'), true);
    assert.equal(prefersMarkdown('text/html, text/markdown;q=0.1'), false);
    assert.equal(prefersMarkdown('*/*'), false);
    assert.equal(prefersMarkdown(undefined), false);
  });
});
