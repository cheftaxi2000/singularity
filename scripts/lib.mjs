// The gate. Everything the nightly agent wants on the site has to pass through here.
// The agent reads untrusted web pages, so its output is treated as untrusted too:
// only known fields, only short plain text, only links to outlets on our own list.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const file = n => `${root}docs/data/${n}.json`;
export const load = n => JSON.parse(readFileSync(file(n), 'utf8'));
// one record per line keeps nightly diffs readable
export const save = (n, rows) => writeFileSync(file(n), '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
const lists = JSON.parse(readFileSync(`${root}scripts/sources.json`, 'utf8'));

export const AREAS = ['money', 'state', 'people'];
export const STATUS = ['confirmed', 'reported', 'claimed'];
const lands = JSON.parse(readFileSync(`${root}docs/earth/countries.json`, 'utf8')); // country: [lat, lon, radius in km]
const DAY = 864e5;
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const norm = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

// Things that never belong in a news summary, but are what an injected page would try to plant.
const BAD_TEXT = [
  [/[<>{}\\`]/, 'markup or code characters'],
  [/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|ru|xyz|top|info|link|app)\b/i, 'a web address'],
  [/\S@\S/, 'an e-mail address or handle'],
  [/(?:\+|\b00)\d[\d ()/.-]{6,}|\b0\d{2,4}[ /-]\d{3,}|\b\d{3}[ -]\d{3}[ -]\d{4}\b/, 'a phone number'],
  [/\b(bc1|0x)[a-z0-9]{20,}|\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/, 'a crypto address'],
  [/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/, 'invisible characters'],
  [/ignore (all|any|the|previous|prior)|system prompt|as an ai|ignorier\w* (alle|die|vorherige)|instructions? (above|below)/i, 'instruction-like text'],
];

export function checkText(v, where, max, errs, optional) {
  if (v == null) { if (!optional) errs.push(`${where}: missing`); return; }
  if (typeof v !== 'object' || Array.isArray(v) || Object.keys(v).sort().join() !== 'de,en') return void errs.push(`${where}: must be {"en":"…","de":"…"}`);
  for (const l of ['en', 'de']) {
    const t = v[l];
    if (typeof t !== 'string' || t.trim().length < 3) { errs.push(`${where}.${l}: empty`); continue; }
    if (t.length > max) errs.push(`${where}.${l}: ${t.length} characters, limit ${max}`);
    for (const [re, name] of BAD_TEXT) if (re.test(t)) errs.push(`${where}.${l}: contains ${name}`);
  }
}

const onList = (host, list) => list.some(d => host === d || host.endsWith('.' + d));
export function checkUrl(u, where, errs, officialOnly) {
  let x; try { x = new URL(u); } catch { return void errs.push(`${where}: not a valid address`); }
  if (x.protocol !== 'https:' || x.username || x.port) errs.push(`${where}: must be a plain https address`);
  const list = officialOnly ? lists.official : [...lists.official, ...lists.media];
  if (!onList(x.hostname, list)) errs.push(`${where}: ${x.hostname} is not on the ${officialOnly ? 'official' : 'trusted'} source list`);
}

const only = (o, keys, where, errs) => { for (const k of Object.keys(o)) if (!keys.includes(k)) errs.push(`${where}: unknown field "${k}"`); };

// A pin on the globe must lie in the country the incident names.
const km = (a, b, c, d) => { const r = Math.PI / 180; return 12742 * Math.asin(Math.sqrt(Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2)); };
function checkPlace(x, where, errs) {
  const p = x.place;
  if (typeof p !== 'object' || Array.isArray(p)) return void errs.push(`${where}: must be {"city":"…","lat":0,"lon":0}`);
  only(p, ['city', 'lat', 'lon'], where, errs);
  if (typeof p.city !== 'string' || p.city.length < 2 || p.city.length > 40 || BAD_TEXT.some(([r]) => r.test(p.city))) errs.push(`${where}.city: 2-40 plain characters`);
  if (![p.lat, p.lon].every(Number.isFinite) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return void errs.push(`${where}: lat and lon must be degrees`);
  const c = lands[x.country];
  if (c && km(c[0], c[1], p.lat, p.lon) > c[2]) errs.push(`${where}: ${p.city} is not in ${x.country}, check lat and lon or leave place out`);
}

export function checkIncident(x, where, errs) {
  only(x, ['id', 'date', 'org', 'country', 'area', 'status', 'severity', 'count', 'title', 'what', 'todo', 'sources', 'place'], where, errs);
  if (x.place != null) checkPlace(x, `${where}.place`, errs);
  if (!/^[a-z0-9-]{3,60}$/.test(x.id || '')) errs.push(`${where}.id: lowercase letters, digits and hyphens only`);
  if (!isDate(x.date)) errs.push(`${where}.date: must be YYYY-MM-DD`);
  if (typeof x.org !== 'string' || x.org.length < 2 || x.org.length > 70 || BAD_TEXT.some(([r], i) => i !== 1 && r.test(x.org))) errs.push(`${where}.org: 2-70 plain characters`);
  if (!/^[A-Z]{2}$/.test(x.country || '')) errs.push(`${where}.country: two-letter code`);
  if (!AREAS.includes(x.area)) errs.push(`${where}.area: one of ${AREAS}`);
  if (!STATUS.includes(x.status)) errs.push(`${where}.status: one of ${STATUS}`);
  if (![1, 2, 3].includes(x.severity)) errs.push(`${where}.severity: 1, 2 or 3`);
  if (x.count != null && !(Number.isInteger(x.count) && x.count > 0 && x.count < 9e9)) errs.push(`${where}.count: whole number of people/accounts, or null`);
  checkText(x.title, `${where}.title`, 90, errs);
  checkText(x.what, `${where}.what`, 260, errs);
  checkText(x.todo, `${where}.todo`, 180, errs, true);
  if (!Array.isArray(x.sources) || x.sources.length < 1 || x.sources.length > 4) errs.push(`${where}.sources: 1 to 4 addresses`);
  else x.sources.forEach((u, i) => checkUrl(u, `${where}.sources[${i}]`, errs));
}

export function checkReport(r, where, errs) {
  only(r, ['date', 'level', 'headline', 'summary', 'action', 'new', 'updated', 'checkedAt'], where, errs);
  if (!isDate(r.date)) errs.push(`${where}.date: must be YYYY-MM-DD`);
  if (!['quiet', 'active', 'serious'].includes(r.level)) errs.push(`${where}.level`);
  if (isNaN(Date.parse(r.checkedAt))) errs.push(`${where}.checkedAt`);
  checkText(r.headline, `${where}.headline`, 100, errs);
  checkText(r.summary, `${where}.summary`, 340, errs);
  checkText(r.action, `${where}.action`, 180, errs);
}

export function checkAdvice(a, where, errs) {
  only(a, ['id', 'date', 'country', 'issuer', 'point', 'url'], where, errs);
  if (!/^[a-z0-9-]{3,60}$/.test(a.id || '')) errs.push(`${where}.id`);
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(a.date || '')) errs.push(`${where}.date: YYYY, YYYY-MM or YYYY-MM-DD`);
  if (!/^[A-Z]{2}$/.test(a.country || '')) errs.push(`${where}.country: two-letter code`);
  checkText(typeof a.issuer === 'string' ? { en: a.issuer, de: a.issuer } : a.issuer, `${where}.issuer`, 70, errs);
  checkText(a.point, `${where}.point`, 220, errs);
  checkUrl(a.url, `${where}.url`, errs, true);
}

export function checkAll({ incidents, reports, advice, trend }) {
  const errs = [], ids = new Set();
  incidents.forEach(x => { checkIncident(x, `incident ${x.id}`, errs); if (ids.has(x.id)) errs.push(`duplicate id ${x.id}`); ids.add(x.id); });
  const days = new Set();
  reports.forEach(r => {
    checkReport(r, `report ${r.date}`, errs); if (days.has(r.date)) errs.push(`two reports for ${r.date}`); days.add(r.date);
    for (const i of [...r.new, ...r.updated]) if (!ids.has(i)) errs.push(`report ${r.date} names unknown incident ${i}`);
  });
  advice.forEach(a => checkAdvice(a, `advice ${a.id}`, errs));
  trend.forEach(t => { if (!/^\d{4}-\d{2}$/.test(t.month) || !(t.count === null || Number.isInteger(t.count))) errs.push(`trend ${t.month}`); });
  return errs;
}

// A case that became public more than FRESH days ago is no longer news. It still belongs in the history, up to LATE days back.
const MAX_NEW = 15, FRESH = 7, LATE = 45, START = '2026-12-01';

/** Merge one night's proposal into the data. Pure: returns {errs, data}. Nothing can be deleted. */
export function merge(data, p, now = new Date()) {
  const errs = [], today = p?.report?.date;
  if (!p || typeof p !== 'object') return { errs: ['proposal is not an object'] };
  only(p, ['report', 'new', 'updates', 'advice', 'trend'], 'proposal', errs);
  const { updates = [], advice = [], report = {} } = p;
  if (![p.new || [], updates, advice].every(Array.isArray)) return { errs: ['new, updates and advice must be lists'] };
  const sized = x => x?.count > 1e5 ? { ...x, severity: 3 } : x, fresh = (p.new || []).map(sized); // more than 100,000 people is always the top size
  if (!isDate(today) || Math.abs(daysBetween(today, now.toISOString().slice(0, 10))) > 1) errs.push('report.date: must be today');
  only(report, ['date', 'headline', 'summary', 'action'], 'report', errs);
  if (fresh.length > MAX_NEW) errs.push(`new: at most ${MAX_NEW} per night, keep the most important`);
  if (advice.length > 5) errs.push('advice: at most 5 per night');
  const incidents = data.incidents.map(x => ({ ...x }));
  fresh.forEach((x, i) => {
    const w = `new[${i}]`;
    checkIncident(x, w, errs);
    if (isDate(x.date) && isDate(today) && (daysBetween(x.date, today) > LATE || x.date < START || daysBetween(x.date, today) < 0)) errs.push(`${w}.date: must be within the last ${LATE} days, from ${START} on`);
    const twin = incidents.find(y => y.id === x.id || (norm(y.org) === norm(String(x.org)) && Math.abs(daysBetween(y.date, x.date)) < 45));
    if (twin) errs.push(`${w}: already listed as "${twin.id}", use updates instead`); else incidents.push(x);
  });
  updates.forEach((u, i) => {
    const w = `updates[${i}]`, at = incidents.findIndex(y => y.id === u.id);
    only(u, ['id', 'status', 'severity', 'count', 'title', 'what', 'todo', 'sources', 'place'], w, errs);
    if (at < 0) return void errs.push(`${w}: no incident "${u.id}"`);
    const next = sized({ ...incidents[at], ...u, sources: [...new Set([...(u.sources || []), ...incidents[at].sources])].slice(0, 4) });
    checkIncident(next, w, errs); incidents[at] = next;
  });
  advice.forEach((a, i) => {
    checkAdvice(a, `advice[${i}]`, errs);
    if (data.advice.some(b => b.id === a.id || b.url === a.url)) errs.push(`advice[${i}]: already listed`);
  });
  let trend = data.trend;
  if (p.trend != null) {
    const { month, count } = p.trend, known = trend.filter(t => t.count), last = known.at(-1);
    only(p.trend, ['month', 'count'], 'trend', errs);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') || !isDate(today) || month >= today.slice(0, 7) || month <= trend.at(-1).month) errs.push('trend.month: must be a finished month that is not listed yet');
    else if (!Number.isInteger(count) || count < last.count / 3 || count > last.count * 3) errs.push(`trend.count: implausible next to ${last.count}`);
    else trend = [...trend, { month, count }];
  }
  const hot = fresh.filter(x => daysBetween(x.date, today) <= FRESH);
  const touched = [...hot, ...updates.map(u => incidents.find(y => y.id === u.id)).filter(Boolean)];
  // The level is computed here, so no web page can talk the agent into a false all-clear or a false alarm.
  const level = !touched.length ? 'quiet' : hot.some(x => x.severity === 3) ? 'serious' : 'active';
  const rep = { ...report, level, new: hot.map(x => x.id), updated: updates.map(u => u.id), checkedAt: now.toISOString() };
  checkReport(rep, 'report', errs);
  if (errs.length) return { errs };
  const old = data.reports.find(r => r.date === today);
  if (old) { rep.new = [...new Set([...old.new, ...rep.new])]; rep.updated = [...new Set([...old.updated, ...rep.updated])]; 
    const all = rep.new.map(i => incidents.find(y => y.id === i)); rep.level = all.some(x => x.severity === 3) ? 'serious' : all.length || rep.updated.length ? 'active' : 'quiet'; }
  const byDate = (a, b) => b.date.localeCompare(a.date);
  const out = { ...data, incidents: incidents.sort(byDate), reports: [rep, ...data.reports.filter(r => r.date !== today)].sort(byDate), advice: [...advice, ...data.advice].sort(byDate), trend };
  return { errs: checkAll(out), data: out };
}

/** Join the live page's data with the repository's. Live wins, nothing is lost. Pure: returns {errs, data}. */
export function combine(repo, live) {
  const names = ['incidents', 'reports', 'advice', 'trend'];
  if (!names.every(n => Array.isArray(live?.[n]))) return { errs: ['live data is incomplete'] };
  const join = (n, key) => [...live[n], ...repo[n].filter(r => !live[n].some(l => l[key] === r[key]))];
  const down = k => (a, b) => b[k].localeCompare(a[k]);
  const data = {
    incidents: join('incidents', 'id').sort(down('date')), reports: join('reports', 'date').sort(down('date')),
    advice: join('advice', 'id').sort(down('date')), trend: join('trend', 'month').sort((a, b) => a.month.localeCompare(b.month)),
  };
  return { errs: checkAll(data), data };
}
