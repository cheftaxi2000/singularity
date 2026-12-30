{
const $ = s => document.querySelector(s);
const keep = { get(k, d) { try { return JSON.parse(localStorage.getItem('nw-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('nw-' + k, JSON.stringify(v)); } catch {} } };
// Builds elements with textContent only, so nothing from the data files can ever run as markup.
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || (v === false && !k.startsWith('aria-'))) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false));
  return e;
};
const link = (url, text) => /^https:\/\//.test(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text) : text;

let lang = keep.get('lang', (navigator.language || '').startsWith('de') ? 'de' : 'en');
let T = TEXT[lang], D, month, day = null, range = 'night', filter = 'all', query = '', shown = 12, asked = '', pick = 0, quiz = { at: 0, ok: 0, said: null };
let home = keep.get('home', { adults: 2, kids: 0, days: 3 }), ticks = keep.get('ticks', {});

const utc = s => new Date(s + 'T12:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const plus = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const fmt = (s, o) => new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', { timeZone: 'UTC', ...o }).format(utc(s));
const long = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' });
const num = n => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-GB').format(n);
const big = n => n >= 1e6 ? num(Math.round(n / 1e5) / 10) + (lang === 'de' ? ' Mio.' : ' million') : num(n);
const land = c => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(c); } catch { return c; } };
const monday = s => plus(s, -((utc(s).getUTCDay() + 6) % 7));
const AREAS = ['money', 'state', 'people'];

// tooltip for charts: mouse, touch and keyboard
const tip = $('#tip');
const showTip = (e, text) => { tip.textContent = text; tip.hidden = false; const r = e.currentTarget.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 6) + 'px'; };
const hover = text => ({ onmouseenter: e => showTip(e, text), onfocus: e => showTip(e, text), onclick: e => showTip(e, text), onmouseleave: () => tip.hidden = true, onblur: () => tip.hidden = true });
addEventListener('scroll', () => tip.hidden = true, { passive: true });

const item = x => h('li', {},
  h('div', {},
    h('div', { class: 'small soft' }, fmt(x.date, { day: 'numeric', month: 'short' }) + ', ' + land(x.country)),
    x.count ? [h('b', { class: 'big' }, big(x.count)), h('span', { class: 'small soft' }, T.affected)] : h('span', { class: 'small soft' }, T.unknown)),
  h('div', {},
    h('h3', {}, x.title[lang]),
    h('p', {}, x.what[lang]),
    x.todo && h('p', { class: 'tip' }, x.todo[lang]),
    h('p', { class: 'small soft' }, h('span', { class: 'tag ' + x.status }, T.status[x.status]), h('i', { class: 'dot ' + x.area }), T.area[x.area] + ' · ' + T.source + ': ',
      x.sources.map((u, i) => [i ? ', ' : '', link(u, new URL(u).hostname.replace(/^www\./, ''))]))));
const list = (rows, empty) => rows.length ? h('ul', { class: 'list' }, rows.map(item)) : h('p', { class: 'lead' }, empty);

const legend = () => h('div', { class: 'legend' }, AREAS.map(a => h('span', { title: T.areaLong[a] }, h('i', { class: 'dot ' + a }), T.area[a])));

function monthStrip() {
  const [y, m] = month.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const go = d => () => { const x = new Date(Date.UTC(y, m - 1 + d, 1)); month = iso(x).slice(0, 7); day = null; draw(); };
  const days = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  return h('section', { class: 'month' },
    h('div', { class: 'head' },
      h('div', { class: 'row' },
        h('button', { class: 'square', id: 'm-prev', 'aria-label': T.prev, disabled: month <= '2026-12', onclick: go(-1) }, '‹'),
        h('h3', {}, fmt(month + '-01', { month: 'long', year: 'numeric' })),
        h('button', { class: 'square', id: 'm-next', 'aria-label': T.next, disabled: month >= D.reports[0].date.slice(0, 7), onclick: go(1) }, '›')),
      legend()),
    h('div', { class: 'days' }, days.map(d => {
      const xs = D.incidents.filter(x => x.date === d).sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area));
      const label = long(d) + ': ' + T.hacks(xs.length);
      return h('button', { id: 'd-' + d, disabled: !xs.length, 'aria-pressed': day === d, 'aria-label': label, ...hover(label + (xs.length ? '\n' + xs.map(x => x.org).join('\n') : '')), onclick: () => { tip.hidden = true; day = day === d ? null : d; draw(); } }, xs.map(x => h('i', { class: x.area })));
    })),
    h('div', { class: 'nums', 'aria-hidden': 'true' }, days.map((d, i) => h('span', { class: i === 0 || (i + 1) % 5 === 0 ? 'k' : '' }, i + 1))),
    h('p', { class: 'small soft', style: 'margin:.8em 0 0' }, T.dots + '. ' + T.tap));
}

function affected() {
  const out = h('div', { class: 'answer', 'aria-live': 'polite' });
  const clean = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const run = () => {
    const q = clean(asked.trim()); out.replaceChildren(); if (q.length < 2) return;
    const hit = D.incidents.filter(x => clean([x.org, land(x.country), x.title.en, x.title.de].join(' ')).includes(q));
    out.append(h('p', {}, h('b', {}, hit.length ? T.amYes : T.amNo))); if (hit.length) out.append(list(hit.slice(0, 5)));
  };
  const box = h('input', { class: 'field', id: 'ask', type: 'search', placeholder: T.amPh, 'aria-label': T.am, autocomplete: 'off', oninput: e => { asked = e.target.value; run(); } });
  box.value = asked; run();
  return h('section', { class: 'band tint' }, h('h2', {}, T.am), h('p', {}, T.amText), box, out, h('p', { class: 'small' }, link('https://haveibeenpwned.com/', T.hibp)));
}

const views = {
  today() {
    const r = D.reports[0], old = Date.now() - Date.parse(r.checkedAt) > 30 * 36e5;
    const at = new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.checkedAt));
    const rows = day ? D.incidents.filter(x => x.date === day) : range === 'night' ? D.incidents.filter(x => r.new.includes(x.id) || r.updated.includes(x.id)) : D.incidents.filter(x => x.date > plus(r.date, -7));
    const tab = (k, t) => h('button', { id: 'r-' + k, 'aria-pressed': !day && range === k, onclick: () => { range = k; day = null; draw(); } }, t);
    return [
      h('section', { class: 'band night' },
        old && h('p', { class: 'stale', role: 'alert' }, T.stale),
        h('p', { class: 'when' }, h('b', {}, T.level[r.level]), ' · ' + long(r.date) + ' · ' + T.checked + ' ' + at),
        h('h1', {}, r.headline[lang]), h('p', { class: 'lead' }, r.summary[lang]), monthStrip()),
      h('section', { class: 'band do' }, h('h2', {}, T.today), h('p', {}, r.action[lang])),
      h('section', { class: 'band' }, h('div', { class: 'row' }, tab('night', T.night), tab('week', T.week), day && h('button', { 'aria-pressed': true, id: 'r-day', onclick: () => { day = null; draw(); } }, fmt(day, { day: 'numeric', month: 'long' }) + ' ×')), list(rows, day ? T.noneDay : T.none)),
      affected()];
  },

  incidents() {
    const today = D.reports[0].date, weeks = [];
    for (let w = monday(today); w >= monday('2026-12-01') && weeks.length < 12; w = plus(w, -7)) weeks.unshift(w);
    const W = weeks.map(w => { const xs = D.incidents.filter(x => monday(x.date) === w); return { w, n: xs.length, by: AREAS.map(a => xs.filter(x => x.area === a).length) }; });
    const top = Math.max(1, ...W.map(x => x.n)), [b, a] = [W.at(-3), W.at(-2)];
    const verdict = a && b ? (a.n > b.n ? T.trendUp(a.n, b.n) : a.n < b.n ? T.trendDown(a.n, b.n) : T.trendSame(a.n)) : '';
    const M = D.trend.slice(-12), mTop = Math.max(...M.map(x => x.count || 0)), first = M[0], last = M.filter(x => x.count).at(-1), mName = (s, o = 'short') => fmt(s + '-01', { month: o });
    const table = (head, rows) => h('details', {}, h('summary', {}, T.table), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, c))))))));
    const holder = h('div', {}), fill = () => { const r = D.incidents.filter(x => (filter === 'all' || x.area === filter) && (!query || [x.org, land(x.country), x.title[lang], x.what[lang]].join(' ').toLowerCase().includes(query.toLowerCase()))); holder.replaceChildren(h('p', { class: 'soft', 'aria-live': 'polite', style: 'margin:16px 0 0' }, T.hacks(r.length)), list(r.slice(0, shown), T.amNo), r.length > shown ? h('button', { id: 'more', style: 'margin-top:20px', onclick: () => { shown += 20; fill(); } }, T.more) : ''); };
    const s = h('input', { class: 'field', id: 'search', type: 'search', placeholder: T.search, 'aria-label': T.search, oninput: e => { query = e.target.value; shown = 12; fill(); } }); s.value = query; fill();
    return [
      h('section', { class: 'band' }, h('h1', {}, T.trend), h('p', { class: 'lead', style: 'font-size:20px;margin:.7em 0 1.6em' }, verdict),
        h('div', { class: 'split' },
          h('figure', { class: 'fig' }, h('figcaption', {}, h('h3', {}, T.weekly), h('p', { class: 'small soft' }, T.weeklyNote), legend()),
            h('div', { class: 'chart' }, W.map((x, i) => h('div', { tabindex: 0, 'aria-label': `${T.weekOf} ${x.w}: ${x.n}`, ...hover(`${T.weekOf} ${fmt(x.w, { day: 'numeric', month: 'short' })}: ${x.n}${i === W.length - 1 ? ' ' + T.running : ''}\n` + AREAS.map((k, j) => `${T.area[k]}: ${x.by[j]}`).join('\n')) },
              h('span', {}, x.n), x.by.map((v, j) => ({ v, k: AREAS[j] })).filter(z => z.v).map((z, j) => h('i', { class: z.k + (j ? '' : ' top'), style: `height:${z.v / top * 80}%` }))))),
            h('div', { class: 'xs' }, W.map(x => h('span', {}, fmt(x.w, { day: 'numeric', month: 'short' })))),
            table([T.weekOf, ...AREAS.map(k => T.area[k]), T.total], W.map(x => [fmt(x.w, { day: 'numeric', month: 'short' }), ...x.by, x.n]))),
          h('figure', { class: 'fig' }, h('figcaption', {}, h('h3', {}, T.world), h('p', { class: 'small soft' }, T.worldNote), h('p', { class: 'small' }, first.month.endsWith('-01') && first.count ? T.worldUp(num(first.count), num(last.count), mName(last.month, 'long')) : '')),
            h('div', { class: 'chart', style: 'gap:clamp(3px,1vw,12px)' }, M.map(x => h('div', { tabindex: 0, 'aria-label': `${mName(x.month, 'long')}: ${x.count ?? T.noFig}`, ...hover(`${mName(x.month, 'long')}: ${x.count ? num(x.count) : T.noFig}`) }, x === last && h('span', {}, num(x.count)), x.count ? h('i', { class: 'world top', style: `height:${x.count / mTop * 86}%` }) : h('span', { class: 'soft' }, '?')))),
            h('div', { class: 'xs', style: 'gap:clamp(3px,1vw,12px)' }, M.map(x => h('span', {}, mName(x.month).slice(0, 3)))),
            table([T.month, T.total], M.map(x => [mName(x.month, 'long'), x.count ? num(x.count) : T.noFig]))))),
      h('section', { class: 'band tint' }, h('h2', {}, T.allTitle), s,
        h('div', { class: 'row', style: 'margin-top:14px' }, ['all', ...AREAS].map(k => h('button', { id: 'f-' + k, 'aria-pressed': filter === k, onclick: () => { filter = k; shown = 12; draw(); } }, k !== 'all' && h('i', { class: 'dot ' + k }), k === 'all' ? T.all : T.area[k]))), holder)];
  },

  prepare() {
    const people = home.adults + home.kids;
    const step = (k, lo, hi) => h('div', {}, h('div', { class: 'small soft' }, T[k]), h('div', { class: 'step' },
      h('button', { id: k + '-less', 'aria-label': T[k] + ' −', disabled: home[k] <= lo, onclick: () => { home[k]--; keep.set('home', home); draw(); } }, '−'), h('output', {}, home[k]),
      h('button', { id: k + '-more', 'aria-label': T[k] + ' +', disabled: home[k] >= hi, onclick: () => { home[k]++; keep.set('home', home); draw(); } }, '+')));
    const checks = (id, items) => { const done = items.filter((_, i) => ticks[id + i]).length; return [
      h('p', { class: 'small soft', style: 'margin:0' }, T.kitDone(done, items.length)), h('div', { class: 'meter' }, h('i', { style: `width:${done / items.length * 100}%` })),
      h('ul', { class: 'checks' }, items.map(([t, s], i) => { const box = h('input', { type: 'checkbox', id: 'c-' + id + i, onchange: e => { ticks[id + i] = e.target.checked; keep.set('ticks', ticks); draw(); } }); box.checked = !!ticks[id + i]; return h('li', {}, h('label', {}, box, h('span', {}, t, s && h('small', {}, s)))); }))]; };
    return [
      h('section', { class: 'band' }, h('h1', {}, T.prepTitle), h('p', { class: 'lead', style: 'margin-top:.9em' }, T.prepText),
        h('div', { class: 'row', style: 'gap:16px 36px;margin-top:24px' }, step('adults', 1, 9), step('kids', 0, 9), step('days', 3, 10)),
        h('div', { class: 'calc' }, h('div', {}, h('b', {}, people * 3 * home.days), T.water), h('div', {}, h('b', {}, people * 3 * home.days), T.food), h('div', {}, h('b', {}, home.adults * 70 + home.kids * 30), T.cash)),
        h('p', { class: 'small soft' }, T.calcNote)),
      h('section', { class: 'band tint' }, h('div', { class: 'split' }, h('div', {}, h('h2', {}, T.shield), checks('s', T.shieldItems)), h('div', {}, h('h2', {}, T.kit), checks('k', T.kitItems)))),
      h('section', { class: 'band night' }, h('h2', {}, T.down), h('div', { class: 'split', style: 'gap:28px 48px' }, T.downSteps.map(([t, xs]) => h('div', {}, h('h3', {}, t), h('ol', { class: 'steps' }, xs.map(x => h('li', {}, x))))))),
      h('section', { class: 'band' }, h('h2', {}, T.advice), h('p', { class: 'soft' }, T.adviceText),
        h('ul', { class: 'list' }, D.advice.map(a => h('li', {}, h('div', {}, h('b', {}, a.country === 'EU' ? 'EU' : land(a.country)), h('div', { class: 'small soft' }, a.issuer + ', ' + (a.date.length === 4 ? a.date : fmt(a.date.length === 7 ? a.date + '-01' : a.date, { month: 'long', year: 'numeric' })))), h('div', {}, a.point[lang], ' ', link(a.url, T.read))))))];
  },

  help() {
    const [name, steps] = T.helps[pick], q = T.quizItems[quiz.at], over = quiz.at >= T.quizItems.length;
    const say = f => () => { quiz.said = f; if (f === q[1]) quiz.ok++; draw(); };
    return [
      h('section', { class: 'band' }, h('h1', {}, T.helpTitle), h('p', { class: 'lead', style: 'margin-top:.8em' }, T.helpText),
        h('div', { class: 'split' }, h('div', { class: 'pick', style: 'grid-template-columns:minmax(0,1fr)' }, T.helps.map(([t], i) => h('button', { id: 'h-' + i, 'aria-pressed': pick === i, onclick: () => { pick = i; draw(); if (innerWidth < 760) $('#steps').scrollIntoView(); } }, t))),
          h('div', { id: 'steps', 'aria-live': 'polite' }, h('h2', {}, name), h('ol', { class: 'steps', style: 'font-size:19px' }, steps.map(x => h('li', {}, x)))))),
      h('section', { class: 'band do' }, h('h2', { style: 'font-size:clamp(26px,3.4vw,36px);font-weight:600' }, T.who), h('p', { style: 'font-size:18px;margin-bottom:24px' }, T.whoText),
        h('dl', {}, HELPLINES.map(([c, xs]) => h('div', {}, h('dt', {}, land(c)), xs.map(([n, tel, url]) => h('dd', {}, h('span', { style: '--blue:#fff' }, url ? link(url, n) : n), tel && [' ', h('b', { style: 'white-space:nowrap' }, tel)])))))),
      h('section', { class: 'band tint' }, h('h2', {}, T.quiz), h('p', {}, T.quizText),
        over ? h('div', {}, h('p', { class: 'msg' }, T.score(quiz.ok, T.quizItems.length)), h('button', { id: 'q-again', onclick: () => { quiz = { at: 0, ok: 0, said: null }; draw(); } }, T.again))
          : h('div', { 'aria-live': 'polite' }, h('p', { class: 'msg' }, q[0]), quiz.said === null
            ? h('div', { class: 'row' }, h('button', { id: 'q-fake', onclick: say(true) }, T.fake), h('button', { id: 'q-real', onclick: say(false) }, T.real))
            : [h('p', {}, h('b', {}, quiz.said === q[1] ? T.right : T.wrong), ' ' + q[2]), h('button', { id: 'q-next', onclick: () => { quiz.at++; quiz.said = null; draw(); } }, T.nextQ)])),
      h('section', { class: 'band' }, h('h2', {}, T.words), h('dl', {}, T.wordItems.map(([t, d]) => h('div', {}, h('dt', {}, t), h('dd', {}, d)))))];
  },
};

const view = () => { const v = location.hash.slice(1); return views[v] ? v : 'today'; };
function draw() {
  const focus = document.activeElement?.id, v = view(); T = TEXT[lang]; document.documentElement.lang = lang;
  $('#nav').replaceChildren(...Object.entries(T.nav).map(([k, t]) => h('a', { href: '#' + k, 'aria-current': k === v ? 'page' : null }, t)));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
  $('#app').replaceChildren(...views[v]());
  $('#foot').replaceChildren(h('h3', { style: 'margin-bottom:.7em;color:#fff' }, T.footT), ...T.foot.map(x => h('p', {}, x)));
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => { lang = b.dataset.lang; keep.set('lang', lang); if (D) draw(); });
addEventListener('hashchange', () => { if (D) { tip.hidden = true; draw(); scrollTo(0, 0); } });

const get = async n => { const r = await fetch(`data/${n}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); };
Promise.all(['incidents', 'reports', 'advice', 'trend'].map(get)).then(([incidents, reports, advice, trend]) => {
  D = { incidents, reports, advice, trend }; month = reports[0].date.slice(0, 7); draw();
}).catch(e => { console.error(e); $('#app').replaceChildren(h('p', { class: 'band' }, lang === 'de' ? 'Der Bericht konnte nicht geladen werden. Bitte lade die Seite neu.' : 'The report could not be loaded. Please reload the page.')); });
}
