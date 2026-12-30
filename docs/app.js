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
  // the invisible joiner keeps "e-mail" on one line
  e.append(...kids.flat(9).filter(x => x != null && x !== false && x !== '').map(x => typeof x === 'string' ? x.replace(/\b([eE]-)(?=[mM]ail)/g, '$1\u2060') : x));
  return e;
};
const link = (url, text) => /^https:\/\//.test(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text) : text;

let lang = keep.get('lang', (navigator.language || '').startsWith('de') ? 'de' : 'en');
let T = TEXT[lang], D, month, day = null, range = 'night', whole = false, filter = 'all', query = '', shown = 12, asked = '', quiz = { at: 0, ok: 0, said: null };
const home = keep.get('home', { adults: 2, kids: 0, days: 3 }), ticks = keep.get('ticks', {});

const AREAS = ['money', 'state', 'people'], START = '2026-12-01';
const utc = s => new Date(s + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10);
const plus = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const monday = s => plus(s, -((utc(s).getUTCDay() + 6) % 7));
const fmt = (s, o) => new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', { timeZone: 'UTC', ...o }).format(utc(s));
const long = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }), short = s => fmt(s, { day: 'numeric', month: 'long' });
const num = n => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-GB').format(n);
const big = n => n >= 1e6 ? num(Math.round(n / 1e5) / 10) + (lang === 'de' ? ' Mio.' : ' million') : num(n);
const land = c => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(c); } catch { return c; } };

// tooltip for charts: mouse, touch and keyboard
const tip = $('#tip'), untip = () => tip.hidden = true;
const showTip = (e, text) => { tip.textContent = text; tip.hidden = false; const r = e.currentTarget.getBoundingClientRect(), w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 6) + 'px'; };
const hover = text => ({ onmouseenter: e => showTip(e, text), onmousemove: e => tip.hidden && showTip(e, text), onfocus: e => showTip(e, text), onclick: e => showTip(e, text), onmouseleave: untip, onblur: untip });
addEventListener('scroll', untip, { passive: true });

// --- building blocks: a section is a label on the left and its content on the right
const sec = (label, ...body) => h('section', {}, h('div', { class: 'label' }, typeof label === 'string' ? label && h('h2', {}, label) : label), h('div', {}, body));
const choice = (id, text, on, f) => h('button', { id, 'aria-pressed': on, onclick: f }, text);
const row = (x, open) => h('li', {}, h('details', { open, 'data-id': x.id },
  h('summary', { class: x.severity === 3 && 'huge' }, h('span', { class: 't' }, x.title[lang]), h('small', {}, `${short(x.date)}, ${land(x.country)}`, x.count && [', ', h('b', {}, T.hit(big(x.count)))])),
  h('div', { class: 'more' }, h('p', {}, x.what[lang]), x.todo && h('p', {}, h('b', {}, x.todo[lang])),
    h('p', { class: 'small' }, T.status[x.status] + '. ' + T.source + ': ', x.sources.map((u, i) => [i ? ', ' : '', link(u, new URL(u).hostname.replace(/^www\./, ''))])))));
const list = (rows, empty) => rows.length ? h('ul', { class: 'list' }, rows.map(x => row(x, rows.length === 1))) : h('p', {}, empty);
const table = (head, rows) => h('details', { class: 'table' }, h('summary', {}, T.table), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, head.map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, c))))))));

function monthStrip() {
  const [y, m] = month.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const go = d => () => { month = iso(new Date(Date.UTC(y, m - 1 + d, 1))).slice(0, 7); day = null; draw(); };
  const days = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const s = sec(h('div', {}, h('h2', {}, fmt(month + '-01', { month: 'long', year: 'numeric' })),
      h('button', { id: 'm-prev', 'aria-label': T.prev, disabled: month <= START.slice(0, 7), onclick: go(-1) }, '←'), h('button', { id: 'm-next', 'aria-label': T.next, disabled: month >= D.reports[0].date.slice(0, 7), onclick: go(1) }, '→')),
    h('div', { class: 'days' }, days.map(d => {
      const xs = D.incidents.filter(x => x.date === d).sort((a, b) => b.severity - a.severity), label = long(d) + ': ' + T.hacks(xs.length);
      return h('button', { id: 'd-' + d, disabled: !xs.length, 'aria-pressed': day === d, 'aria-label': label, ...hover(label + (xs.length ? '\n' + xs.map(x => x.org).join('\n') : '')), onclick: () => { untip(); day = day === d ? null : d; whole = false; draw(); $('#shown').scrollIntoView({ block: 'nearest' }); } }, xs.map(x => h('i', { class: x.severity === 3 && 'huge' })));
    })),
    h('div', { class: 'nums', 'aria-hidden': 'true' }, days.map((d, i) => h('span', { class: (i === 0 || (i + 1) % 5 === 0) && 'k' }, i + 1))),
    h('p', { class: 'small soft' }, T.dots));
  s.classList.add('month'); return s;
}

function affected() {
  const out = h('div', { 'aria-live': 'polite', id: 'answer' }), clean = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const run = () => {
    const q = clean(asked.trim()); out.replaceChildren(); if (q.length < 2) return;
    const hit = D.incidents.filter(x => clean([x.org, land(x.country), x.place?.city, x.title.en, x.title.de].join(' ')).includes(q));
    out.append(h('p', { style: 'margin-bottom:12px' }, hit.length ? T.amYes : T.amNo)); if (hit.length) out.append(list(hit.slice(0, 6)));
  };
  const box = h('input', { class: 'find', id: 'ask', type: 'search', placeholder: T.amPh, 'aria-label': T.am, autocomplete: 'off', oninput: e => { asked = e.target.value; run(); } });
  box.value = asked; run();
  return sec(T.am, h('p', {}, T.amText), box, out, h('p', { class: 'small soft', style: 'margin-top:16px' }, link('https://haveibeenpwned.com/', T.hibp)));
}

const views = {
  today() {
    const r = D.reports[0], old = Date.now() - Date.parse(r.checkedAt) > 30 * 36e5, touched = [...r.new, ...r.updated];
    const at = new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(r.checkedAt));
    const rows = D.incidents.filter(x => day ? x.date === day : range === 'night' ? touched.includes(x.id) : x.date > plus(r.date, -7)).sort((a, b) => b.severity - a.severity), few = rows.length > 7 && !whole;
    const tab = (k, t) => choice('r-' + k, t, !day && range === k, () => { range = k; day = null; whole = false; draw(); });
    return [
      sec(h('div', {}, h('h2', {}, fmt(r.date, { weekday: 'long' }) + ' ', h('br'), short(r.date)), h('p', {}, T.level[r.level]), h('p', { style: 'margin:0' }, T.checked(at))),
        old && h('p', { class: 'late', role: 'alert', style: 'margin-bottom:1em' }, T.stale), h('h1', {}, r.headline[lang]), h('p', { class: 'lead' }, r.summary[lang])),
      sec(T.today, h('p', {}, r.action[lang])),
      sec(h('div', { id: 'shown' }, tab('night', T.night), tab('week', T.week), day && choice('r-day', short(day), true, () => { day = null; draw(); })),
        list(few ? rows.slice(0, 6) : rows, day ? T.noneDay : T.none), h('div', { class: 'row', style: 'margin-top:8px' }, few && h('button', { id: 'whole', onclick: () => { whole = true; draw(); } }, T.showAll(rows.length)), h('a', { class: 'go', href: '#globe' }, T.globeOpen))),
      monthStrip(), affected()];
  },

  globe: () => globeView(),

  incidents() {
    const today = D.reports[0].date, weeks = [];
    for (let w = monday(today); w >= monday(START) && weeks.length < 12; w = plus(w, -7)) weeks.unshift(w);
    const W = weeks.map(w => { const xs = D.incidents.filter(x => monday(x.date) === w); return { w, n: xs.length, by: AREAS.map(a => xs.filter(x => x.area === a).length) }; });
    const top = Math.max(1, ...W.map(x => x.n)), [b, a] = [W.at(-3), W.at(-2)], day = w => fmt(w, { day: 'numeric', month: 'short' });
    const verdict = a && b ? (a.n > b.n ? T.trendUp(a.n, b.n) : a.n < b.n ? T.trendDown(a.n, b.n) : T.trendSame(a.n)) : T.trend;
    const M = D.trend.slice(-12), mTop = Math.max(...M.map(x => x.count || 0)), first = M.find(x => x.count), last = M.filter(x => x.count).at(-1), name = (s, o = 'short') => fmt(s + '-01', { month: o });
    const K = AREAS.map(k => D.incidents.filter(x => x.area === k).length), kTop = Math.max(...K);
    const holder = h('div', {}), fill = () => { const r = D.incidents.filter(x => (filter === 'all' || x.area === filter) && (!query || [x.org, land(x.country), x.title[lang], x.what[lang]].join(' ').toLowerCase().includes(query.toLowerCase()))); holder.replaceChildren(h('p', { class: 'small soft', 'aria-live': 'polite', style: 'margin-bottom:8px' }, T.hacks(r.length)), list(r.slice(0, shown), T.amNo), r.length > shown ? h('button', { id: 'more', style: 'margin-top:12px', onclick: () => { shown += 30; fill(); } }, T.more) : ''); };
    const s = h('input', { class: 'find', id: 'search', type: 'search', placeholder: T.search, 'aria-label': T.search, oninput: e => { query = e.target.value; shown = 12; fill(); } }); s.value = query; fill();
    const bar = (label, value, height, cls, text) => h('div', { tabindex: 0, class: cls, role: 'img', 'aria-label': label, ...hover(label) }, h('span', {}, text ?? value), h('i', { style: `height:${height}%` }));
    return [
      sec(T.trend, h('h1', {}, verdict)),
      sec(T.weekly, h('p', { class: 'small soft' }, T.weeklyNote),
        h('div', { class: 'bars' }, W.map((x, i) => { const run = i === W.length - 1; return bar(`${T.weekOf} ${day(x.w)}: ${x.n}${run ? ' ' + T.running : ''}\n` + AREAS.map((k, j) => `${T.area[k]}: ${x.by[j]}`).join('\n'), x.n, x.n / top * 84, run && 'now'); })),
        h('div', { class: 'xs', 'aria-hidden': 'true' }, W.map(x => h('span', {}, day(x.w)))),
        table([T.weekOf, ...AREAS.map(k => T.area[k]), T.total], W.map(x => [day(x.w), ...x.by, x.n]))),
      sec(T.kinds, h('ul', { class: 'kinds' }, AREAS.map((k, i) => h('li', { title: T.areaLong[k] }, h('span', {}, T.area[k]), h('i', { style: `width:${K[i] / kTop * 100}%` }), h('b', {}, K[i]))))),
      sec(T.world, h('p', {}, T.worldUp(num(first.count), name(first.month, 'long'), num(last.count), name(last.month, 'long'))), h('p', { class: 'small soft' }, T.worldNote),
        h('div', { class: 'bars' }, M.map(x => bar(`${name(x.month, 'long')}: ${x.count ? num(x.count) : T.noFig}`, x.count, (x.count || 0) / mTop * 84, '', x === last || x === first ? num(x.count) : x.count ? '' : '?'))),
        h('div', { class: 'xs', 'aria-hidden': 'true' }, M.map(x => h('span', {}, name(x.month).slice(0, 3)))),
        table([T.month, T.total], M.map(x => [name(x.month, 'long'), x.count ? num(x.count) : T.noFig]))),
      sec(T.allTitle, h('div', { class: 'row' }, ['all', ...AREAS].map(k => choice('f-' + k, k === 'all' ? T.all : T.area[k], filter === k, () => { filter = k; shown = 12; draw(); }))), s, holder)];
  },

  prepare() {
    const sums = h('ul', { class: 'sums', 'aria-live': 'polite' });
    const calc = () => { const n = home.adults + home.kids, f = home.days / 3; sums.replaceChildren(...[[n * 3 * home.days, T.water], [n * 3 * home.days, T.food], [Math.ceil((home.adults * 70 + home.kids * 30) * f / 10) * 10, T.cash]].map(([v, t]) => h('li', {}, h('b', {}, num(v)), t))); };
    const step = (k, lo, hi) => {
      const out = h('output', {}, home[k]), set = d => () => { home[k] += d; keep.set('home', home); out.textContent = home[k]; less.disabled = home[k] <= lo; more.disabled = home[k] >= hi; calc(); };
      const less = h('button', { id: k + '-less', 'aria-label': T[k] + ' −', disabled: home[k] <= lo, onclick: set(-1) }, '−'), more = h('button', { id: k + '-more', 'aria-label': T[k] + ' +', disabled: home[k] >= hi, onclick: set(1) }, '+');
      return h('div', {}, T[k], less, out, more);
    };
    const checks = (id, title, items) => {
      const note = h('p', { class: 'small' }), tell = () => note.textContent = T.kitDone(items.filter((_, i) => ticks[id + i]).length, items.length);
      const s = sec(h('div', {}, h('h2', {}, title), note), h('ul', { class: 'checks' }, items.map(([t, sub], i) => { const box = h('input', { type: 'checkbox', id: 'c-' + id + i, onchange: e => { ticks[id + i] = e.target.checked; keep.set('ticks', ticks); tell(); } }); box.checked = !!ticks[id + i]; return h('li', {}, h('label', {}, box, h('span', {}, t, sub && h('small', {}, sub)))); })));
      tell(); return s;
    };
    calc();
    return [
      sec('', h('h1', {}, T.prepTitle), h('p', { class: 'lead' }, T.prepText)),
      sec(T.stock, h('div', { class: 'count' }, step('adults', 1, 9), step('kids', 0, 9), step('days', 3, 10)), sums, h('p', { class: 'small soft' }, T.calcNote)),
      checks('k', T.kit, T.kitItems), checks('s', T.shield, T.shieldItems),
      sec(T.down, h('div', { class: 'thirds' }, T.downSteps.map(([t, xs]) => h('div', {}, h('h3', {}, t), h('ul', { class: 'steps' }, xs.map(x => h('li', {}, x))))))),
      sec(h('div', {}, h('h2', {}, T.advice), h('p', { class: 'small' }, T.adviceText)), h('div', { class: 'pairs' }, D.advice.map(a => h('div', {}, h('div', {}, a.country === 'EU' ? 'EU' : land(a.country), h('small', { style: 'display:block' }, (a.issuer[lang] ?? a.issuer) + ', ' + a.date.slice(0, 4))), h('p', {}, a.point[lang], ' ', link(a.url, T.read))))))];
  },

  help() {
    const box = h('div', { 'aria-live': 'polite' }), ask = () => {
      const q = T.quizItems[quiz.at], say = f => () => { quiz.said = f; if (f === q[1]) quiz.ok++; ask(); $('#q-next').focus({ preventScroll: true }); };
      box.replaceChildren(...!q ? [h('p', { class: 'msg' }, T.score(quiz.ok, T.quizItems.length)), h('button', { id: 'q-again', onclick: () => { quiz = { at: 0, ok: 0, said: null }; ask(); } }, T.again)]
        : [h('p', { class: 'msg' }, lang === 'de' ? `„${q[0]}“` : `“${q[0]}”`), ...quiz.said === null ? [h('div', { class: 'row' }, h('button', { id: 'q-fake', onclick: say(true) }, T.fake), h('button', { id: 'q-real', onclick: say(false) }, T.real))]
          : [h('p', {}, h('b', {}, quiz.said === q[1] ? T.right : T.wrong), ' ' + q[2]), h('button', { id: 'q-next', onclick: () => { quiz.at++; quiz.said = null; ask(); } }, T.nextQ)]]);
    };
    ask();
    return [
      sec('', h('h1', {}, T.helpTitle), h('p', { class: 'lead', style: 'margin-bottom:1.2em' }, T.helpText),
        h('ul', { class: 'list' }, T.helps.map(([t, steps], i) => h('li', {}, h('details', { name: 'help' }, h('summary', { id: 'h-' + i }, h('span', { class: 't' }, t)), h('div', { class: 'more' }, h('ol', { class: 'steps' }, steps.map(x => h('li', {}, x))))))))),
      sec(T.who, h('p', { style: 'margin-bottom:16px' }, T.whoText), h('div', { class: 'pairs' }, HELPLINES.map(([c, xs]) => h('div', {}, h('div', {}, land(c)), h('div', {}, helpers(xs)))))),
      sec(T.quiz, h('p', {}, T.quizText), box),
      sec(T.words, h('dl', { class: 'pairs' }, T.wordItems.map(([t, d]) => h('div', {}, h('dt', {}, t), h('dd', {}, d)))))];
  },
};
const helpers = xs => xs.map(([n, tel, url]) => { const name = Array.isArray(n) ? n[+(lang === 'de')] : n; return h('p', { style: 'margin:0' }, url ? link(url, name) : name, ' ', /^[\d+ -]+$/.test(tel) ? h('a', { href: 'tel:' + tel.replace(/[ -]/g, '') }, tel) : tel); });

// --- Globus. It keeps one element for the whole visit, so a language or filter change does not load it again.
const world = { api: undefined, to: null, area: 'all', timer: 0, view: { now: true, clouds: true }, open: null };
function globeView() {
  const days = [], end = D.reports[0].date; for (let d = START; d <= end; d = plus(d, 1)) days.push(d);
  if (world.to == null || world.to >= days.length) world.to = days.length - 1;
  const fresh = new Set(D.reports[0].new), major = D.incidents.filter(x => x.severity > 1 && x.date <= end), night = major.filter(x => fresh.has(x.id)).sort((a, b) => b.severity - a.severity);
  const now = () => major.filter(x => x.date <= days[world.to] && (world.area === 'all' || x.area === world.area));
  const side = h('div', { class: 'side', 'aria-live': 'polite' }), lead = h('h1', {}), stamp = h('output', { for: 'when' }), root = h('section', { class: 'globe' });
  // a click can remove the button that had the focus, so the keyboard never gets lost
  const show = what => { world.open = what; panel(); side.scrollTop = 0; if (document.activeElement === document.body) $(what ? '#g-close' : '#globe')?.focus({ preventScroll: true }); };
  const close = () => { world.api?.choose(null); show(null); };
  const visit = i => { const x = night[i], w = world.api?.where(x); if (w) world.api.fly(w[0], w[1], x.place ? 1.8 : 2.4); world.api?.choose([x.id]); show({ tour: i }); };
  const rows = xs => [h('ul', { class: 'list' }, xs.map(x => row(x, xs.length === 1))), xs.some(x => !x.place) && h('p', { class: 'small soft', style: 'margin-top:12px' }, T.cityOnly)];
  const panel = () => {
    const o = world.open, head = t => h('div', { class: 'cap' }, h('h2', {}, t), h('button', { id: 'g-close', onclick: close }, T.close)); let body = [];
    if (o?.tour != null) { const last = o.tour === night.length - 1; body = [head(T.tourAt(o.tour + 1, night.length)), rows([night[o.tour]]), h('button', { id: 'g-next', style: 'margin-top:12px', onclick: () => { if (last) { close(); world.api?.home(); } else { visit(o.tour + 1); $('#g-next').focus({ preventScroll: true }); } } }, last ? T.tourEnd : T.tourNext)]; }
    else if (o?.land) { const help = HELPLINES.find(z => z[0] === o.land), tips = D.advice.filter(z => z.country === o.land);
      body = [head(land(o.land)), rows(now().filter(x => x.country === o.land)), h('h3', {}, T.helpHere), help ? helpers(help[1]) : h('p', { class: 'soft' }, T.noHelp), tips.length && [h('h3', {}, T.advice), tips.map(z => h('p', {}, z.point[lang], ' ', link(z.url, T.read)))]]; }
    else if (o?.ids) { const xs = D.incidents.filter(x => o.ids.includes(x.id)), c = xs[0].place?.city; body = [head(c && xs.every(x => x.place?.city === c) ? c : T.hacks(xs.length)), rows(xs)]; }
    else if (o?.lands) { const by = {}; for (const x of now()) by[x.country] = (by[x.country] || 0) + 1;
      body = [head(T.countries), h('ul', { class: 'lands' }, Object.entries(by).sort((a, b) => b[1] - a[1] || land(a[0]).localeCompare(land(b[0]))).map(([c, n]) => h('li', {}, h('button', { id: 'c-' + c, onclick: () => { world.api?.choose(now().filter(x => x.country === c).map(x => x.id)); world.api?.country(c); show({ land: c }); } }, land(c), h('span', {}, n)))))]; }
    side.replaceChildren(...body.flat(9).filter(Boolean)); root.classList.toggle('open', !!o); if (world.api && root.isConnected) world.api.layout();
  };
  const feed = () => {
    const xs = now(), latest = world.to === days.length - 1;
    world.api?.set(xs.map(x => ({ item: x, fresh: latest ? fresh.has(x.id) : x.date === days[world.to] })));
    lead.replaceChildren(T.globeLead(xs.length, new Set(xs.map(x => x.country)).size)); stamp.textContent = short(days[world.to]);
    slide.value = world.to; slide.setAttribute('aria-valuetext', stamp.textContent); go.textContent = world.timer ? T.pause : T.play;
    for (const k of ['all', ...AREAS]) picks[k].setAttribute('aria-pressed', world.area === k);
  };
  const halt = () => { clearInterval(world.timer); world.timer = 0; };
  const slide = h('input', { type: 'range', id: 'when', min: 0, max: days.length - 1, step: 1, 'aria-label': T.until, oninput: e => { halt(); world.to = +e.target.value; feed(); if (world.open) close(); } });
  const go = h('button', { id: 'g-play', onclick: () => {
    if (world.timer) halt(); else { if (world.to >= days.length - 1) world.to = 0; close(); world.api?.home();
      world.timer = setInterval(() => { if (!slide.isConnected) return halt(); world.to = Math.min(days.length - 1, world.to + 1); if (world.to === days.length - 1) halt(); feed(); }, Math.max(110, Math.min(600, 20000 / days.length))); }
    feed(); } });
  const picks = Object.fromEntries(['all', ...AREAS].map(k => [k, choice('g-' + k, k === 'all' ? T.all : T.area[k], world.area === k, () => { world.area = k; feed(); if (world.open) close(); })]));
  const toggle = (k, t) => { const b = h('input', { type: 'checkbox', id: 'v-' + k, onchange: e => { world.view[k] = e.target.checked; world.api?.options(world.view); } }); b.checked = world.view[k]; return h('label', {}, b, t); };
  if (world.api === undefined) world.api = makeGlobe({ onPick: xs => world.pick(xs), onError: () => { const m = $('.wait'); if (m) m.textContent = T.globeNo; } });
  world.pick = xs => { halt(); feed(); show({ ids: xs.map(x => x.id) }); };
  const stage = world.api ? world.api.el : h('div', { class: 'stage' }); stage.querySelector('.wait')?.remove(); stage.append(h('p', { class: 'wait' }, world.api ? T.globeLoad : T.globeNo)); stage.querySelector('#globe')?.setAttribute('aria-label', T.globeLabel);
  root.append(stage, h('div', { class: 'over' }, lead, h('div', { class: 'row' }, Object.values(picks))),
    h('div', { class: 'under' }, h('div', { class: 'row' }, night.length ? h('button', { id: 'g-tour', onclick: () => { halt(); world.to = days.length - 1; world.area = 'all'; feed(); visit(0); } }, T.tour(night.length)) : '', h('button', { id: 'g-lands', onclick: () => { world.api?.choose(null); show({ lands: true }); } }, T.countries),
      world.api && h('div', { class: 'zoom' }, h('button', { id: 'g-out', 'aria-label': T.wider, onclick: () => world.api.zoom(1.7) }, '−'), h('button', { id: 'g-in', 'aria-label': T.closer, onclick: () => world.api.zoom(.6) }, '+'))), h('div', { class: 'time' }, go, slide, stamp)), side);
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && world.open) close(); });
  feed(); panel(); if (world.api) setTimeout(world.api.layout);
  return [root, sec(T.globeHow, T.globeNote.map(x => h('p', {}, x)), h('div', { class: 'opts', style: 'margin-top:12px' }, toggle('now', T.sunNow), toggle('clouds', T.clouds)))];
}

const view = () => { const v = location.hash.slice(1); return Object.hasOwn(views, v) ? v : 'today'; };
function draw() {
  const focus = document.activeElement?.id, v = view(); T = TEXT[lang]; document.documentElement.lang = lang; document.body.dataset.view = v;
  $('#nav').replaceChildren(...Object.entries(T.nav).map(([k, t]) => h('a', { href: '#' + k, 'aria-current': k === v ? 'page' : null }, t)));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
  $('#app').replaceChildren(...views[v]());
  $('#foot').replaceChildren(h('h2', {}, T.footT), h('div', {}, T.foot.map(x => h('p', {}, x))));
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => { lang = b.dataset.lang; keep.set('lang', lang); if (D) draw(); });
addEventListener('hashchange', () => { if (D) { untip(); draw(); scrollTo(0, 0); } });

const get = async n => { const r = await fetch(`data/${n}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); };
Promise.all(['incidents', 'reports', 'advice', 'trend'].map(get)).then(([incidents, reports, advice, trend]) => {
  D = { incidents, reports, advice, trend }; month = reports[0].date.slice(0, 7); draw();
}).catch(e => { console.error(e); $('#app').replaceChildren(h('section', {}, h('p', {}, lang === 'de' ? 'Der Bericht konnte nicht geladen werden. Bitte lade die Seite neu.' : 'The report could not be loaded. Please reload the page.'))); });
}
