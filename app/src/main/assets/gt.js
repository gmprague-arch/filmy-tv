'use strict';
/* Údaje z gaytitulky.info: čte si je jen tato televize a zůstávají jen v ní (pro osobní potřebu). */
const GT_SITE = 'https://www.gaytitulky.info';
const GT_PAUSE = 5000; // jedna stránka za 5 s, ať web nezatěžujeme
const gt = { items: {}, page: 1, done: 0, busy: false };
const GT_VERSION = 2;
try {
  const saved = JSON.parse(localStorage.getItem('gt') || '{}');
  if (saved.v === GT_VERSION) Object.assign(gt, saved, { busy: false });
} catch (e) {}

function gtParse(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = [];
  for (const a of doc.querySelectorAll('a[href*="/oblibene-filmy/"]')) {
    const m = a.textContent.trim().match(/^(.*)\((\d{4})\)$/);
    if (!m) continue;
    let box = a.parentElement;
    while (box && !box.querySelector('a[href*="/tag/mira/"], a[href*="/tag/dabing/"]')) box = box.parentElement;
    if (!box) continue;
    const slugs = new Set([...box.querySelectorAll('a[href*="/oblibene-filmy/"]:not([href*="/tag/"])')]
      .map((x) => x.getAttribute('href').split('#')[0]));
    if (slugs.size !== 1) continue; // blok s více filmy: raději nic než cizí údaje
    const tags = (kind) => [...box.querySelectorAll(`a[href*="/tag/${kind}/"]`)].map((x) => x.textContent.trim()).filter(Boolean);
    const name = m[1].trim();
    const rating = box.querySelector('[title="Hodnocení uživatele"]');
    const score = (rating ? rating.textContent : '').match(/(\d+[.,]\d)\s*\((\d+)\)/);
    // plakát je v jiném sloupci než popis a načítá se až dodatečně (data-jr-src)
    const href = a.getAttribute('href');
    const img = [...doc.querySelectorAll('a img')].find((x) => x.closest('a').getAttribute('href') === href);
    const raw = img ? img.getAttribute('data-jr-src') || img.getAttribute('data-src') || img.getAttribute('src') || '' : '';
    const src = raw && !raw.startsWith('data:') ? new URL(raw, GT_SITE).href : '';
    const gay = (tags('mira')[0] || '').match(/\d+/);
    out.push({
      link: a.getAttribute('href'), name, year: +m[2],
      rating: score && +score[2] ? Math.round(parseFloat(score[1].replace(',', '.')) * 10) : 0,
      votes: score ? +score[2] : 0, gay: gay ? +gay[0] : 0,
      loc: tags('dabing'), genres: tags('filmzanr'), themes: tags('filmovetema'),
      img: src.startsWith(GT_SITE + '/') ? src : '',
    });
  }
  return out;
}

const gtKey = (title) => String(title || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
let gtIndex = null;
function gtFind(x) {
  if (!gtIndex) {
    gtIndex = {};
    for (const g of Object.values(gt.items)) for (const n of g.name.split(' / ')) (gtIndex[gtKey(n)] = gtIndex[gtKey(n)] || []).push(g);
  }
  for (const n of [x.o, x.en, x.cs]) {
    const hit = (gtIndex[gtKey(n)] || []).find((g) => Math.abs(g.year - x.year) <= 1);
    if (gtKey(n) && hit) return hit;
  }
  return null;
}

function gtSave() { try { localStorage.setItem('gt', JSON.stringify({ v: GT_VERSION, items: gt.items, page: gt.page, done: gt.done })); } catch (e) {} }
function gtStart() {
  if (!window.Native || gt.busy) return;
  if (gt.done && Date.now() - gt.done < 30 * 86400000) return;
  gt.busy = true; gt.done = 0;
  window.Native.fetchPage(gt.page);
}
window.gtPage = function (page, html) {
  const found = html ? gtParse(html) : [];
  for (const g of found) gt.items[g.link] = g;
  gtIndex = null;
  if (html && !found.length && page > 1) { gt.done = Date.now(); gt.page = 1; gt.busy = false; }
  else if (!html || !found.length) { gt.busy = false; if (window.gtError) window.gtError(html ? 'format' : 'network'); }
  else { gt.page = page + 1; setTimeout(() => window.Native.fetchPage(gt.page), GT_PAUSE); }
  gtSave();
  if (window.gtChanged) window.gtChanged(page);
};
