'use strict';
const APP_VERSION = '1.5 (19 déc. 2026)';
/* Discipline du disciple — application locale, hors ligne. */

/* ---------- utilitaires ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const monthOf = s => s.slice(0, 7);
const today = () => ymd(new Date());
const daysInMonth = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DOW1 = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const monthLabel = m => { const [y, mo] = m.split('-').map(Number); return `${MONTHS[mo - 1]} ${y}`; };
const dateLabel = s => { const d = parse(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const shortDate = s => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 4)}.`; };
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
const fmt = n => { n = Math.round(n * 100) / 100; return String(n).replace('.', ','); };
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- état et stockage ---------- */
const DEFAULT_CATS = [
  { id: 'priere', name: 'Prière', icon: '🙏' },
  { id: 'meditation', name: 'Méditation', icon: '📖' },
  { id: 'bible', name: 'Lecture biblique', icon: '✝️' },
  { id: 'jeune', name: 'Jeûne', icon: '🕊️' },
  { id: 'evang', name: 'Évangélisation', icon: '📣' },
  { id: 'formation', name: 'Formations', icon: '🎓' },
  { id: 'livres', name: 'Livres chrétiens', icon: '📚' },
  { id: 'retraite', name: 'Retraites', icon: '⛰️' }
];
const DEFAULT_THEME = { mode: 'clair', palette: 'indigo', accent: '', bgColor: '', shape: 'rond', card: 'contour', bg: 'uni', font: 'm' };
const freshState = () => ({
  v: 1, cats: clone(DEFAULT_CATS), programs: {}, logs: {}, souls: [], journal: [], books: [], evang: [],
  settings: { remind: false, defaultTime: '07:00', theme: clone(DEFAULT_THEME) }, timer: null
});
let S = freshState();

const Store = {
  db: null,
  open() {
    return new Promise(res => {
      try {
        const rq = indexedDB.open('discipline-du-disciple', 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
        rq.onsuccess = () => { this.db = rq.result; res(); };
        rq.onerror = () => res();
      } catch (e) { res(); }
    });
  },
  get() {
    return new Promise(res => {
      if (!this.db) { try { res(JSON.parse(localStorage.getItem('ddd-state'))); } catch (e) { res(null); } return; }
      const rq = this.db.transaction('kv').objectStore('kv').get('state');
      rq.onsuccess = () => res(rq.result || null);
      rq.onerror = () => res(null);
    });
  },
  set(data) {
    if (!this.db) { try { localStorage.setItem('ddd-state', JSON.stringify(data)); } catch (e) {} return; }
    try { this.db.transaction('kv', 'readwrite').objectStore('kv').put(data, 'state'); } catch (e) {}
  }
};
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(flush, 0); }
function flush() { clearTimeout(saveT); Store.set(JSON.parse(JSON.stringify(S))); }

/* ---------- logique métier ---------- */
const cat = id => S.cats.find(c => c.id === id) || { id, name: 'Autre', icon: '🔹' };
const isTime = u => /^(h|heure|heures|min|minute|minutes)$/i.test((u || '').trim());
const toHours = (q, u) => /^min/i.test((u || '').trim()) ? q / 60 : q;
const measurable = a => !!(a.unit && a.target > 0);
const program = m => S.programs[m];
const acts = m => (S.programs[m]?.activities) || [];
const findAct = id => { for (const m in S.programs) { const a = S.programs[m].activities.find(x => x.id === id); if (a) return { a, m }; } return null; };

function isScheduled(a, date) {
  if (a.since && date < a.since) return false;
  const s = a.sched || { type: 'days', days: [0, 1, 2, 3, 4, 5, 6] };
  const d = parse(date), dow = d.getDay();
  if (s.type === 'days') return (s.days || []).includes(dow);
  if (s.type === 'every') {
    const st = s.start || monthOf(date) + '-01';
    const diff = Math.round((d - parse(st)) / 864e5);
    return diff >= 0 && diff % Math.max(1, s.n || 1) === 0;
  }
  if (s.type === 'dates') return (s.dates || []).includes(date);
  if (s.type === 'lastwd') return dow === s.wd && monthOf(addDays(date, 7)) !== monthOf(date);
  return false;
}
function targetFor(a, date) {
  const dow = parse(date).getDay();
  const dt = a.dayTargets && a.dayTargets[dow];
  return dt > 0 ? dt : (a.target || 0);
}
const planned = date => acts(monthOf(date)).filter(a => isScheduled(a, date)).sort((x, y) => (x.times?.[0] || '99').localeCompare(y.times?.[0] || '99'));
const entry = (date, id) => S.logs[date]?.[id];
function setEntry(date, id, patch) {
  const day = S.logs[date] = S.logs[date] || {};
  const e = day[id] = Object.assign({}, day[id], patch);
  if (!e.status && !e.qty && !e.note) delete day[id];
  if (!Object.keys(day).length) delete S.logs[date];
  save();
}
function clearEntry(date, id) { if (S.logs[date]) { delete S.logs[date][id]; if (!Object.keys(S.logs[date]).length) delete S.logs[date]; } save(); }
function statusOf(a, date) {
  const e = entry(date, a.id);
  if (e?.status) return e.status;
  if (e && e.qty > 0) return 'encours';
  return isScheduled(a, date) ? 'non_commence' : 'non_prevu';
}
const STATUS = { non_commence: 'Non commencé', encours: 'En cours', realise: 'Réalisé', partiel: 'Partiellement réalisé', non_realise: 'Non réalisé', non_prevu: 'Non prévu' };

/* points (0..1) d'une activité un jour prévu — null si le jour est dispensé */
function points(a, date) {
  const e = entry(date, a.id);
  const st = e?.status || 'non_commence';
  if (st === 'non_prevu') return null;
  const t = targetFor(a, date);
  if (measurable(a) && t > 0) {
    if (st === 'non_realise') return 0;
    let q = e?.qty || 0;
    if (st === 'realise' && !q) q = t;
    return Math.min(q / t, 1);
  }
  return st === 'realise' ? 1 : st === 'partiel' ? 0.5 : 0;
}
/* jour compté dans les statistiques ? (passé, ou aujourd'hui s'il est tranché) */
function counted(a, date) {
  const t = today();
  if (date > t) return false;
  if (date < t) return true;
  const st = entry(date, a.id)?.status;
  return st === 'realise' || st === 'partiel' || st === 'non_realise';
}
function dayStats(date, live) {
  let n = 0, pts = 0, done = 0, partial = 0, missed = 0;
  for (const a of planned(date)) {
    if (!live && !counted(a, date)) continue;
    const p = points(a, date);
    if (p === null) continue;
    n++; pts += p;
    if (p >= 1) done++; else if (p > 0) partial++; else missed++;
  }
  return { n, pts, done, partial, missed, pct: n ? Math.round(pts / n * 100) : null };
}
function monthStats(m) {
  const out = { acts: [], n: 0, pts: 0, days: [] };
  for (const a of acts(m)) {
    const r = { a, n: 0, pts: 0, done: 0, partial: 0, missed: 0, qty: 0, extra: 0, skipped: 0 };
    for (let d = 1; d <= daysInMonth(m); d++) {
      const date = `${m}-${pad(d)}`;
      const e = entry(date, a.id);
      const sch = isScheduled(a, date);
      if (e?.qty) { r.qty += e.qty; if (!sch) r.extra += e.qty; }
      if (!sch) continue;
      if (!counted(a, date)) continue;
      const p = points(a, date);
      if (p === null) { r.skipped++; continue; }
      r.n++; r.pts += p;
      if (p >= 1) r.done++; else if (p > 0) r.partial++; else r.missed++;
    }
    r.pct = r.n ? Math.round(r.pts / r.n * 100) : null;
    out.n += r.n; out.pts += r.pts; out.acts.push(r);
  }
  out.pct = out.n ? Math.round(out.pts / out.n * 100) : null;
  for (let d = 1; d <= daysInMonth(m); d++) { const date = `${m}-${pad(d)}`; out.days.push({ date, ...dayStats(date) }); }
  return out;
}
function monthReport(m) {
  const ms = monthStats(m), by = {};
  const dim = daysInMonth(m);
  const catRows = id => ms.acts.filter(r => r.a.cat === id);
  const daysWith = (id, minPts) => { const set = new Set(); for (let d = 1; d <= dim; d++) { const date = `${m}-${pad(d)}`; for (const a of acts(m).filter(x => x.cat === id)) { const e = entry(date, a.id); if (e && (e.status === 'realise' || e.status === 'partiel' || e.qty > 0)) set.add(date); } } return set.size; };
  const prayerH = catRows('priere').reduce((s, r) => s + (isTime(r.a.unit) ? toHours(r.qty, r.a.unit) : 0), 0);
  const prayerTarget = catRows('priere').reduce((s, r) => { let t = 0; for (let d = 1; d <= dim; d++) { const date = `${m}-${pad(d)}`; if (isScheduled(r.a, date) && counted(r.a, date) && isTime(r.a.unit)) t += toHours(targetFor(r.a, date), r.a.unit); } return s + t; }, 0);
  const fasts = { ok: 0, part: 0, no: 0 };
  catRows('jeune').forEach(r => { fasts.ok += r.done; fasts.part += r.partial; fasts.no += r.missed; });
  const evg = S.evang.filter(x => x.date.startsWith(m));
  const souls = S.souls.filter(s => (s.contacts || []).some(c => c.date.startsWith(m)));
  const contacts = S.souls.reduce((n, s) => n + (s.contacts || []).filter(c => c.date.startsWith(m)).length, 0);
  const formDone = catRows('formation').reduce((n, r) => n + r.done, 0);
  const formQty = catRows('formation').reduce((s, r) => s + (isTime(r.a.unit) ? toHours(r.qty, r.a.unit) : 0), 0);
  const pages = S.books.reduce((s, b) => s + (b.readings || []).filter(r => r.date.startsWith(m)).reduce((x, r) => x + r.pages, 0), 0);
  const finished = S.books.filter(b => b.finished && b.finished.startsWith(m));
  return {
    ms, pct: ms.pct, prayerH, prayerTarget, medDays: daysWith('meditation'), bibleDays: daysWith('bible'),
    fasts, evgOut: evg.length, met: evg.reduce((s, x) => s + x.met, 0), evgd: evg.reduce((s, x) => s + x.saved, 0),
    soulsN: souls.length, contacts, formDone, formQty, pages, finished
  };
}

/* ---------- chronomètre ---------- */
function timerStart(actId, date) {
  if (S.timer) return;
  S.timer = { actId, date, at: Date.now() }; save(); render();
}
function timerStop() {
  const t = S.timer; if (!t) return;
  const f = findAct(t.actId); S.timer = null;
  if (f) {
    const min = (Date.now() - t.at) / 60000;
    const add = /^min/i.test(f.a.unit.trim()) ? min : min / 60;
    const e = entry(t.date, f.a.id);
    const q = Math.round(((e?.qty || 0) + add) * 100) / 100;
    const prevT = entry(t.date, f.a.id) ? clone(entry(t.date, f.a.id)) : undefined;
    setEntry(t.date, f.a.id, { qty: q, auto: undefined });
    autoStatus(f.a, t.date);
    toast(`+ ${Math.round(min)} min enregistrées`, () => restoreEntry(t.date, f.a.id, prevT));
  }
  save(); render();
}
function autoStatus(a, date) {
  const e = entry(date, a.id); if (!e) return;
  const t = targetFor(a, date);
  if (measurable(a) && t > 0 && e.status !== 'non_prevu') {
    setEntry(date, a.id, { status: e.qty >= t ? 'realise' : e.qty > 0 ? (e.status === 'encours' ? 'encours' : 'partiel') : e.status });
  }
}

/* ---------- interface : base ---------- */
const ui = { date: today(), month: monthOf(today()), calMonth: monthOf(today()), statMonth: monthOf(today()), tab: 'jour', q: '' };
let route = 'aujourdhui';
const ROUTES = ['aujourdhui', 'calendrier', 'programme', 'bilan', 'plus', 'ames', 'journal', 'livres', 'evangelisation', 'reglages'];

function go(r) { location.hash = r; }
function readRoute() { const h = (location.hash || '').slice(1); route = h || 'aujourdhui'; if (route !== 'plus' && !['aujourdhui', 'calendrier', 'programme', 'bilan'].includes(route)) ui.lastMod = route; render(); window.scrollTo(0, 0); }

let toastT;
let undoFn = null;
function toast(msg, undo) {
  const old = $('.toast'); if (old) old.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; undoFn = undo || null;
  if (undo) { const b = document.createElement('button'); b.className = 'tbtn'; b.dataset.a = 'undo'; b.textContent = 'Annuler'; t.appendChild(b); }
  document.body.appendChild(t);
  clearTimeout(toastT); toastT = setTimeout(() => t.remove(), undo ? 7000 : 3500);
}
const restoreEntry = (date, id, prev) => { if (prev) { (S.logs[date] = S.logs[date] || {})[id] = prev; } else clearEntry(date, id); };
function modal(html, onMount) {
  const l = $('#layer');
  l.innerHTML = `<div class="scrim" data-a="scrim"><div class="sheet" role="dialog">${html}</div></div>`;
  if (onMount) onMount($('.sheet', l));
}
function closeModal() { $('#layer').innerHTML = ''; }
function ask(msg, okLabel = 'Confirmer', danger) {
  return new Promise(res => {
    modal(`<h2>${esc(msg)}</h2><div class="row mt"><button class="btn grow" id="n">Annuler</button><button class="btn ${danger ? 'bad' : 'pri'} grow" id="y">${esc(okLabel)}</button></div>`,
      s => { $('#n', s).onclick = () => { closeModal(); res(false); }; $('#y', s).onclick = () => { closeModal(); res(true); }; });
  });
}
const A = {};  /* actions */
A.undo = () => { const f = undoFn; undoFn = null; $('.toast')?.remove(); if (f) { f(); save(); render(); } };
document.addEventListener('click', e => {
  const t = e.target.closest('[data-a]'); if (!t) return;
  if (t.dataset.a === 'scrim') { if (e.target === t) closeModal(); return; }
  const f = A[t.dataset.a]; if (f) { e.preventDefault(); f(t.dataset, t); }
});

function crumb() {
  const r = route, top = { aujourdhui: '☀️ Aujourd’hui', calendrier: '📅 Calendrier', programme: '🧭 Programme', bilan: '📊 Bilans', plus: '☰ Plus' };
  if (top[r]) return top[r];
  const sub = { ames: '👥 Suivi des âmes', journal: '✍️ Journal', livres: '📚 Livres', evangelisation: '📣 Évangélisation', reglages: '⚙️ Paramètres', versets: '📜 Versets' };
  if (sub[r]) return '☰ Plus › ' + sub[r];
  if (r.startsWith('ame-')) return '☰ Plus › 👥 Suivi des âmes › fiche';
  if (r.startsWith('cat-')) { const c = cat(r.slice(4)); return '☰ Plus › ' + c.icon + ' ' + c.name; }
  return '';
}
function hdr(title, sub, right = '') {
  return `<div class="top"><div class="grow"><div class="crumb">📍 ${esc(crumb())}</div><h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div>${right}</div>`;
}
function monthNav(key) {
  return `<div class="row mb"><button class="iconbtn" data-a="mnav" data-k="${key}" data-d="-1" aria-label="Mois précédent">‹</button><div class="grow center"><b>${esc(monthLabel(ui[key]))}</b></div><button class="iconbtn" data-a="mnav" data-k="${key}" data-d="1" aria-label="Mois suivant">›</button></div>`;
}
A.mnav = d => { ui[d.k] = addMonths(ui[d.k], +d.d); render(); };
const back = (to, label = 'Retour') => `<button class="iconbtn" data-a="go" data-r="${to}" aria-label="${label}">←</button>`;
A.go = d => go(d.r);

const NAV = [['aujourdhui', '☀️', 'Aujourd’hui'], ['calendrier', '📅', 'Calendrier'], ['programme', '🧭', 'Programme'], ['bilan', '📊', 'Bilans'], ['plus', '☰', 'Plus']];
function renderNav() {
  const base = route.startsWith('cat-') || ['ames', 'journal', 'livres', 'evangelisation', 'reglages', 'versets'].includes(route) || route.startsWith('ame-') ? 'plus' : route;
  $('#nav').innerHTML = NAV.map(([r, i, l]) => `<a href="#${r}" class="${base === r ? 'on' : ''}"><span>${i}</span>${l}</a>`).join('');
}

function progBar(p, big) {
  const cls = p >= 100 ? 'ok' : p >= 50 ? '' : p > 0 ? 'warn' : '';
  return `<div class="bar ${cls}" ${big ? 'style="height:12px"' : ''}><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;
}

/* ---------- vue : aujourd'hui ---------- */
function actCard(a, date) {
  const fl = ui.flash === a.id + date;
  const e = entry(date, a.id), st = statusOf(a, date), t = targetFor(a, date), c = cat(a.cat);
  const m = measurable(a), q = e?.qty || 0;
  const pct = m ? Math.min(100, Math.round(q / t * 100)) : (st === 'realise' ? 100 : st === 'partiel' ? 50 : 0);
  const running = S.timer && S.timer.actId === a.id && S.timer.date === date;
  const times = (a.times || []).join(' · ');
  return `<div class="card act ${st === 'realise' ? 'done' : ''} ${fl ? 'flash' : ''}">
    <div class="ico">${c.icon}</div>
    <div class="grow" data-a="entry" data-id="${a.id}" data-date="${date}">
      <div class="name">${esc(a.name)}</div>
      <div class="small mute">${m ? `${fmt(q)} / ${fmt(t)} ${esc(a.unit)}` : esc(c.name)}${times ? ' · ⏰ ' + esc(times) : ''}</div>
      ${m ? `<div class="mt">${progBar(pct)}</div>` : ''}
      <div class="mt"><span class="pill ${st}">${STATUS[st]}</span>${m && q > 0 ? ` <span class="pill">${pct}%</span>` : ''}${e?.note ? ' <span class="pill">📝</span>' : ''}</div>
      ${running ? `<div class="mt row"><span class="timer" id="tm">00:00:00</span><button class="btn sm bad" data-a="tstop">Arrêter</button></div>` : ''}
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;align-items:center">
      <button class="check ${st === 'realise' ? 'on' : ''}" data-a="quick" data-id="${a.id}" data-date="${date}" aria-label="Marquer réalisé">✓</button>
      ${isTime(a.unit) && !S.timer ? `<button class="iconbtn" style="min-width:42px" data-a="tstart" data-id="${a.id}" data-date="${date}" aria-label="Chronomètre">⏱</button>` : ''}
    </div>
  </div>`;
}
function viewToday() {
  const date = ui.date, isT = date === today(), m = monthOf(date), prog = program(m);
  const list = planned(date), ds = dayStats(date, true);
  const extras = acts(m).filter(a => !isScheduled(a, date) && entry(date, a.id) && entry(date, a.id).status !== 'non_prevu' && (entry(date, a.id).qty > 0 || entry(date, a.id).status));
  const souls = S.souls.filter(s => s.next && !s.archived && (date === today() ? s.next <= date : s.next === date));
  let h = hdr(isT ? 'Aujourd’hui' : 'Programme du jour', dateLabel(date), '<img class="logo" src="icon-192.png" alt="">');
  h += `<div class="row mb"><button class="iconbtn" data-a="day" data-d="-1" aria-label="Jour précédent">‹</button><div class="grow center">${isT ? '' : '<button class="chip" data-a="day" data-d="0">Revenir à aujourd’hui</button>'}</div><button class="iconbtn" data-a="day" data-d="1" aria-label="Jour suivant">›</button></div>`;
  h += verseCard('general', date);
  if (!prog) {
    return h + `<div class="card empty"><span>🧭</span>Aucun programme pour ${esc(monthLabel(m))}.<div class="mt"><button class="btn pri" data-a="go" data-r="programme">Créer le programme du mois</button></div></div>` + soulsBlock(souls);
  }
  h += `<div class="card"><div class="row"><div class="grow"><div class="small mute">Progression du jour</div><div class="big">${ds.n ? Math.round(ds.pts / ds.n * 100) : 0}<span class="small mute"> %</span></div></div><div class="small mute" style="text-align:right">${ds.done} réalisée(s)<br>${ds.partial} partielle(s)<br>${list.length - ds.done - ds.partial} à faire / non faites</div></div><div class="mt">${progBar(ds.n ? ds.pts / ds.n * 100 : 0, 1)}</div></div>`;
  if (!list.length) h += `<div class="card empty"><span>🌿</span>Aucune activité prévue ce jour.</div>`;
  h += list.map(a => actCard(a, date)).join('');
  if (extras.length) h += `<h2 class="small mute mb">Hors programme</h2>` + extras.map(a => actCard(a, date)).join('');
  h += soulsBlock(souls);
  h += `<div class="row"><button class="btn grow" data-a="extra" data-date="${date}">＋ Activité hors programme</button><button class="btn pri grow" data-a="evening" data-date="${date}">🌙 Bilan du jour</button></div>`;
  return h;
}
function soulsBlock(souls) {
  if (!souls.length) return '';
  return `<div class="card"><h2>👥 Personnes à contacter</h2>${souls.map(s => `<div class="kv"><span>${esc(s.name)}</span><button class="btn sm" data-a="go" data-r="ame-${s.id}">Ouvrir</button></div>`).join('')}</div>`;
}
A.day = d => { ui.date = +d.d === 0 ? today() : addDays(ui.date, +d.d); render(); };
A.quick = d => {
  const f = findAct(d.id); if (!f) return;
  const prev = entry(d.date, d.id) ? clone(entry(d.date, d.id)) : undefined, st = statusOf(f.a, d.date);
  if (st === 'realise') {
    /* décocher : on retire aussi la quantité qui avait été remplie automatiquement */
    const patch = { status: null };
    if (prev?.auto) { patch.qty = prev.prevQty || undefined; patch.auto = undefined; patch.prevQty = undefined; }
    setEntry(d.date, d.id, patch);
    toast('Coche retirée : « ' + f.a.name + ' »', () => restoreEntry(d.date, d.id, prev));
  } else {
    const t = targetFor(f.a, d.date), q = prev?.qty || 0, fill = measurable(f.a) && q < t;
    setEntry(d.date, d.id, { status: 'realise', qty: measurable(f.a) ? Math.max(q, t) : prev?.qty, auto: fill || undefined, prevQty: fill && q ? q : undefined });
    toast('Marqué réalisé : « ' + f.a.name + ' »', () => restoreEntry(d.date, d.id, prev));
  }
  ui.flash = d.id + d.date; render();
};
A.tstart = d => timerStart(d.id, d.date);
A.tstop = () => timerStop();
A.entry = d => openEntry(d.id, d.date);
function openEntry(id, date) {
  const f = findAct(id); if (!f) return; const a = f.a;
  const e = entry(date, id) || {}, t = targetFor(a, date), m = measurable(a);
  let st = e.status || (e.qty > 0 ? 'encours' : null), touched = false;
  const sts = ['encours', 'realise', 'partiel', 'non_realise', 'non_prevu'];
  modal(`<h2>${cat(a.cat).icon} ${esc(a.name)}</h2><div class="small mute">${esc(dateLabel(date))}${m ? ' · objectif ' + fmt(t) + ' ' + esc(a.unit) : ''}${a.desc ? '<br>' + esc(a.desc) : ''}${a.cat === 'jeune' && (a.ftype || a.subject) ? '<br>Jeûne : ' + esc(a.ftype || '') + (a.subject ? ' — ' + esc(a.subject) : '') : ''}</div>
    <label class="f">Statut</label><div class="chips" id="sts">${sts.map(s => `<button class="chip s-${s}" data-s="${s}">${s === 'non_prevu' ? 'Dispensé / non prévu' : STATUS[s]}</button>`).join('')}</div>
    ${m ? `<label class="f">Quantité réellement effectuée (${esc(a.unit)})</label><input type="number" inputmode="decimal" step="any" id="qty" value="${e.qty ? e.qty : ''}" placeholder="0"><div class="chips mt"><button class="chip" data-add="${a.unit && /^min/i.test(a.unit) ? 15 : 0.5}">+${/^min/i.test(a.unit) ? '15' : '0,5'}</button><button class="chip" data-add="${/^min/i.test(a.unit) ? 30 : 1}">+${/^min/i.test(a.unit) ? '30' : '1'}</button><button class="chip" data-full="1">= objectif</button></div>` : ''}
    <label class="f">${a.cat === 'meditation' || a.cat === 'bible' ? 'Passages médités, enseignements et révélations' : a.cat === 'formation' ? 'Connaissances acquises' : 'Notes'}</label><textarea id="note">${esc(e.note || '')}</textarea>
    <div class="row mt"><button class="btn bad" id="del">Effacer</button><button class="btn grow" id="cancel">Annuler</button><button class="btn pri grow" id="ok">Enregistrer</button></div>`, s => {
    const paint = () => s.querySelectorAll('#sts .chip').forEach(c => c.classList.toggle('on', c.dataset.s === st));
    paint();
    s.querySelectorAll('#sts .chip').forEach(c => c.onclick = () => { touched = true; st = st === c.dataset.s ? null : c.dataset.s; paint(); });
    const q = $('#qty', s);
    s.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { q.value = fmt(num(q.value) + +b.dataset.add).replace(',', '.'); });
    s.querySelectorAll('[data-full]').forEach(b => b.onclick = () => { q.value = t; });
    $('#cancel', s).onclick = closeModal;
    $('#del', s).onclick = () => { clearEntry(date, id); closeModal(); render(); };
    $('#ok', s).onclick = () => {
      const qty = q ? num(q.value) : e.qty;
      let status = st;
      if (m && qty > 0 && (!touched || !status) && status !== 'non_prevu' && status !== 'non_realise') status = qty >= t ? 'realise' : (status === 'encours' ? 'encours' : 'partiel');
      if (status === 'realise' && m && !qty) { /* validé sans quantité : objectif atteint */ }
      const prevE = entry(date, id) ? clone(entry(date, id)) : undefined;
      setEntry(date, id, { status, qty: qty || undefined, auto: undefined, prevQty: undefined, note: $('#note', s).value.trim() || undefined });
      toast('Enregistré', () => restoreEntry(date, id, prevE));
      ui.flash = id + date; closeModal(); render();
    };
  });
}
A.extra = d => {
  const m = monthOf(d.date), list = acts(m).filter(a => !isScheduled(a, d.date) && !entry(d.date, a.id));
  if (!list.length) { toast('Aucune autre activité dans le programme de ce mois.'); return; }
  modal(`<h2>Activité hors programme</h2><div class="small mute mb">Faite un jour où elle n’était pas prévue : elle compte dans vos totaux, jamais comme un échec.</div>` +
    list.map(a => `<button class="btn block mb" style="text-align:left" data-a="entry" data-id="${a.id}" data-date="${d.date}">${cat(a.cat).icon} ${esc(a.name)}</button>`).join(''));
};
A.evening = d => {
  const date = d.date, list = planned(date), ds = dayStats(date, true), m = monthOf(date);
  const pray = acts(m).filter(a => a.cat === 'priere' && isTime(a.unit)).reduce((s, a) => s + toHours(entry(date, a.id)?.qty || 0, a.unit), 0);
  const other = acts(m).filter(a => a.cat !== 'priere' && isTime(a.unit)).reduce((s, a) => s + toHours(entry(date, a.id)?.qty || 0, a.unit), 0);
  const c = k => list.filter(a => { const p = points(a, date); return k === 'r' ? p >= 1 : k === 'p' ? p > 0 && p < 1 : k === 'n' ? p === 0 : false; }).length;
  modal(`<h2>🌙 Bilan du jour</h2><div class="small mute mb">${esc(dateLabel(date))}</div>
    <div class="card"><div class="kv"><span>Activités prévues</span><b>${list.length}</b></div><div class="kv"><span>Réalisées</span><b>${c('r')}</b></div><div class="kv"><span>Partiellement réalisées</span><b>${c('p')}</b></div><div class="kv"><span>Non réalisées / non validées</span><b>${c('n')}</b></div>
    <div class="kv"><span>Temps de prière</span><b>${fmt(pray)} h</b></div><div class="kv"><span>Autres activités chronométrables</span><b>${fmt(other)} h</b></div><div class="kv"><span>Taux de réalisation</span><b>${ds.n ? Math.round(ds.pts / ds.n * 100) + ' %' : '—'}</b></div></div>
    ${list.map(a => { const st = statusOf(a, date); return `<div class="row mb"><div class="grow small">${cat(a.cat).icon} ${esc(a.name)}</div><span class="pill ${st}">${STATUS[st]}</span><button class="btn sm" data-a="entry" data-id="${a.id}" data-date="${date}">Modifier</button></div>`; }).join('')}
    <div class="small mute mt">« Clôturer » marque comme <b>non réalisées</b> les activités prévues restées sans validation (ou partielles si une quantité est saisie).</div>
    <div class="row mt"><button class="btn grow" data-a="closem">Fermer</button><button class="btn pri grow" data-a="closeday" data-date="${date}">Clôturer la journée</button></div>`);
};
A.closem = () => closeModal();
A.closeday = d => {
  const snap = S.logs[d.date] ? clone(S.logs[d.date]) : null;
  for (const a of planned(d.date)) {
    const e = entry(d.date, a.id), st = e?.status;
    if (!st || st === 'encours') setEntry(d.date, a.id, { status: e?.qty > 0 ? 'partiel' : 'non_realise' });
  }
  closeModal(); toast('Journée clôturée.', () => { if (snap) S.logs[d.date] = snap; else delete S.logs[d.date]; }); render();
};

/* ---------- vue : calendrier ---------- */
function viewCalendar() {
  const m = ui.calMonth, [y, mo] = m.split('-').map(Number), first = new Date(y, mo - 1, 1).getDay(), off = (first + 6) % 7;
  const order = [1, 2, 3, 4, 5, 6, 0];
  let h = hdr('Calendrier', 'Touchez un jour pour voir son programme') + monthNav('calMonth');
  h += `<div class="card"><div class="cal">${order.map(i => `<div class="h">${DOW1[i]}</div>`).join('')}${Array(off).fill('<button class="blank"></button>').join('')}`;
  for (let d = 1; d <= daysInMonth(m); d++) {
    const date = `${m}-${pad(d)}`, ds = dayStats(date, false), pl = planned(date).length;
    let cls = pl ? 'plan' : '';
    if (ds.n) cls = ds.pct >= 100 ? 'ok' : ds.pct >= 50 ? 'warn' : 'bad';
    h += `<button class="${date === today() ? 'today' : ''} ${date === ui.date ? 'sel' : ''}" data-a="opday" data-date="${date}">${d}<span class="dot ${cls}"></span></button>`;
  }
  h += `</div><div class="legend"><span><i style="background:var(--ok)"></i>100 %</span><span><i style="background:var(--warn)"></i>50–99 %</span><span><i style="background:var(--bad)"></i>moins de 50 %</span><span><i style="background:var(--line)"></i>prévu, à venir</span></div></div>`;
  if (!program(m)) h += `<div class="card empty">Aucun programme pour ce mois.<div class="mt"><button class="btn pri" data-a="newprog" data-m="${m}">Créer le programme</button></div></div>`;
  return h;
}
A.opday = d => { ui.date = d.date; go('aujourdhui'); };

/* ---------- vue : programme mensuel ---------- */
function schedText(a) {
  const s = a.sched || {};
  if (s.type === 'days') return s.days.length === 7 ? 'Tous les jours' : s.days.length ? s.days.slice().sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map(i => DOW[i].slice(0, 3) + '.').join(' ') : 'Aucun jour';
  if (s.type === 'every') return `Tous les ${s.n} jours`;
  if (s.type === 'lastwd') return `Dernier ${DOW[s.wd]} du mois`;
  if (s.type === 'dates') return (s.dates || []).length ? (s.dates.length > 3 ? s.dates.length + ' dates' : s.dates.map(shortDate).join(', ')) : 'Aucune date';
  return '';
}
function viewProgram() {
  const m = ui.month, prog = program(m);
  let h = hdr('Programme', 'Vos objectifs du mois') + monthNav('month');
  if (!prog) {
    const others = Object.keys(S.programs).filter(k => k !== m).sort().reverse();
    h += `<div class="card empty"><span>🧭</span>Aucun programme pour ${esc(monthLabel(m))}.<br><span class="small">Rien n’est reconduit automatiquement : vous décidez de vos objectifs.</span><div class="mt"><button class="btn pri" data-a="newprog" data-m="${m}">Créer un programme vide</button></div>${others.length ? `<div class="mt"><label class="f">Ou partir d’un ancien programme (copie, modifiable)</label><select id="copyfrom">${others.map(k => `<option value="${k}">${esc(monthLabel(k))}</option>`).join('')}</select><button class="btn block mt" data-a="copyprog" data-m="${m}">Copier et modifier</button></div>` : ''}</div>`;
    return h;
  }
  h += `<div class="row mb"><button class="btn pri grow" data-a="editact" data-m="${m}">＋ Ajouter une activité</button></div>`;
  if (!prog.activities.length) h += `<div class="card empty">Programme vide. Ajoutez votre première activité : prière, méditation, jeûne…</div>`;
  const groups = {};
  prog.activities.forEach(a => (groups[a.cat] = groups[a.cat] || []).push(a));
  for (const cid in groups) {
    const c = cat(cid);
    h += `<h2 class="small mute mb">${c.icon} ${esc(c.name)}</h2>` + groups[cid].map(a => `<div class="card act" data-a="editact" data-m="${m}" data-id="${a.id}"><div class="grow"><div class="name">${esc(a.name)}</div><div class="small mute">${measurable(a) ? fmt(a.target) + ' ' + esc(a.unit) + ' · ' : ''}${esc(schedText(a))}${a.times?.length ? ' · ⏰ ' + esc(a.times.join(', ')) : ''}</div></div><span class="mute">✎</span></div>`).join('');
  }
  h += `<div class="small mute center mt">Les programmes passés restent consultables dans les bilans.</div>`;
  return h;
}
A.newprog = d => { S.programs[d.m] = { activities: [] }; save(); ui.month = d.m; go('programme'); render(); };
A.copyprog = d => {
  const src = $('#copyfrom')?.value; if (!src) return;
  S.programs[d.m] = { activities: clone(S.programs[src].activities).map(a => { a.id = uid(); a.since = defaultSince(d.m); if (a.sched?.type === 'dates') a.sched.dates = a.sched.dates.map(x => d.m + x.slice(7)).filter(x => parse(x).getMonth() + 1 === +d.m.slice(5)); if (a.sched?.type === 'every') delete a.sched.start; return a; }) };
  save(); render(); toast('Programme copié : ajustez-le à votre convenance.');
};
A.editact = d => openActEditor(d.m, d.id);

const defaultSince = m => { const t = today(), f = m + '-01'; return monthOf(t) === m ? t : f; };
function openActEditor(m, id) {
  const ex = id ? acts(m).find(a => a.id === id) : null;
  const a = ex ? clone(ex) : { since: defaultSince(m), id: uid(), name: '', cat: 'priere', desc: '', unit: '', target: 0, sched: { type: 'days', days: [0, 1, 2, 3, 4, 5, 6] }, times: [], remind: true, dayTargets: {} };
  a.sched = a.sched || { type: 'days', days: [] };
  const orderDays = [1, 2, 3, 4, 5, 6, 0];
  modal(`<h2>${ex ? 'Modifier l’activité' : 'Nouvelle activité'}</h2>
    <label class="f">Nom</label><input type="text" id="e-name" value="${esc(a.name)}" placeholder="Ex. Prière du matin">
    <label class="f">Catégorie</label><div class="row"><select id="e-cat" class="grow">${S.cats.map(c => `<option value="${c.id}" ${c.id === a.cat ? 'selected' : ''}>${c.icon} ${esc(c.name)}</option>`).join('')}</select><button class="btn" id="e-newcat">＋</button></div>
    <label class="f">Description (facultatif)</label><input type="text" id="e-desc" value="${esc(a.desc)}">
    <div id="e-fast" ${a.cat === 'jeune' ? '' : 'hidden'}><label class="f">Type de jeûne</label><input type="text" id="e-ftype" value="${esc(a.ftype || '')}" placeholder="Ex. sec, eau seule, jusqu’à 15 h"><label class="f">Sujet / objectif spirituel</label><input type="text" id="e-subject" value="${esc(a.subject || '')}"></div>
    <div class="row"><div class="grow"><label class="f">Unité (vide = simple validation)</label><input type="text" id="e-unit" list="units" value="${esc(a.unit)}" placeholder="h, min, pages…"><datalist id="units"><option>h</option><option>min</option><option>pages</option><option>chapitres</option><option>séances</option><option>personnes</option></datalist></div><div class="grow"><label class="f">Objectif par jour prévu</label><input type="number" inputmode="decimal" step="any" id="e-target" value="${a.target || ''}"></div></div>
    <label class="f">Fréquence</label><select id="e-type"><option value="days">Jours de la semaine</option><option value="every">Tous les N jours</option><option value="lastwd">Dernier jour de la semaine du mois</option><option value="dates">Dates précises (ponctuel)</option></select>
    <div id="s-days" class="mt"><div class="chips">${orderDays.map(i => `<button class="chip" data-day="${i}">${DOW[i].slice(0, 3)}.</button>`).join('')}</div>
      <label class="f">Objectif différent selon le jour (facultatif)</label><div class="row" style="flex-wrap:wrap">${orderDays.map(i => `<div style="width:calc(25% - 8px)"><div class="tiny mute">${DOW[i].slice(0, 3)}.</div><input type="number" inputmode="decimal" step="any" data-dt="${i}" value="${a.dayTargets?.[i] || ''}" placeholder="—"></div>`).join('')}</div></div>
    <div id="s-every" class="mt" hidden><label class="f">Tous les … jours</label><input type="number" id="e-n" min="1" value="${a.sched.n || 2}"></div>
    <div id="s-lastwd" class="mt" hidden><label class="f">Jour</label><select id="e-wd">${orderDays.map(i => `<option value="${i}" ${a.sched.wd === i ? 'selected' : ''}>${DOW[i]}</option>`).join('')}</select></div>
    <div id="s-dates" class="mt" hidden><div class="row"><input type="date" id="e-date" class="grow"><button class="btn" id="e-adddate">Ajouter</button></div><div class="chips mt" id="e-dates"></div></div>
    <label class="f">Compter à partir du</label><input type="date" id="e-since" value="${esc(a.since || m + '-01')}"><div class="tiny mute">Les jours avant cette date ne comptent pas dans vos statistiques.</div>
    <label class="f">Heures (séparées par des virgules, ex. 05:00, 12:00)</label><input type="text" id="e-times" value="${esc((a.times || []).join(', '))}" placeholder="HH:MM">
    <label class="row mt"><input type="checkbox" id="e-remind" ${a.remind ? 'checked' : ''} style="width:22px;height:22px"> <span>Me rappeler ce jour-là</span></label>
    <div class="row mt">${ex ? '<button class="btn bad" id="e-del">Supprimer</button>' : ''}<button class="btn grow" id="e-cancel">Annuler</button><button class="btn pri grow" id="e-ok">Enregistrer</button></div>`, s => {
    const days = new Set(a.sched.type === 'days' ? a.sched.days : [1, 2, 3, 4, 5, 6, 0]);
    let dates = (a.sched.dates || []).slice();
    const sel = $('#e-type', s); sel.value = a.sched.type || 'days';
    const paintDays = () => s.querySelectorAll('[data-day]').forEach(b => b.classList.toggle('on', days.has(+b.dataset.day)));
    const paintDates = () => { $('#e-dates', s).innerHTML = dates.sort().map(x => `<button class="chip on" data-rm="${x}">${esc(shortDate(x))} ✕</button>`).join('') || '<span class="small mute">Aucune date</span>'; s.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { dates = dates.filter(x => x !== b.dataset.rm); paintDates(); }); };
    const sect = () => ['days', 'every', 'lastwd', 'dates'].forEach(k => $('#s-' + k, s).hidden = sel.value !== k);
    paintDays(); paintDates(); sect(); sel.onchange = sect;
    s.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { const i = +b.dataset.day; days.has(i) ? days.delete(i) : days.add(i); paintDays(); });
    $('#e-adddate', s).onclick = () => { const v = $('#e-date', s).value; if (v && !dates.includes(v)) { dates.push(v); paintDates(); } };
    $('#e-cat', s).onchange = () => { $('#e-fast', s).hidden = $('#e-cat', s).value !== 'jeune'; };
    $('#e-newcat', s).onclick = () => newCatDialog(m, id, s);
    $('#e-cancel', s).onclick = closeModal;
    if ($('#e-del', s)) $('#e-del', s).onclick = async () => {
      if (!await ask('Supprimer cette activité et ses enregistrements de ce mois ?', 'Supprimer', true)) return;
      S.programs[m].activities = S.programs[m].activities.filter(x => x.id !== id);
      for (const d in S.logs) if (d.startsWith(m) && S.logs[d][id]) clearEntry(d, id);
      save(); closeModal(); render();
    };
    $('#e-ok', s).onclick = () => {
      const name = $('#e-name', s).value.trim(); if (!name) { toast('Donnez un nom à l’activité.'); return; }
      const unit = $('#e-unit', s).value.trim(), target = num($('#e-target', s).value);
      if (unit && !(target > 0)) { toast('Indiquez un objectif, ou videz l’unité pour une simple validation.'); return; }
      const type = sel.value; let sched;
      if (type === 'days') sched = { type, days: [...days] };
      else if (type === 'every') sched = { type, n: Math.max(1, Math.round(num($('#e-n', s).value)) || 1), start: m + '-01' };
      else if (type === 'lastwd') sched = { type, wd: +$('#e-wd', s).value };
      else sched = { type, dates: dates.filter(x => x.startsWith(m)) };
      if (type === 'dates' && dates.some(x => !x.startsWith(m))) toast('Les dates hors de ce mois ont été ignorées.');
      const dayTargets = {}; s.querySelectorAll('[data-dt]').forEach(i => { const v = num(i.value); if (v > 0 && type === 'days') dayTargets[i.dataset.dt] = v; });
      const times = $('#e-times', s).value.split(/[,;\s]+/).map(x => x.trim()).filter(x => /^\d{1,2}[:h]\d{2}$/.test(x)).map(x => { const [h, mi] = x.split(/[:h]/); return pad(+h) + ':' + mi; });
      Object.assign(a, { since: $('#e-since', s).value && $('#e-since', s).value.startsWith(m) ? $('#e-since', s).value : m + '-01', name, cat: $('#e-cat', s).value, desc: $('#e-desc', s).value.trim(), unit, target: unit ? target : 0, sched, dayTargets, times, remind: $('#e-remind', s).checked, ftype: $('#e-ftype', s).value.trim(), subject: $('#e-subject', s).value.trim() });
      const list = S.programs[m].activities, i = list.findIndex(x => x.id === a.id);
      i >= 0 ? list[i] = a : list.push(a);
      save(); closeModal(); render(); scheduleReminders();
    };
  });
}
function newCatDialog(m, id, prev) {
  modal(`<h2>Nouvelle catégorie</h2><label class="f">Nom</label><input type="text" id="c-name"><label class="f">Icône (un emoji)</label><input type="text" id="c-ico" value="🔹" maxlength="4"><div class="row mt"><button class="btn grow" id="c-no">Annuler</button><button class="btn pri grow" id="c-ok">Créer</button></div>`, s => {
    $('#c-no', s).onclick = closeModal;
    $('#c-ok', s).onclick = () => {
      const name = $('#c-name', s).value.trim(); if (!name) return;
      const c = { id: 'c' + uid(), name, icon: $('#c-ico', s).value.trim() || '🔹' }; S.cats.push(c); save(); closeModal(); toast('Catégorie créée. Rouvrez l’activité pour la choisir.'); render();
    };
  });
}

/* ---------- vue : bilans ---------- */
function viewStats() {
  const m = ui.statMonth, prog = program(m);
  let h = hdr('Bilans', 'Des chiffres honnêtes, tirés de vos saisies') + monthNav('statMonth');
  if (!prog) return h + `<div class="card empty"><span>📊</span>Aucun programme pour ce mois.</div>`;
  const r = monthReport(m), ms = r.ms;
  const counted = ms.days.filter(d => d.n).length;
  const perfect = ms.days.filter(d => d.n && d.pct >= 100).length;
  h += `<div class="card"><div class="small mute">Taux global de réalisation</div><div class="big">${r.pct ?? '—'}${r.pct !== null ? '<span class="small mute"> %</span>' : ''}</div><div class="mt">${progBar(r.pct || 0, 1)}</div>
    <div class="small mute mt">Calculé sur ${counted} jour(s) écoulé(s) ayant au moins une activité prévue : ${perfect} jour(s) entièrement réalisé(s). Les jours à venir, les jours « non prévus » et les jours dispensés ne comptent pas ; une activité non validée dans le passé compte pour zéro.</div></div>`;
  h += `<div class="card"><h2>Jour par jour</h2><div class="chart">${ms.days.map(d => `<div class="${d.n ? (d.pct >= 100 ? 'ok' : d.pct >= 50 ? 'warn' : 'bad') : ''}" style="height:${d.n ? Math.max(3, d.pct) : 2}%" title="${shortDate(d.date)}"></div>`).join('')}</div><div class="row small mute"><span class="grow">1</span><span>${daysInMonth(m)}</span></div></div>`;
  h += `<div class="card"><h2>Par activité</h2>${ms.acts.length ? ms.acts.map(x => `<div class="mb"><div class="row"><div class="grow">${cat(x.a.cat).icon} ${esc(x.a.name)}</div><b>${x.pct === null ? '—' : x.pct + ' %'}</b></div>${progBar(x.pct || 0)}<div class="tiny mute">${x.n} jour(s) comptés : ${x.done} complet(s), ${x.partial} partiel(s), ${x.missed} manqué(s)${x.skipped ? ', ' + x.skipped + ' dispensé(s)' : ''}${x.qty ? ' · total saisi : ' + fmt(x.qty) + ' ' + esc(x.a.unit) : ''}${x.extra ? ' (dont ' + fmt(x.extra) + ' hors programme)' : ''}</div></div>`).join('') : '<div class="mute small">Aucune activité.</div>'}</div>`;
  h += `<div class="card"><h2>Rapport du mois</h2>
    <div class="kv"><span>1. Bilan général</span><b>${r.pct ?? '—'}${r.pct !== null ? ' %' : ''}</b></div>
    <div class="kv"><span>2. Heures de prière</span><b>${fmt(r.prayerH)} h${r.prayerTarget ? ' / ' + fmt(r.prayerTarget) + ' h visées' : ''}</b></div>
    <div class="kv"><span>3. Jours de méditation</span><b>${r.medDays}</b></div>
    <div class="kv"><span>4. Jours de lecture biblique</span><b>${r.bibleDays}</b></div>
    <div class="kv"><span>5. Jeûnes</span><b>${r.fasts.ok} complet(s) · ${r.fasts.part} partiel(s) · ${r.fasts.no} non fait(s)</b></div>
    <div class="kv"><span>6. Évangélisation</span><b>${r.evgOut} sortie(s) · ${r.met} rencontrée(s) · ${r.evgd} évangélisée(s)</b></div>
    <div class="kv"><span>7. Personnes suivies</span><b>${r.soulsN} personne(s) · ${r.contacts} contact(s)</b></div>
    <div class="kv"><span>8. Enseignements terminés</span><b>${r.formDone}${r.formQty ? ' · ' + fmt(r.formQty) + ' h' : ''}</b></div>
    <div class="kv"><span>9. Livres</span><b>${r.pages} page(s) · ${r.finished.length} terminé(s)</b></div>
    <div class="kv"><span>10. Taux global</span><b>${r.pct ?? '—'}${r.pct !== null ? ' %' : ''}</b></div></div>`;
  const all = Object.keys(S.programs).sort();
  if (all.length > 1) h += `<div class="card"><h2>Comparer les mois</h2>${all.map(k => { const p = monthStats(k).pct; return `<div class="mb" data-a="stm" data-m="${k}" style="cursor:pointer"><div class="row"><div class="grow">${esc(monthLabel(k))}</div><b>${p === null ? '—' : p + ' %'}</b></div>${progBar(p || 0)}</div>`; }).join('')}</div>`;
  return h;
}
A.stm = d => { ui.statMonth = d.m; render(); };

/* ---------- vues : rubriques ---------- */
let lastModule = '';
function viewPlus() {
  const items = [['cat-priere', '🙏', 'Vie de prière'], ['cat-meditation', '📖', 'Méditation'], ['cat-bible', '✝️', 'Lecture biblique'], ['cat-jeune', '🕊️', 'Jeûne'], ['evangelisation', '📣', 'Évangélisation'], ['ames', '👥', 'Suivi des âmes'], ['cat-formation', '🎓', 'Formations'], ['livres', '📚', 'Livres'], ['cat-retraite', '⛰️', 'Retraites'], ['versets', '📜', 'Versets'], ['journal', '✍️', 'Journal'], ['reglages', '⚙️', 'Paramètres']];
  const custom = S.cats.filter(c => !DEFAULT_CATS.some(d => d.id === c.id)).map(c => ['cat-' + c.id, c.icon, c.name]);
  return hdr('Plus') + `<div class="grid">${items.concat(custom).map(([r, i, l]) => `<a class="tile ${r === ui.lastMod ? 'last' : ''}" href="#${r}"><span>${i}</span>${esc(l)}</a>`).join('')}</div>`;
}
function viewCat(id) {
  const c = cat(id), m = monthOf(today());
  let h = hdr(c.icon + ' ' + c.name, monthLabel(ui.statMonth === m ? m : m), back('plus'));
  h += verseCard(VERSES[id] ? id : 'general');
  const list = acts(m).filter(a => a.cat === id);
  const ms = program(m) ? monthStats(m) : null;
  if (!list.length) h += `<div class="card empty">Aucune activité « ${esc(c.name)} » dans le programme de ${esc(monthLabel(m))}.<div class="mt"><button class="btn pri" data-a="go" data-r="programme">Ouvrir le programme</button></div></div>`;
  list.forEach(a => {
    const r = ms.acts.find(x => x.a.id === a.id);
    h += `<div class="card"><div class="row"><div class="grow"><div class="name"><b>${esc(a.name)}</b></div><div class="small mute">${measurable(a) ? fmt(a.target) + ' ' + esc(a.unit) + ' · ' : ''}${esc(schedText(a))}</div></div><b>${r.pct === null ? '—' : r.pct + ' %'}</b></div>${progBar(r.pct || 0)}<div class="small mute mt">Total du mois : ${fmt(r.qty)} ${esc(a.unit)} · ${r.done} complet(s), ${r.partial} partiel(s), ${r.missed} manqué(s)</div></div>`;
  });
  if (id === 'priere') {
    const t = S.timer; const f = t && findAct(t.actId);
    h += `<div class="card"><h2>⏱ Chronomètre</h2>${t && f ? `<div class="row"><span class="timer" id="tm">00:00:00</span><span class="grow small mute">${esc(f.a.name)}</span><button class="btn bad" data-a="tstop">Arrêter</button></div>` : list.filter(a => isTime(a.unit)).length ? list.filter(a => isTime(a.unit)).map(a => `<button class="btn block mb" data-a="tstart" data-id="${a.id}" data-date="${today()}">▶ Démarrer : ${esc(a.name)}</button>`).join('') : '<div class="small mute">Ajoutez une activité de prière mesurée en h ou min pour utiliser le chronomètre.</div>'}</div>`;
  }
  const hist = []; for (const d of Object.keys(S.logs).sort().reverse()) for (const k in S.logs[d]) { const f = findAct(k); if (f && f.a.cat === id && (S.logs[d][k].note || S.logs[d][k].qty || S.logs[d][k].status)) hist.push({ d, f, e: S.logs[d][k] }); }
  h += `<div class="card"><h2>Historique</h2>${hist.length ? hist.slice(0, 40).map(x => `<div class="kv" style="display:block"><div class="row"><span class="grow small"><b>${esc(shortDate(x.d))}</b> · ${esc(x.f.a.name)}</span><span class="pill ${x.e.status || 'encours'}">${STATUS[x.e.status || 'encours']}</span></div>${x.e.qty ? `<div class="small">${fmt(x.e.qty)} ${esc(x.f.a.unit)}</div>` : ''}${x.e.note ? `<div class="small mute">${esc(x.e.note)}</div>` : ''}</div>`).join('') : '<div class="small mute">Rien d’enregistré pour l’instant.</div>'}</div>`;
  return h;
}

/* suivi des âmes */
function viewSouls() {
  const list = S.souls.filter(s => !s.archived).sort((a, b) => (a.next || '9').localeCompare(b.next || '9'));
  let h = hdr('Suivi des âmes', list.length + ' personne(s)', back('plus') ) + verseCard('ames') + `<button class="btn pri block mb" data-a="editsoul">＋ Ajouter une personne</button>`;
  if (!list.length) h += `<div class="card empty"><span>👥</span>Ajoutez les personnes que vous accompagnez.</div>`;
  h += list.map(s => { const late = s.next && s.next < today(); return `<div class="card act" data-a="go" data-r="ame-${s.id}"><div class="grow"><div class="name">${esc(s.name)}</div><div class="small mute">${s.next ? (late ? '⚠️ En retard : ' : 'Prochain suivi : ') + esc(shortDate(s.next)) : 'Pas de suivi programmé'} · ${(s.contacts || []).length} échange(s)</div></div><span class="mute">›</span></div>`; }).join('');
  return h;
}
function viewSoul(id) {
  const s = S.souls.find(x => x.id === id); if (!s) return hdr('Introuvable', '', back('ames'));
  let h = hdr(s.name, s.contact || '', back('ames') + `<button class="iconbtn" data-a="editsoul" data-id="${s.id}">✎</button>`);
  h += `<div class="card"><div class="kv"><span>Premier contact</span><b>${s.first ? esc(dateLabel(s.first)) : '—'}</b></div><div class="kv"><span>Prochain suivi</span><b>${s.next ? esc(dateLabel(s.next)) : '—'}</b></div>${s.obs ? `<div class="small mute mt">${esc(s.obs)}</div>` : ''}</div>`;
  h += `<button class="btn pri block mb" data-a="addcontact" data-id="${s.id}">＋ Enregistrer un échange</button><div class="card"><h2>Historique</h2>${(s.contacts || []).length ? s.contacts.slice().sort((a, b) => b.date.localeCompare(a.date)).map(c => `<div class="kv" style="display:block"><div class="row"><b class="small grow">${esc(shortDate(c.date))} · ${esc(c.type)}</b><button class="btn sm bad" data-a="delcontact" data-id="${s.id}" data-cid="${c.id}" aria-label="Retirer cet échange">✕</button></div>${c.note ? `<div class="small mute">${esc(c.note)}</div>` : ''}</div>`).join('') : '<div class="small mute">Aucun échange enregistré.</div>'}</div>`;
  return h;
}
A.editsoul = d => {
  const s = d.id ? S.souls.find(x => x.id === d.id) : { id: uid(), name: '', contact: '', first: today(), next: '', obs: '', contacts: [] };
  modal(`<h2>${d.id ? 'Modifier' : 'Nouvelle personne'}</h2><label class="f">Nom</label><input type="text" id="s-name" value="${esc(s.name)}"><label class="f">Coordonnées (facultatif)</label><input type="text" id="s-contact" value="${esc(s.contact)}"><label class="f">Date du premier contact</label><input type="date" id="s-first" value="${esc(s.first)}"><label class="f">Prochain suivi</label><input type="date" id="s-next" value="${esc(s.next)}"><label class="f">Observations</label><textarea id="s-obs">${esc(s.obs)}</textarea>
    <div class="row mt">${d.id ? '<button class="btn bad" id="s-del">Supprimer</button>' : ''}<button class="btn grow" id="s-no">Annuler</button><button class="btn pri grow" id="s-ok">Enregistrer</button></div>`, m => {
    $('#s-no', m).onclick = closeModal;
    if ($('#s-del', m)) $('#s-del', m).onclick = async () => { if (await ask('Supprimer cette personne et son historique ?', 'Supprimer', true)) { S.souls = S.souls.filter(x => x.id !== s.id); save(); closeModal(); go('ames'); render(); } };
    $('#s-ok', m).onclick = () => {
      const name = $('#s-name', m).value.trim(); if (!name) return;
      Object.assign(s, { name, contact: $('#s-contact', m).value.trim(), first: $('#s-first', m).value, next: $('#s-next', m).value, obs: $('#s-obs', m).value.trim() });
      if (!d.id) S.souls.push(s); save(); closeModal(); render(); scheduleReminders();
    };
  });
};
A.delcontact = d => {
  const s = S.souls.find(x => x.id === d.id); if (!s) return;
  const i = s.contacts.findIndex(c => c.id === d.cid); if (i < 0) return;
  const [c] = s.contacts.splice(i, 1); save(); render();
  toast('Échange retiré', () => { s.contacts.splice(i, 0, c); });
};
A.addcontact = d => {
  const s = S.souls.find(x => x.id === d.id);
  modal(`<h2>Échange avec ${esc(s.name)}</h2><label class="f">Date</label><input type="date" id="k-date" value="${today()}"><label class="f">Type</label><select id="k-type"><option>Appel</option><option>Visite</option><option>Message</option><option>Rencontre à l’église</option></select><label class="f">Observations</label><textarea id="k-note"></textarea><label class="f">Prochain suivi</label><input type="date" id="k-next" value="${esc(s.next || '')}"><div class="row mt"><button class="btn grow" id="k-no">Annuler</button><button class="btn pri grow" id="k-ok">Enregistrer</button></div>`, m => {
    $('#k-no', m).onclick = closeModal;
    $('#k-ok', m).onclick = () => { (s.contacts = s.contacts || []).push({ id: uid(), date: $('#k-date', m).value || today(), type: $('#k-type', m).value, note: $('#k-note', m).value.trim() }); s.next = $('#k-next', m).value; save(); closeModal(); render(); scheduleReminders(); };
  });
};

/* journal */
function viewJournal() {
  const q = ui.q.toLowerCase();
  const list = S.journal.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).filter(n => !q || (n.title + ' ' + n.text).toLowerCase().includes(q));
  return hdr('Journal spirituel', '', back('plus')) + verseCard('journal') + `<button class="btn pri block mb" data-a="editnote">＋ Nouvelle note</button><input type="text" id="q" placeholder="Rechercher…" value="${esc(ui.q)}" class="mb">` +
    (list.length ? list.map(n => `<div class="card" data-a="editnote" data-id="${n.id}"><div class="small mute">${esc(dateLabel(n.date))}</div><div class="name"><b>${esc(n.title || 'Sans titre')}</b></div><div class="small mute" style="white-space:pre-wrap">${esc(n.text.slice(0, 160))}${n.text.length > 160 ? '…' : ''}</div></div>`).join('') : `<div class="card empty"><span>✍️</span>${q ? 'Aucun résultat.' : 'Écrivez vos méditations, leçons, témoignages…'}</div>`);
}
A.editnote = d => {
  const n = d.id ? S.journal.find(x => x.id === d.id) : { id: uid(), date: today(), title: '', text: '' };
  modal(`<h2>${d.id ? 'Modifier la note' : 'Nouvelle note'}</h2><label class="f">Date</label><input type="date" id="n-date" value="${esc(n.date)}"><label class="f">Titre</label><input type="text" id="n-title" value="${esc(n.title)}"><label class="f">Texte</label><textarea id="n-text" style="min-height:200px">${esc(n.text)}</textarea><div class="row mt">${d.id ? '<button class="btn bad" id="n-del">Supprimer</button>' : ''}<button class="btn grow" id="n-no">Annuler</button><button class="btn pri grow" id="n-ok">Enregistrer</button></div>`, m => {
    $('#n-no', m).onclick = closeModal;
    if ($('#n-del', m)) $('#n-del', m).onclick = async () => { if (await ask('Supprimer cette note ?', 'Supprimer', true)) { S.journal = S.journal.filter(x => x.id !== n.id); save(); closeModal(); render(); } };
    $('#n-ok', m).onclick = () => { const text = $('#n-text', m).value.trim(), title = $('#n-title', m).value.trim(); if (!text && !title) return; Object.assign(n, { date: $('#n-date', m).value || today(), title, text }); if (!d.id) S.journal.push(n); save(); closeModal(); render(); };
  });
};

/* livres */
function viewBooks() {
  const list = S.books.slice().sort((a, b) => (a.finished ? 1 : 0) - (b.finished ? 1 : 0));
  return hdr('Livres chrétiens', '', back('plus')) + verseCard('livres') + `<button class="btn pri block mb" data-a="editbook">＋ Ajouter un livre</button>` +
    (list.length ? list.map(b => { const read = (b.readings || []).reduce((s, r) => s + r.pages, 0), p = b.total ? Math.min(100, Math.round(read / b.total * 100)) : 0; return `<div class="card"><div class="row"><div class="grow" data-a="editbook" data-id="${b.id}"><div class="name"><b>${esc(b.title)}</b></div><div class="small mute">${esc(b.author || '')}${b.total ? ' · ' + read + ' / ' + b.total + ' pages' : ' · ' + read + ' pages lues'}</div></div>${b.finished ? '<span class="pill realise">Terminé</span>' : `<button class="btn sm pri" data-a="readpages" data-id="${b.id}">+ pages</button>`}</div>${b.total ? `<div class="mt">${progBar(p)}</div>` : ''}${b.summary ? `<div class="small mute mt" style="white-space:pre-wrap">${esc(b.summary)}</div>` : ''}</div>`; }).join('') : `<div class="card empty"><span>📚</span>Ajoutez les livres que vous voulez lire.</div>`);
}
A.editbook = d => {
  const b = d.id ? S.books.find(x => x.id === d.id) : { id: uid(), title: '', author: '', total: 0, summary: '', readings: [], finished: null };
  modal(`<h2>${d.id ? 'Modifier le livre' : 'Nouveau livre'}</h2><label class="f">Titre</label><input type="text" id="b-title" value="${esc(b.title)}"><label class="f">Auteur</label><input type="text" id="b-author" value="${esc(b.author)}"><label class="f">Nombre de pages (facultatif)</label><input type="number" id="b-total" value="${b.total || ''}"><label class="f">Résumé et leçons personnelles</label><textarea id="b-sum">${esc(b.summary)}</textarea>${d.id && (b.readings || []).length ? `<label class="f">Pages lues (touchez ✕ pour retirer une erreur)</label>${b.readings.map((r, i) => `<div class="kv"><span class="small">${esc(shortDate(r.date))} · ${r.pages} page(s)</span><button class="btn sm bad" data-a="delread" data-id="${b.id}" data-i="${i}">✕</button></div>`).join('')}` : ''}<label class="row mt"><input type="checkbox" id="b-fin" ${b.finished ? 'checked' : ''} style="width:22px;height:22px"> <span>Livre terminé</span></label><div class="row mt">${d.id ? '<button class="btn bad" id="b-del">Supprimer</button>' : ''}<button class="btn grow" id="b-no">Annuler</button><button class="btn pri grow" id="b-ok">Enregistrer</button></div>`, m => {
    $('#b-no', m).onclick = closeModal;
    if ($('#b-del', m)) $('#b-del', m).onclick = async () => { if (await ask('Supprimer ce livre ?', 'Supprimer', true)) { S.books = S.books.filter(x => x.id !== b.id); save(); closeModal(); render(); } };
    $('#b-ok', m).onclick = () => { const title = $('#b-title', m).value.trim(); if (!title) return; const fin = $('#b-fin', m).checked; Object.assign(b, { title, author: $('#b-author', m).value.trim(), total: num($('#b-total', m).value), summary: $('#b-sum', m).value.trim(), finished: fin ? (b.finished || today()) : null }); if (!d.id) S.books.push(b); save(); closeModal(); render(); };
  });
};
A.delread = d => {
  const b = S.books.find(x => x.id === d.id); if (!b) return; const i = +d.i, r = b.readings[i]; if (!r) return;
  b.readings.splice(i, 1);
  let prevE, actId = r.act;
  if (actId) { prevE = entry(r.date, actId) ? clone(entry(r.date, actId)) : undefined; const e = prevE; if (e) { const q = Math.max(0, (e.qty || 0) - r.pages); setEntry(r.date, actId, { qty: q || undefined }); } }
  const wasFin = b.finished; if (b.finished && b.total && b.readings.reduce((s, x) => s + x.pages, 0) < b.total) b.finished = null;
  save(); closeModal(); render();
  toast('Lecture retirée', () => { b.readings.splice(i, 0, r); b.finished = wasFin; if (actId) restoreEntry(r.date, actId, prevE); });
};
A.readpages = d => {
  const b = S.books.find(x => x.id === d.id);
  modal(`<h2>Pages lues — ${esc(b.title)}</h2><label class="f">Nombre de pages</label><input type="number" inputmode="numeric" id="r-n"><label class="f">Date</label><input type="date" id="r-d" value="${today()}"><div class="small mute mt">Ces pages s’ajoutent aussi à votre activité « Livres chrétiens » mesurée en pages, si elle existe ce jour-là.</div><div class="row mt"><button class="btn grow" id="r-no">Annuler</button><button class="btn pri grow" id="r-ok">Enregistrer</button></div>`, m => {
    $('#r-no', m).onclick = closeModal;
    $('#r-ok', m).onclick = () => {
      const n = Math.round(num($('#r-n', m).value)), date = $('#r-d', m).value || today(); if (n <= 0) return;
      const a = acts(monthOf(date)).find(x => x.cat === 'livres' && /page/i.test(x.unit));
      (b.readings = b.readings || []).push({ date, pages: n, act: a?.id });
      if (a) { const e = entry(date, a.id); setEntry(date, a.id, { qty: (e?.qty || 0) + n }); autoStatus(a, date); }
      if (b.total && b.readings.reduce((s, r) => s + r.pages, 0) >= b.total && !b.finished) { b.finished = date; toast('Livre terminé 🎉'); }
      save(); closeModal(); render();
    };
  });
};

/* évangélisation */
function viewEvang() {
  const m = monthOf(today()), list = S.evang.slice().sort((a, b) => b.date.localeCompare(a.date));
  const mine = list.filter(x => x.date.startsWith(m)), ms = program(m) ? monthStats(m) : null;
  const goals = ms ? ms.acts.filter(r => r.a.cat === 'evang') : [];
  let h = hdr('Évangélisation', monthLabel(m), back('plus')) + verseCard('evang') + `<button class="btn pri block mb" data-a="editevg">＋ Enregistrer une sortie</button>`;
  h += `<div class="card"><h2>Ce mois-ci</h2><div class="kv"><span>Sorties</span><b>${mine.length}</b></div><div class="kv"><span>Personnes rencontrées</span><b>${mine.reduce((s, x) => s + x.met, 0)}</b></div><div class="kv"><span>Personnes évangélisées</span><b>${mine.reduce((s, x) => s + x.saved, 0)}</b></div>${goals.map(r => `<div class="kv"><span>Objectif « ${esc(r.a.name)} »</span><b>${r.pct === null ? '—' : r.pct + ' %'} (${esc(schedText(r.a))})</b></div>`).join('')}</div>`;
  h += list.length ? list.map(x => `<div class="card" data-a="editevg" data-id="${x.id}"><div class="row"><b class="grow">${esc(dateLabel(x.date))}</b><span class="small mute">${x.met} rencontrée(s) · ${x.saved} évangélisée(s)</span></div>${x.note ? `<div class="small mute mt" style="white-space:pre-wrap">${esc(x.note)}</div>` : ''}</div>`).join('') : `<div class="card empty"><span>📣</span>Aucune sortie enregistrée.</div>`;
  return h;
}
A.editevg = d => {
  const x = d.id ? S.evang.find(v => v.id === d.id) : { id: uid(), date: today(), met: 0, saved: 0, note: '' };
  modal(`<h2>Sortie d’évangélisation</h2><label class="f">Date</label><input type="date" id="v-date" value="${esc(x.date)}"><div class="row"><div class="grow"><label class="f">Personnes rencontrées</label><input type="number" inputmode="numeric" id="v-met" value="${x.met || ''}"></div><div class="grow"><label class="f">Personnes évangélisées</label><input type="number" inputmode="numeric" id="v-saved" value="${x.saved || ''}"></div></div><label class="f">Compte rendu</label><textarea id="v-note">${esc(x.note)}</textarea><div class="row mt">${d.id ? '<button class="btn bad" id="v-del">Supprimer</button>' : ''}<button class="btn grow" id="v-no">Annuler</button><button class="btn pri grow" id="v-ok">Enregistrer</button></div>`, m => {
    $('#v-no', m).onclick = closeModal;
    if ($('#v-del', m)) $('#v-del', m).onclick = async () => { if (await ask('Supprimer cette sortie ?', 'Supprimer', true)) { S.evang = S.evang.filter(v => v.id !== x.id); save(); closeModal(); render(); } };
    $('#v-ok', m).onclick = () => { Object.assign(x, { date: $('#v-date', m).value || today(), met: Math.round(num($('#v-met', m).value)), saved: Math.round(num($('#v-saved', m).value)), note: $('#v-note', m).value.trim() }); if (!d.id) S.evang.push(x); save(); closeModal(); render(); };
  });
};

/* paramètres, sauvegarde, rappels */
function viewSettings() {
  const perm = 'Notification' in window ? Notification.permission : 'indisponible';
  const native = !!LNplugin();
  return hdr('Paramètres', '', back('plus')) + appearanceCard() +
    `<div class="card"><h2>🔔 Rappels</h2><label class="row"><input type="checkbox" id="st-remind" ${S.settings.remind ? 'checked' : ''} style="width:22px;height:22px"> <span class="grow">Activer les rappels</span></label>
    <label class="f">Heure par défaut (activité sans heure précise)</label><input type="time" id="st-time" value="${esc(S.settings.defaultTime)}">
    <div class="small mute mt">${native ? 'Rappels natifs Android actifs : ils sonnent même application fermée et sans Internet.' : perm === 'granted' ? 'Notifications autorisées. Dans un navigateur, les rappels n’arrivent que si l’application est ouverte ; installez la version APK pour des rappels fiables en arrière-plan.' : 'Autorisation de notification : ' + perm + '. Dans un navigateur, les rappels n’arrivent que si l’application est ouverte ; la version APK programme de vrais rappels Android.'}</div>
    <div class="row mt"><button class="btn grow" data-a="testnotif">Tester maintenant</button><button class="btn grow" data-a="testnotif60">Test dans 1 min</button></div><button class="btn block mt" data-a="diag">🔍 État des rappels</button></div>
    <div class="card"><h2>💾 Sauvegarde</h2><div class="small mute mb">Vos données restent sur cet appareil. Exportez-les régulièrement.</div><div class="row"><button class="btn grow" data-a="export">Exporter</button><button class="btn grow" data-a="import">Restaurer</button></div></div>
    <div class="card"><h2>🏷️ Catégories</h2>${S.cats.map(c => `<div class="kv"><span>${c.icon} ${esc(c.name)}</span>${DEFAULT_CATS.some(d => d.id === c.id) ? '<span class="tiny mute">de base</span>' : `<button class="btn sm bad" data-a="delcat" data-id="${c.id}">Supprimer</button>`}</div>`).join('')}<button class="btn block mt" data-a="newcat">＋ Nouvelle catégorie</button></div>
    <div class="card"><h2>⚠️ Zone sensible</h2><button class="btn bad block" data-a="wipe">Effacer toutes les données</button></div>
    <div class="small mute center">Discipline du disciple · version ${APP_VERSION} · ${Object.values(VERSES).reduce((n, g) => n + g.v.length, 0)} versets · vos données restent privées</div>`;
}
A.newcat = () => newCatDialog();
A.delcat = async d => {
  if (S.programs && Object.values(S.programs).some(p => p.activities.some(a => a.cat === d.id))) { toast('Cette catégorie est utilisée par des activités.'); return; }
  if (await ask('Supprimer cette catégorie ?', 'Supprimer', true)) { S.cats = S.cats.filter(c => c.id !== d.id); save(); render(); }
};
A.wipe = async () => { if (await ask('Effacer TOUTES vos données ? Action irréversible.', 'Tout effacer', true)) { S = freshState(); applyTheme(); flush(); closeModal(); render(); toast('Données effacées.'); } };
A.export = () => {
  const json = JSON.stringify(S, null, 1), name = `discipline-du-disciple-${today()}.json`;
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
  modal(`<h2>Sauvegarde</h2><div class="small mute mb">Un fichier a été proposé au téléchargement. Si rien ne s’est téléchargé, copiez ce texte et conservez-le (note, e-mail, messagerie).</div><textarea id="x-json" readonly style="min-height:160px;font-size:.75rem">${esc(json)}</textarea><div class="row mt"><button class="btn grow" data-a="closem">Fermer</button>${navigator.share ? '<button class="btn grow" id="x-share">Partager</button>' : ''}<button class="btn pri grow" id="x-copy">Copier</button></div>`, m => { if ($('#x-share', m)) $('#x-share', m).onclick = () => navigator.share({ title: 'Sauvegarde Discipline du disciple', text: json }).catch(() => {}); $('#x-copy', m).onclick = () => { const t = $('#x-json', m); t.select(); try { navigator.clipboard.writeText(t.value); } catch (e) { document.execCommand('copy'); } toast('Copié.'); }; });
};
A.import = () => {
  modal(`<h2>Restaurer une sauvegarde</h2><div class="warnbox">Cela remplace toutes les données actuelles.</div><label class="f">Fichier de sauvegarde</label><input type="file" id="i-file" accept=".json,application/json"><label class="f">…ou collez le texte de la sauvegarde</label><textarea id="i-txt" style="font-size:.75rem"></textarea><div class="row mt"><button class="btn grow" data-a="closem">Annuler</button><button class="btn pri grow" id="i-ok">Restaurer</button></div>`, m => {
    $('#i-file', m).onchange = async e => { const f = e.target.files[0]; if (f) $('#i-txt', m).value = await f.text(); };
    $('#i-ok', m).onclick = () => { try { const d = JSON.parse($('#i-txt', m).value); if (!d || typeof d !== 'object' || !d.programs || !d.logs) throw 0; S = Object.assign(freshState(), d); S.settings = Object.assign({ remind: false, defaultTime: '07:00' }, d.settings); S.settings.theme = Object.assign(clone(DEFAULT_THEME), d.settings?.theme); applyTheme(); flush(); closeModal(); render(); scheduleReminders(); toast('Données restaurées.'); } catch (e) { toast('Sauvegarde illisible.'); } };
  });
};
document.addEventListener('change', e => {
  if (e.target.id === 'st-remind') { S.settings.remind = e.target.checked; save(); if (e.target.checked) enableReminders(); else scheduleReminders(); }
  if (e.target.id === 'st-time') { S.settings.defaultTime = e.target.value || '07:00'; save(); scheduleReminders(); }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { ui.q = e.target.value; const v = $('#app'); const pos = e.target.selectionStart; render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } } });

/* ---------- rappels ---------- */
function reminderText(a) {
  return ({ priere: 'Il est temps de commencer ton programme de prière.', meditation: 'N’oublie pas ton temps de méditation biblique.', bible: 'N’oublie pas ta lecture biblique.', jeune: 'Aujourd’hui est un jour de jeûne.', evang: 'Aujourd’hui, tu as prévu une activité d’évangélisation.', formation: 'Tu as un enseignement à suivre aujourd’hui.' })[a.cat] || `Rappel : ${a.name}`;
}
function upcomingReminders(days = 14) {
  const out = [], now = new Date();
  for (let i = 0; i < days; i++) {
    const date = addDays(today(), i);
    for (const a of planned(date)) {
      if (!a.remind) continue;
      const st = entry(date, a.id)?.status; if (st === 'realise') continue;
      for (const t of (a.times?.length ? a.times : [S.settings.defaultTime])) {
        const at = new Date(`${date}T${t}:00`); if (at > now) out.push({ at, title: a.name, body: reminderText(a), key: date + a.id + t });
      }
    }
    for (const s of S.souls) if (s.next === date && !s.archived) { const at = new Date(`${date}T${S.settings.defaultTime}:00`); if (at > now) out.push({ at, title: s.name, body: 'Tu as des personnes à contacter pour leur suivi spirituel.', key: date + s.id }); }
  }
  return out.sort((a, b) => a.at - b.at);
}
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 2147483000 + 1; };
/* accès robuste au plugin natif de notifications */
function LNplugin() {
  const C = window.Capacitor; if (!C) return null;
  try { if (C.Plugins?.LocalNotifications) return C.Plugins.LocalNotifications; } catch (e) {}
  try { if (C.isNativePlatform?.() && C.registerPlugin) return C.registerPlugin('LocalNotifications'); } catch (e) {}
  return null;
}
const errMsg = e => (e && (e.message || e.errorMessage || e.code)) || String(e);
async function ensureChannel(LN) {
  try { await LN.createChannel({ id: 'rappels', name: 'Rappels spirituels', description: 'Prière, jeûne, méditation, suivi…', importance: 4, visibility: 1, vibration: true }); } catch (e) {}
}
async function nativePerm(LN, ask) {
  try {
    let p = await LN.checkPermissions();
    if (ask && p.display !== 'granted') p = await LN.requestPermissions();
    return p.display;
  } catch (e) { return 'erreur : ' + errMsg(e); }
}
async function scheduleReminders() {
  const LN = LNplugin(); if (!LN) return { ok: false, why: 'plugin absent' };
  try {
    const pend = await LN.getPending(); if (pend.notifications?.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (!S.settings.remind) return { ok: true, n: 0 };
    if (await nativePerm(LN, false) !== 'granted') return { ok: false, why: 'autorisation refusée' };
    await ensureChannel(LN);
    const list = upcomingReminders(14).slice(0, 60);
    if (list.length) await LN.schedule({ notifications: list.map(r => ({ id: hash(r.key), title: r.title, body: r.body, channelId: 'rappels', schedule: { at: r.at, allowWhileIdle: true } })) });
    return { ok: true, n: list.length };
  } catch (e) { console.warn(e); return { ok: false, why: errMsg(e) }; }
}
async function enableReminders() {
  const LN = LNplugin();
  if (LN) {
    const p = await nativePerm(LN, true);
    if (p !== 'granted') { toast('Notifications non autorisées (' + p + '). Autorisez-les dans les réglages Android de l’application.'); S.settings.remind = false; save(); render(); return; }
  } else if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) {} }
  const r = await scheduleReminders();
  toast(LN ? (r.ok ? `Rappels activés : ${r.n} programmé(s) sur 14 jours.` : 'Rappels : ' + r.why) : 'Rappels activés (actifs seulement application ouverte).');
  render();
}
A.testnotif = async () => { await fire('Discipline du disciple', 'Les notifications fonctionnent sur cet appareil.', 2); };
A.testnotif60 = async () => {
  const LN = LNplugin(); if (!LN) { toast('Test d’arrière-plan : disponible seulement dans l’application Android.'); return; }
  const p = await nativePerm(LN, true); if (p !== 'granted') { toast('Autorisation : ' + p); return; }
  await ensureChannel(LN);
  try { await LN.schedule({ notifications: [{ id: hash('test60' + Date.now()), title: 'Rappel de test', body: 'Cette notification est arrivée application fermée. ✓', channelId: 'rappels', schedule: { at: new Date(Date.now() + 60000), allowWhileIdle: true } }] }); toast('Fermez l’application : une notification arrive dans 1 minute.'); }
  catch (e) { toast('Échec : ' + errMsg(e)); }
};
async function fire(title, body, delaySec = 0) {
  const LN = LNplugin();
  if (LN) {
    const p = await nativePerm(LN, true); if (p !== 'granted') { toast('Autorisation de notification : ' + p); return; }
    await ensureChannel(LN);
    try { await LN.schedule({ notifications: [{ id: hash(title + Date.now()), title, body, channelId: 'rappels', schedule: { at: new Date(Date.now() + Math.max(1500, delaySec * 1000)), allowWhileIdle: true } }] }); toast('Notification envoyée…'); }
    catch (e) { toast('Échec : ' + errMsg(e)); }
    return;
  }
  try {
    if ('Notification' in window) {
      if (Notification.permission === 'default') await Notification.requestPermission();
      if (Notification.permission === 'granted') { const reg = await navigator.serviceWorker?.getRegistration(); reg ? reg.showNotification(title, { body, icon: 'icon-192.png' }) : new Notification(title, { body }); return; }
    }
  } catch (e) {}
  toast(title + ' — ' + body);
}
A.diag = async () => {
  const C = window.Capacitor, LN = LNplugin(), L = [];
  L.push(['Application Android', C?.isNativePlatform?.() ? 'oui' : 'non (navigateur)']);
  L.push(['Module de notifications', LN ? 'présent' : 'absent']);
  if (LN) {
    L.push(['Autorisation', await nativePerm(LN, false)]);
    try { const x = await LN.checkExactNotificationSetting(); L.push(['Alarmes précises', x.exact_alarm]); } catch (e) { L.push(['Alarmes précises', 'non applicable']); }
    try { const p = await LN.getPending(); L.push(['Rappels programmés', String(p.notifications.length)]); } catch (e) { L.push(['Rappels programmés', 'erreur']); }
  } else L.push(['Notification (navigateur)', 'Notification' in window ? Notification.permission : 'indisponible']);
  L.push(['Rappels activés', S.settings.remind ? 'oui' : 'non']);
  const up = upcomingReminders(14);
  modal(`<h2>État des rappels</h2><div class="card">${L.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <h2 class="small mute mb">Prochains rappels</h2>${up.length ? up.slice(0, 6).map(r => `<div class="kv"><span class="small">${esc(r.title)}</span><b class="small">${esc(shortDate(ymd(r.at)))} ${pad(r.at.getHours())}:${pad(r.at.getMinutes())}</b></div>`).join('') : '<div class="small mute mb">Aucun : il faut un programme avec « Me rappeler ce jour-là » coché, sur des jours à venir.</div>'}
    <div class="row mt">${LN ? '<button class="btn grow" data-a="allowexact">Alarmes précises</button>' : ''}<button class="btn pri grow" data-a="closem">Fermer</button></div>`);
};
A.allowexact = async () => { const LN = LNplugin(); try { await LN.changeExactNotificationSetting(); } catch (e) { toast('Indisponible : ' + errMsg(e)); } };
const fired = new Set();
function tickReminders() {
  if (!S.settings.remind || LNplugin()) return;
  const d = today(), nowT = new Date();
  for (const a of planned(d)) {
    if (!a.remind || entry(d, a.id)?.status === 'realise') continue;
    for (const t of (a.times?.length ? a.times : [S.settings.defaultTime])) {
      const at = new Date(`${d}T${t}:00`), key = d + a.id + t;
      if (at <= nowT && nowT - at < 5 * 60000 && !fired.has(key)) { fired.add(key); fire(a.name, reminderText(a)); }
    }
  }
}


/* ---------- apparence ---------- */
const PALETTES = {
  indigo: ['Indigo', { bg: '#f6f3ec', card: '#ffffff', line: '#e5e0d3', brand: '#24305e', gold: '#b8892b' }, { bg: '#12151f', card: '#1b2030', line: '#2b3247', brand: '#8fa2ff', gold: '#e0b45a' }],
  emeraude: ['Émeraude', { bg: '#f1f6f2', card: '#ffffff', line: '#d9e5dc', brand: '#1f5c43', gold: '#a07a1c' }, { bg: '#0f1a15', card: '#16251e', line: '#233a30', brand: '#6fd1a2', gold: '#e0b45a' }],
  bordeaux: ['Bordeaux', { bg: '#f8f2f0', card: '#ffffff', line: '#e8d9d5', brand: '#7a1f2b', gold: '#a8782a' }, { bg: '#1d1214', card: '#2a1a1d', line: '#432a2e', brand: '#f08a96', gold: '#e0b45a' }],
  or: ['Or & ivoire', { bg: '#faf5e6', card: '#fffdf6', line: '#eadfbd', brand: '#8a6410', gold: '#8a6410' }, { bg: '#1a160b', card: '#262011', line: '#3d3419', brand: '#e6bd5a', gold: '#e6bd5a' }],
  ciel: ['Ciel', { bg: '#eef4fa', card: '#ffffff', line: '#d6e2ee', brand: '#1d5fa6', gold: '#b8892b' }, { bg: '#0e1722', card: '#152231', line: '#243649', brand: '#7db4ee', gold: '#e0b45a' }],
  violet: ['Violet', { bg: '#f4f0f8', card: '#ffffff', line: '#e2d9ec', brand: '#5b2d8c', gold: '#b8892b' }, { bg: '#17111f', card: '#211833', line: '#352a4b', brand: '#b999ee', gold: '#e0b45a' }],
  ardoise: ['Ardoise', { bg: '#eceff1', card: '#ffffff', line: '#d5dbe0', brand: '#37474f', gold: '#9a7418' }, { bg: '#101416', card: '#1a2124', line: '#2a3439', brand: '#90a4ae', gold: '#e0b45a' }]
};
const lum = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
function applyTheme() {
  const t = Object.assign(clone(DEFAULT_THEME), S.settings?.theme), root = document.documentElement;
  const mode = t.mode === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t.mode === 'sombre' ? 'dark' : 'light';
  const pal = PALETTES[t.palette] || PALETTES.indigo, p = pal[mode === 'dark' ? 2 : 1];
  const brand = /^#[0-9a-f]{6}$/i.test(t.accent) ? t.accent : p.brand, bg = /^#[0-9a-f]{6}$/i.test(t.bgColor) ? t.bgColor : p.bg;
  const set = (k, v) => root.style.setProperty(k, v);
  root.dataset.mode = mode; root.dataset.card = t.card; root.dataset.bg = t.bg;
  set('--bg', bg); set('--card', p.card); set('--line', p.line); set('--brand', brand); set('--brand-ink', lum(brand) > .45 ? '#10131f' : '#ffffff'); set('--gold', p.gold);
  if (/^#[0-9a-f]{6}$/i.test(t.bgColor)) { const dark = lum(bg) < .3; root.dataset.mode = dark ? 'dark' : 'light'; }
  set('--r', { net: '4px', rond: '14px', souple: '24px' }[t.shape] || '14px');
  root.style.fontSize = 16 * ({ s: .92, m: 1, l: 1.12, xl: 1.25 }[t.font] || 1) + 'px';
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = bg;
}
A.th = d => { S.settings.theme[d.k] = d.v; if (d.k === 'palette') { S.settings.theme.accent = ''; } save(); applyTheme(); render(); };
A.threset = () => { S.settings.theme = clone(DEFAULT_THEME); save(); applyTheme(); render(); toast('Apparence réinitialisée.'); };
A.thclear = d => { S.settings.theme[d.k] = ''; save(); applyTheme(); render(); };
document.addEventListener('input', e => {
  if (e.target.id === 'th-accent') { S.settings.theme.accent = e.target.value; save(); applyTheme(); }
  if (e.target.id === 'th-bgc') { S.settings.theme.bgColor = e.target.value; save(); applyTheme(); }
});
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => S.settings.theme.mode === 'auto' && applyTheme()); } catch (e) {}
function appearanceCard() {
  const t = S.settings.theme, ch = (k, v, l) => `<button class="chip ${t[k] === v ? 'on' : ''}" data-a="th" data-k="${k}" data-v="${v}">${l}</button>`;
  const lightPal = k => PALETTES[k][1].brand;
  return `<div class="card"><h2>🎨 Apparence</h2>
    <label class="f">Mode</label><div class="chips">${ch('mode', 'clair', '☀️ Clair')}${ch('mode', 'sombre', '🌙 Sombre')}${ch('mode', 'auto', '📱 Automatique')}</div>
    <label class="f">Palette</label><div class="swatches">${Object.keys(PALETTES).map(k => `<button class="sw ${t.palette === k ? 'on' : ''}" style="background:${lightPal(k)}" data-a="th" data-k="palette" data-v="${k}" aria-label="${PALETTES[k][0]}">${t.palette === k ? '✓' : ''}</button>`).join('')}</div>
    <div class="tiny mute mt">${esc(PALETTES[t.palette]?.[0] || '')}</div>
    <div class="row"><div class="grow"><label class="f">Couleur d’accent personnalisée</label><input type="color" id="th-accent" value="${t.accent || lightPal(t.palette)}"></div><div class="grow"><label class="f">Couleur de fond personnalisée</label><input type="color" id="th-bgc" value="${t.bgColor || PALETTES[t.palette][1].bg}"></div></div>
    ${t.accent || t.bgColor ? `<div class="row mt">${t.accent ? '<button class="btn sm" data-a="thclear" data-k="accent">Retirer l’accent</button>' : ''}${t.bgColor ? '<button class="btn sm" data-a="thclear" data-k="bgColor">Retirer le fond</button>' : ''}</div>` : ''}
    <label class="f">Forme des fiches</label><div class="chips">${ch('shape', 'net', 'Droite')}${ch('shape', 'rond', 'Arrondie')}${ch('shape', 'souple', 'Très arrondie')}</div>
    <label class="f">Style des fiches</label><div class="chips">${ch('card', 'contour', 'Contour')}${ch('card', 'ombre', 'Ombre')}${ch('card', 'plat', 'Plat')}</div>
    <label class="f">Fond de l’écran</label><div class="chips">${ch('bg', 'uni', 'Uni')}${ch('bg', 'degrade', 'Dégradé doux')}</div>
    <label class="f">Taille du texte</label><div class="chips">${ch('font', 's', 'Petit')}${ch('font', 'm', 'Normal')}${ch('font', 'l', 'Grand')}${ch('font', 'xl', 'Très grand')}</div>
    <button class="btn block mt" data-a="threset">Réinitialiser l’apparence</button></div>`;
}

/* ---------- versets ---------- */
let verseShift = 0;
function verseFor(key, date) {
  const g = VERSES[key] || VERSES.general, d = Math.floor(parse(date || today()).getTime() / 864e5);
  const i = ((d + hash(key) + verseShift) % g.v.length + g.v.length) % g.v.length;
  return { g, v: g.v[i] };
}
function verseCard(key, date) {
  const { g, v } = verseFor(key, date);
  return `<div class="verse"><div class="vtxt">« ${esc(v[1])} »</div><div class="vref">— ${esc(v[0])} · Louis Segond</div><div class="coach">${esc(g.coach)}</div><div><button class="vbtn" data-a="nextverse">Autre verset</button><button class="vbtn" data-a="verse2journal" data-key="${key}" data-ref="${esc(v[0])}">Méditer ce verset</button></div></div>`;
}
A.nextverse = () => { verseShift++; render(); };
A.verse2journal = d => {
  const g = VERSES[d.key] || VERSES.general, v = g.v.find(x => x[0] === d.ref); if (!v) return;
  S.journal.push({ id: uid(), date: today(), title: 'Méditation : ' + v[0], text: '« ' + v[1] + ' »\n\n' }); save();
  toast('Verset ajouté au journal : complétez votre méditation.'); const n = S.journal[S.journal.length - 1]; A.editnote({ id: n.id });
};
function viewVerses() {
  const keys = ['general', 'priere', 'meditation', 'bible', 'jeune', 'evang', 'ames', 'formation', 'livres', 'retraite', 'journal'];
  return hdr('Versets', 'Par rubrique · Louis Segond (1910)', back('plus')) + `<div class="vlist">` + keys.map(k => { const g = VERSES[k]; return `<h2 class="mb" style="margin-top:16px">${esc(g.title)}</h2><div class="small mute mb">${esc(g.coach)}</div>` + g.v.map(v => `<div class="card"><div class="vtxt">« ${esc(v[1])} »</div><div class="vref">${esc(v[0])}</div><button class="btn sm mt" data-a="verse2journal" data-key="${k}" data-ref="${esc(v[0])}">Méditer</button></div>`).join(''); }).join('') + `</div><div class="small mute center">Vérifiez toujours les textes dans votre Bible.</div>`;
}

/* ---------- rendu principal ---------- */
function render() {
  if (ui.flash) { const k = ui.flash; setTimeout(() => { if (ui.flash === k) ui.flash = null; }, 2000); }
  let h;
  if (route === 'calendrier') h = viewCalendar();
  else if (route === 'programme') h = viewProgram();
  else if (route === 'bilan') h = viewStats();
  else if (route === 'plus') h = viewPlus();
  else if (route === 'ames') h = viewSouls();
  else if (route.startsWith('ame-')) h = viewSoul(route.slice(4));
  else if (route === 'journal') h = viewJournal();
  else if (route === 'livres') h = viewBooks();
  else if (route === 'evangelisation') h = viewEvang();
  else if (route === 'reglages') h = viewSettings();
  else if (route === 'versets') h = viewVerses();
  else if (route.startsWith('cat-')) h = viewCat(route.slice(4));
  else h = viewToday();
  $('#app').innerHTML = h;
  renderNav(); tickTimer();
}
function tickTimer() {
  const el = $('#tm'); if (!el || !S.timer) return;
  const s = Math.floor((Date.now() - S.timer.at) / 1000);
  el.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
setInterval(tickTimer, 1000);
setInterval(tickReminders, 20000);

/* ---------- démarrage ---------- */
async function boot() {
  await Store.open();
  const saved = await Store.get();
  if (saved && saved.programs) { S = Object.assign(freshState(), saved); S.settings = Object.assign({ remind: false, defaultTime: '07:00' }, saved.settings); S.settings.theme = Object.assign(clone(DEFAULT_THEME), saved.settings?.theme); }
  applyTheme();
  window.addEventListener('hashchange', readRoute);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else { render(); scheduleReminders(); } });
  readRoute();
  { const LN = LNplugin(); if (S.settings.remind && LN) nativePerm(LN, true).then(() => scheduleReminders()); else scheduleReminders(); }
  setTimeout(() => { const sp = $('#splash'); if (sp) { sp.classList.add('off'); setTimeout(() => sp.remove(), 600); } }, 1600);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.DD = { get S() { return S; }, set S(v) { S = v; }, isScheduled, points, dayStats, monthStats, monthReport, targetFor, planned, setEntry, entry, today, monthOf, addDays, upcomingReminders, render };
boot();
