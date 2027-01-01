'use strict';
const native = window.Native || null;
// webová verze leží na stejném webu ve složce web/, data bere o úroveň výš
const BASE = window.DATA_BASE || (native ? 'https://gmprague-arch.github.io/filmy-tv/' : '../');
const MAIN = [['Vše','rainbow','#ffffff'],['Romantika','heart','#ff7ba9'],['Komedie','smile','#ffd75e'],['Drama','mask','#c9a6ff'],['Dospívání','star','#8be08b'],['Coming out','wand','#6fd3ff'],['Medvědi','cat','#d9a066'],['České','flag','#ff8f8f']];
const MORE = [['Thriller','eye','#cfd6ea'],['Dobrodružný','compass','#ffb86b'],['Dokumentární','camera','#9fd8c8'],['Drama','mask','#c9a6ff'],['Fantasy','wand','#f0a6ff'],['Historický','column','#d9c29a'],['Horor','ghost','#cfd6ea'],['Hudební','note','#7fe0e8'],['Katastrofický','wave','#6fb6ff'],['Krimi','search','#ff9d9d'],['Muzikál','mic','#ffa8d8'],['Mysteriózní','question','#a9b4ff'],['Pohádka','crown','#ffd75e'],['Psychologický','spiral','#b8e986'],['Rodinný','home','#ffc28a'],['Sportovní','cup','#ffe27a'],['Válečný','shield','#b7c98f'],['Western','star','#e8b070'],['Životopisný','person','#a8d0ff'],['Krátkometrážní','timer','#8fe3b0']];
const find = (n) => MAIN.concat(MORE).find((m) => m[0] === n) || [n, 'film', '#8fd0ff'];
const NOW = new Date().getFullYear();
const state = { lang: load('lang', 'cs'), screen: 'home', type: 'movie', cat: 'Vše', era: 'new', year: String(NOW), item: null, count: 18, back: [] };
const cache = {};
let list = null, failed = false, update = null, visible = [];

function load(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
const li = () => (state.lang === 'en' ? 1 : 0);
const tr = (k) => UI[k][li()];
const nm = (n) => (NAMES[n] ? NAMES[n][li()] : n);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = (n) => n.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(' ').join('-');
const icon = (c, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${c[2]}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${I[c[1]]}"/></svg>`;
const poster = (x, w) => (x.poster ? `<img loading="lazy" alt="" src="${x.gt ? '' : (window.POSTER_BASE || 'https://image.tmdb.org/t/p/') + w}${esc(x.poster)}">` : '');
const site = (x) => x.gt || gtFind(x);
const heart = '<i>♥</i> ';
const pct = (x) => (x.rating ? `<span class="pct">${heart}${x.rating} %</span>` : '');
const subs = (x) => { const g = site(x); return g && g.loc.some((l) => /^Česk/.test(l)) ? `<span class="cz">${li() ? 'Czech' : 'CZ'} ${g.loc.includes('České titulky') ? (li() ? 'subtitles' : 'titulky') : g.loc.includes('Český dabing') ? (li() ? 'dubbing' : 'dabing') : (li() ? 'film' : 'film')}</span>` : ''; };
const title = (x) => (li() ? x.en : x.cs);
const FLAGS = [
  '<svg width="56" height="38" viewBox="0 0 60 40"><rect width="60" height="20" fill="#fff"/><rect y="20" width="60" height="20" fill="#d7141a"/><path d="M0 0L30 20L0 40Z" fill="#11457e"/></svg>',
  '<svg width="56" height="38" viewBox="0 0 60 40"><rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" stroke-width="3"/><path d="M30 0V40M0 20H60" stroke="#fff" stroke-width="14"/><path d="M30 0V40M0 20H60" stroke="#c8102e" stroke-width="8"/></svg>'];
const btn = (act, arg, cls, html, id) => `<button class="${cls}" data-act="${act}" data-arg="${esc(arg)}" data-id="${esc(id || act + ':' + arg)}">${html}</button>`;

const GT_CATS = { Romantika: 'Romantický', Komedie: 'Komedie', Drama: 'Drama', 'Coming out': 'Coming out', Thriller: 'Thriller', 'Medvědi': 'Medvědi', 'Dokumentární': 'Dokument', 'Životopisný': 'Biografie', 'Historický': 'Historický', 'Sci-Fi': 'Sci-Fi', Horor: 'Horor', Krimi: 'Krimi', 'Hudební': 'Hudební / Muzikál', 'Animovaný': 'Animovaný / Manga' };
function gtList() {
  return Object.values(gt.items).filter((g) => {
    if (state.cat === 'Vše') return true;
    if (state.cat === 'České') return g.loc.includes('Český film');
    if (state.cat === 'Dospívání') return g.themes.includes('Škola');
    if (state.cat === 'Medvědi' && g.themes.includes('Škola')) return false;
    const want = GT_CATS[state.cat];
    return !!want && (g.genres.includes(want) || g.themes.includes(want));
  }).map((g) => ({ gt: g, imdb: 'gt:' + g.link, cs: g.name, en: g.name, year: g.year, rating: g.rating, votes: g.votes, poster: g.img }))
    .sort((a, b) => (b.rating * b.votes + 650) / (b.votes + 10) - (a.rating * a.votes + 650) / (a.votes + 10) || b.year - a.year);
}

function fetchList() {
  if (state.type === 'gt') { list = gtList(); failed = false; return; }
  const path = `data/${state.type}/${slug(state.cat)}.json`;
  list = cache[path] || null; failed = false;
  if (list) return;
  fetch(BASE + path).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { cache[path] = d; fetchList(); render(); })
    .catch(() => { failed = true; render(); });
}

function filtered() {
  if (!list) return [];
  const y = state.year;
  if (state.screen === 'category') return list.filter((x) => y === 'all' || (y === 'old' ? x.year < 2015 : y === 'mid' ? x.year >= 2015 && x.year <= 2019 : x.year === +y)).slice(0, 10);
  if (state.cat === 'České') return list.filter((x) => (state.era === 'old' ? x.year < 2020 : x.year >= 2020));
  return list;
}

const card = (x, i) => btn('open', i, 'card g', `${poster(x, 'w342')}<span class="tag"><span class="no">${i + 1}</span><span class="name">${esc(title(x))}</span></span>${subs(x)}${pct(x)}`, x.imdb);
const message = () => `<div class="msg">${failed ? (li() ? 'Data could not be loaded. Check the internet connection.' : 'Data se nepodařilo načíst. Zkontrolujte internet.') + '<br><br>' + btn('retry', '', 'g pill', li() ? 'Try again' : 'Zkusit znovu') : !list ? (li() ? 'Loading…' : 'Načítám…') : (state.type === 'gt' && gt.busy ? (li() ? 'Reading gaytitulky…' : 'Načítám z gaytitulky…') : li() ? 'Nothing here yet.' : 'Tady zatím nic není.')}</div>`;
const flagButton = () => btn('lang', '', 'g flag', FLAGS[li()]);
const clock = () => new Date().toLocaleTimeString(li() ? 'en-GB' : 'cs-CZ', { hour: '2-digit', minute: '2-digit' });

const screens = {
  home() {
    visible = filtered();
    const today = new Date().toLocaleDateString(li() ? 'en-GB' : 'cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' });
    const types = [['movie', tr('films')], ['tv', tr('series')], ['short', li() ? 'Shorts' : 'Krátké'], ['gt', 'Gaytitulky']].filter((t) => native || t[0] !== 'gt').map((t) => btn('type', t[0], 'g type' + (state.type === t[0] ? ' on' : ''), t[1])).join('');
    const cats = MAIN.map((c) => btn('cat', c[0], 'g cat' + (state.cat === c[0] ? ' on' : ''), icon(c, 32) + `<span>${esc(nm(c[0]))}</span>`)).join('');
    const eras = state.cat === 'České' ? btn('era', 'new', 'g pill' + (state.era === 'new' ? ' on' : ''), (li() ? 'Since 2020' : 'Od roku 2020')) + btn('era', 'old', 'g pill' + (state.era === 'old' ? ' on' : ''), tr('older')) : '';
    const up = update ? btn('update', '', 'g pill on', (li() ? 'New update ' : 'Nová aktualizace ') + esc(update.name)) : '';
    return `<div class="row">${PRIDE_FLAG}<div class="clock" id="clock">${clock()}</div>${types}<div class="push"></div><div class="date">${today}</div>${flagButton()}</div>
<div class="cats">${cats}${btn('all', '', 'g cat', tr('allC'))}</div>
<div class="row"><h2 style="font-size:46px">${heart}${tr('best')} · ${esc(nm(state.cat))}</h2>${state.type === 'gt' && gt.busy ? `<span class="date">${Object.keys(gt.items).length} ${li() ? 'titles' : 'titulů'}…</span>` : ''}<div class="push"></div>${up}${eras}${btn('year', '', 'g pill', tr('year'))}</div>
<div class="scroll">${visible.length ? `<div class="grid" id="grid">${visible.slice(0, state.count).map(card).join('')}</div>
<p class="foot" style="padding-top:30px">Data a plakáty: TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.${native ? ' · v' + esc(native.versionName()) : ''}</p>` : message()}</div>`;
  },
  category() {
    visible = filtered();
    const years = [];
    for (let y = NOW; y >= 2020; y--) years.push([String(y), String(y)]);
    years.push(['mid', '2015–2019']);
    years.push(['old', tr('older')]);
    years.push(['all', tr('allY')]);
    const c = find(state.cat);
    return `<div class="row">${btn('back', '', 'g pill', tr('back'))}${icon(c, 54)}<h1 style="font-size:56px">${esc(nm(state.cat))} · top 10</h1><div class="push"></div>${flagButton()}</div>
<div class="row" style="gap:14px">${years.map((y) => btn('setyear', y[0], 'g pill' + (state.year === y[0] ? ' on' : ''), y[1])).join('')}</div>
<div class="scroll">${visible.length ? `<div class="grid">${visible.map(card).join('')}</div>` : message()}</div>`;
  },
  detail() {
    const x = state.item;
    const len = [];
    if (state.type === 'tv' && x.seasons) len.push(`${x.seasons} ${li() ? (x.seasons === 1 ? 'season' : 'seasons') : (x.seasons === 1 ? 'řada' : x.seasons < 5 ? 'řady' : 'řad')}`);
    if (x.minutes) len.push(x.minutes >= 60 ? `${Math.floor(x.minutes / 60)} h ${x.minutes % 60} min` : `${x.minutes} min`);
    const first = (li() ? x.plotEn : x.plotCs) || x.plotEn || x.plotCs || (li() ? 'No description.' : 'Popisek zatím chybí.');
    const other = x.gt ? '' : li() ? x.plotCs : (x.plotCs ? x.plotEn : '');
    const g = site(x);
    const info = g ? `<div class="g box"><h2>gaytitulky.info</h2><p>${[g.loc.join(', '), g.gay ? (li() ? 'Gay content ' : 'Míra gay obsahu ') + g.gay + ' %' : '', g.votes ? (li() ? 'Rating ' : 'Hodnocení ') + g.rating + ' % (' + g.votes + ')' : '', g.genres.concat(g.themes).join(', ')].filter(Boolean).map(esc).join('<br>')}</p></div>` : '';
    return `<div class="row">${btn('back', '', 'g pill', tr('back'))}<div class="push"></div>${flagButton()}</div>
<div class="detail"><div class="big g">${poster(x, 'w780')}${pct(x)}</div>
<div class="info"><div><h1>${esc(title(x))}</h1><div class="meta">${esc(nm(state.cat))} · ${x.year}${len.length ? ` · ${tr('length')}: <b>${len.join(' · ')}</b>` : ''}</div></div>
${x.gt ? '' : `<div class="g box"><p>${esc(first)}</p></div>`}
${other ? `<div class="g box second"><h2>${li() ? 'Česky' : 'English'}</h2><p>${esc(other)}</p></div>` : ''}
${info}
${btn('stremio', '', 'g open', x.gt ? (li() ? 'Search in Stremio' : 'Hledat ve Stremiu') : tr('open'))}</div></div>`;
  },
  all() {
    return `<div class="row">${btn('back', '', 'g pill', tr('back'))}<h1 style="font-size:46px">${tr('allC')}</h1></div>
<div class="all">${names.map(find).map((c) => btn('pick', c[0], 'g cat', icon(c, 46) + `<span>${esc(nm(c[0]))}</span>`)).join('')}</div>`;
  },
};

function render(focusId) {
  const app = document.getElementById('app');
  const active = focusId || (document.activeElement && document.activeElement.dataset.id);
  const old = app.querySelector('.scroll');
  const top = old ? old.scrollTop : 0;
  app.innerHTML = screens[state.screen]();
  const scroll = app.querySelector('.scroll');
  if (scroll) scroll.scrollTop = top;
  const target = (active && app.querySelector(`[data-id="${CSS.escape(active)}"]`)) || app.querySelector('.card, .open, .cat.on, button');
  if (target) target.focus({ preventScroll: true });
}

function more() {
  const grid = document.getElementById('grid');
  if (!grid || state.screen !== 'home' || state.count >= visible.length) return;
  const from = state.count;
  state.count += 18;
  grid.insertAdjacentHTML('beforeend', visible.slice(from, state.count).map((x, i) => card(x, from + i)).join(''));
}

function go(screen) { state.back.push({ screen: state.screen, focus: document.activeElement.dataset.id, count: state.count }); state.screen = screen; }
window.goBack = function () {
  const prev = state.back.pop();
  if (!prev) return false;
  state.screen = prev.screen; state.count = prev.count;
  if (state.screen !== 'detail') fetchList();
  render(prev.focus);
  return true;
};
window.toast = function (text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.hidden = !text;
  clearTimeout(t.timer);
  t.timer = setTimeout(() => { t.hidden = true; }, 8000);
};

const actions = {
  type(v) { state.type = v; state.cat = 'Vše'; state.count = 18; fetchList(); },
  cat(v) { state.cat = v; state.count = 18; state.era = 'new'; fetchList(); },
  pick(v) { state.cat = v; state.count = 18; state.era = 'new'; state.year = 'all'; fetchList(); go('category'); },
  era(v) { state.era = v; state.count = 18; },
  year() { state.year = String(NOW); go('category'); },
  setyear(v) { state.year = v; },
  all() { go('all'); },
  open(i) { state.item = visible[+i]; go('detail'); },
  lang() { state.lang = li() ? 'cs' : 'en'; save('lang', state.lang); },
  retry() { fetchList(); },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'back') return void window.goBack();
  if (act === 'update') { if (native) native.install(BASE + update.apk, update.sha256); return; }
  if (act === 'stremio') {
    const x = state.item;
    const url = x.gt ? `stremio:///search?search=${encodeURIComponent(x.gt.name.split(' / ').pop())}` : state.type === 'tv' ? `stremio:///detail/series/${x.imdb}` : `stremio:///detail/movie/${x.imdb}/${x.imdb}`;
    if (native) native.open(url);
    else window.open(url.replace('stremio:///', 'https://web.stremio.com/#/'), '_blank', 'noopener');
    return;
  }
  actions[act](b.dataset.arg);
  render(act === 'open' ? 'stremio:' : act === 'all' || act === 'pick' || act === 'year' ? null : b.dataset.id);
});

/* ovládání šipkami na ovladači: nejbližší tlačítko v daném směru */
document.addEventListener('keydown', (e) => {
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!dir) return;
  e.preventDefault();
  const current = document.activeElement;
  if (!current || current.tagName !== 'BUTTON') { const b = document.querySelector('button'); if (b) b.focus(); return; }
  if (dir[1] > 0 && current.classList.contains('card')) more();
  const a = current.getBoundingClientRect();
  let best = null, score = Infinity;
  for (const b of document.querySelectorAll('button')) {
    if (b === current) continue;
    const r = b.getBoundingClientRect();
    const dx = r.x + r.width / 2 - a.x - a.width / 2, dy = r.y + r.height / 2 - a.y - a.height / 2;
    const along = dx * dir[0] + dy * dir[1];
    if (along <= 0) continue;
    if (dir[0] && Math.abs(dy) > a.height / 2) continue;
    if (dir[1] && (r.top + r.height / 2 - (a.top + a.height / 2)) * dir[1] < a.height / 3) continue;
    const s = along + Math.abs(dir[0] ? dy : dx) * (dir[0] ? 3 : 0.3);
    if (s < score) { score = s; best = b; }
  }
  if (best) {
    best.focus({ preventScroll: true });
    if (best.classList.contains('card')) best.scrollIntoView({ block: 'nearest' });
    else { const s = document.querySelector('.scroll'); if (s && !s.contains(best)) s.scrollTop = 0; }
  }
});

function checkUpdate() {
  if (!native) return;
  fetch(BASE + 'app/version.json', { cache: 'no-store' }).then((r) => r.json()).then((v) => {
    if (v.code > native.versionCode()) { update = v; if (state.screen === 'home') render(); }
  }).catch(() => {});
}

window.gtChanged = () => {
  if (state.type !== 'gt' || state.screen !== 'home') return;
  if (!list || !list.length || !gt.busy) { fetchList(); render(); } // jinak seznam pod rukama nepřeskládávat
};
window.gtError = (why) => window.toast(why === 'format' ? 'Gaytitulky: stránku se nepodařilo přečíst.' : 'Gaytitulky se teď nepodařilo načíst.');
const PRIDE_FLAG = '<svg class="pride" width="150" height="100" viewBox="0 0 150 100">' + ['#e40303','#ff8c00','#ffed00','#00a03c','#2f6bff','#8a12a8'].map((c, i) => `<rect y="${i * 100 / 6}" width="150" height="17" fill="${c}"/>`).join('') + [[72,'#000'],[60,'#784f17'],[48,'#5bcefa'],[36,'#f5a9b8'],[24,'#fff']].map(([w, c]) => w >= 50 ? `<path d="M0 0H${w - 50}L${w} 50L${w - 50} 100H0Z" fill="${c}"/>` : `<path d="M0 ${50 - w}L${w} 50L0 ${50 + w}Z" fill="${c}"/>`).join('') + '</svg>';
gtStart();
if (!native) {
  const fit = () => { document.body.style.zoom = Math.min(1, innerWidth / 1920, innerHeight / 1080); };
  document.documentElement.style.background = '#0d0a1a';
  document.body.style.margin = '0 auto';
  addEventListener('resize', fit); fit();
}
setInterval(() => { const c = document.getElementById('clock'); if (c) c.textContent = clock(); }, 10000);
fetchList();
render();
checkUpdate();
