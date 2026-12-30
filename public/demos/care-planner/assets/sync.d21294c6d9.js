/* Imports appointments from the Google Sheet written by google/Code.gs.
 * Read only. It never changes anything in Google, and never changes a date, time or status the app
 * already has: reschedules and cancellations are flagged and applied only if the user says yes.
 * Signing in, the Profile block and the status line belong to app/drive.js: there is one Google connection.
 * This file reads the sheet with the token it is given. It only draws its own block in demo mode.
 * Needs window.CareApp ({db, save, render, event}) from the app and window.CARE_CONFIG (app/config.js).
 */
(function () {
  'use strict';
  const GAPI = 'https://apis.google.com/js/api.js';
  const API = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const cfg = () => window.CARE_CONFIG || {};
  const configured = () => !!cfg().googleClientId && (cfg().scope === 'readonly' ? !!cfg().sheetId : !!(cfg().apiKey && cfg().appId));
  const app = () => window.CareApp;

  const T = {
    en: {
      title: 'Appointments from email', demo: 'Not connected to Google (demo mode).', demoBtn: 'Try with sample emails',
      done: 'New from email: {a}.', check: 'To check: {f}.', none: 'No new appointments by email.', nodate: 'Without a date (fix the sheet): {n}.', nochild: 'Child not recognised: {n}.',
      again: 'Please tap the button to sign in again.', apiOff: 'The Google Sheets API is not turned on for this app yet (setup guide, step 15). Nothing was changed.', choose: 'The app cannot open that sheet. Tap the button and choose it again.',
      fail: 'Google could not be reached. Nothing was changed.', badSheet: 'That sheet does not look like the appointment sheet. Nothing was changed.',
      tag: 'Please check', moved: 'An email says this moved to {d}.', movedNo: 'An email says this was rescheduled, but gives no new date.',
      changed: 'The sheet now says {d}.', cancelled: 'An email says this was cancelled.', umove: 'An email says an appointment moved from {o} to this date. The earlier one was not found.',
      umoveNo: 'An email says an appointment was rescheduled to this date. The earlier one was not found.', ucancel: 'An email says an appointment on this date was cancelled. It was not in the app.',
      check2: 'Something in this email was unclear. Please compare with the email.', useNew: 'Use the new date', doCancel: 'Mark as cancelled', keep: 'Keep as it is', seen: 'OK, seen',
      twin: 'You also have this appointment on {d}. Which is right?', keepThis: 'Keep this date', keepOther: 'Keep the other date', keepBoth: 'Keep both'
    },
    fr: {
      title: 'Rendez-vous reçus par courriel', demo: 'Non connecté à Google (mode démo).', demoBtn: 'Essayer avec des courriels d’exemple',
      done: 'Nouveaux par courriel : {a}.', check: 'À vérifier : {f}.', none: 'Aucun nouveau rendez-vous par courriel.', nodate: 'Sans date (corriger la feuille) : {n}.', nochild: 'Enfant non reconnu : {n}.',
      again: 'Touchez le bouton pour vous reconnecter.', apiOff: 'L’API Google Sheets n’est pas encore activée pour cette application (guide, étape 15). Rien n’a été modifié.', choose: 'La feuille ne peut pas être ouverte. Touchez le bouton et choisissez-la de nouveau.',
      fail: 'Google est injoignable. Rien n’a été modifié.', badSheet: 'Cette feuille ne ressemble pas à la feuille de rendez-vous. Rien n’a été modifié.',
      tag: 'À vérifier', moved: 'Un courriel indique que ceci est déplacé au {d}.', movedNo: 'Un courriel annonce un report, sans nouvelle date.',
      changed: 'La feuille indique maintenant le {d}.', cancelled: 'Un courriel indique que ce rendez-vous est annulé.', umove: 'Un courriel indique qu’un rendez-vous du {o} a été déplacé à cette date. L’ancien n’a pas été trouvé.',
      umoveNo: 'Un courriel indique qu’un rendez-vous a été reporté à cette date. L’ancien n’a pas été trouvé.', ucancel: 'Un courriel indique qu’un rendez-vous à cette date est annulé. Il n’était pas dans l’application.',
      check2: 'Un détail du courriel n’était pas clair. Comparez avec le courriel.', useNew: 'Utiliser la nouvelle date', doCancel: 'Marquer comme annulé', keep: 'Garder tel quel', seen: 'D’accord, vu',
      twin: 'Vous avez aussi ce rendez-vous le {d}. Quelle date est la bonne ?', keepThis: 'Garder cette date', keepOther: 'Garder l’autre date', keepBoth: 'Garder les deux'
    }
  };
  const lang = () => (app() && app().db().lang === 'fr' ? 'fr' : 'en');
  const t = (k, v) => String(T[lang()][k]).replace(/\{(\w)\}/g, (m, n) => (v && n in v ? v[n] : m));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const nice = d => (d ? new Date(d + 'T12:00:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

  /* ---------- sheet rows -> clean items (the sheet is treated as untrusted) ---------- */
  function clean(v) {
    const s = String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    return s.toLowerCase() === 'not stated' ? '' : s;
  }
  function date(v) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(clean(v));
    if (!m) return '';
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return +m[1] >= 2000 && +m[1] <= 2100 && iso(d) === m[0] ? m[0] : '';
  }
  const time = v => {
    const m = /^(\d{1,2}):(\d\d)(?::\d\d)?(?:\s*([ap])\.?\s*m\.?)?$/i.exec(clean(v));
    if (!m || +m[2] > 59) return '';
    let h = +m[1];
    if (m[3]) { if (h < 1 || h > 12) return ''; h = h % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0); }
    return h < 24 ? pad(h) + ':' + m[2] : '';
  };
  const emailId = v => (/^[A-Za-z0-9_-]{4,128}$/.test(clean(v)) ? clean(v) : '');

  /* Columns are found by their header name, so their order does not matter here. */
  function parseRows(values) {
    const head = (values && values[0] || []).map(h => fold(h));
    if (!['email_id', 'child', 'date', 'status'].every(h => head.includes(h))) throw new Error('bad-sheet');
    return values.slice(1).map(r => {
      const g = k => (head.indexOf(k) < 0 ? '' : r[head.indexOf(k)]);
      const s = fold(g('status')), phone = clean(g('phone'));
      return {
        emailId: emailId(g('email_id')), child: clean(g('child')), type: clean(g('type')), clinic: clean(g('clinic')),
        date: date(g('date')), time: time(g('time')), address: clean(g('address')),
        phone: /^[0-9+().\- #x]{7,30}$/i.test(phone) ? phone : '',
        status: s === 'rescheduled' ? 'Rescheduled' : s === 'cancelled' ? 'Cancelled' : s === 'booking' ? 'Booking' : '',
        review: fold(g('review')) === 'yes', ref: emailId(g('ref_email_id')), oldDate: date(g('old_date')), oldTime: time(g('old_time')), note: clean(g('note'))
      };
    }).filter(x => x.emailId && x.status && x.child);
  }

  /* ---------- items -> app data ---------- */
  const RULES = [[/orthodont/, 'smile'], [/\bdent|teeth|tooth/, 'tooth'], [/speech|orthophon/, 'messages-square'], [/physio/, 'footprints'],
    [/occupational|\bergo/, 'hand'], [/eye|optom|ophtal|vision|yeux/, 'eye'], [/audio|hearing/, 'ear'], [/\bent\b|\borl\b|allerg|asthm/, 'wind'],
    [/cardi|heart|coeur/, 'heart-pulse'], [/sleep|sommeil/, 'moon-star'], [/thyro/, 'flask-conical'], [/blood|\bsang\b|\blab\b/, 'droplet'],
    [/psych|behavio|developm/, 'brain'], [/orthop|\bbone/, 'bone'], [/family|famille|pediatr|check-?up|medecin|doctor/, 'stethoscope']];

  function category(db, childId, type) {
    const cats = db.cats.filter(c => c.child === childId), t = fold(type);
    const names = c => [c.name, c.i18n && c.i18n.en && c.i18n.en.name, c.i18n && c.i18n.fr && c.i18n.fr.name].filter(Boolean).map(fold);
    let hit = t && cats.find(c => !c.other && names(c).some(n => n === t || (n.length >= 4 && t.includes(n))));
    if (!hit) { const rule = RULES.find(r => r[0].test(t)); if (rule) hit = cats.find(c => !c.other && c.icon === rule[1]); }
    return hit || cats.find(c => c.other) || cats[0];
  }

  const childOf = (db, name) => db.children.find(c => [c.name, c.nick].some(n => n && fold(n) === fold(name)));
  const keyOf = (x, childId) => [x.emailId, childId, x.date, x.time, x.status].join('~');

  // Made from the email itself, so two devices that import the same email before syncing create one visit, not two.
  function idFor(childId, x) {
    let a = 2166136261, b = 5381;
    for (const c of keyOf(x, childId)) { a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0; b = (Math.imul(b, 33) + c.charCodeAt(0)) >>> 0; }
    return 'g' + a.toString(36) + b.toString(36);
  }

  function newVisit(db, childId, x, extra) {
    const c = category(db, childId, x.type);
    return Object.assign({
      id: idFor(childId, x), child: childId, cat: c.id, title: c.other ? x.type || 'Appointment' : '', date: x.date, time: x.time, clinic: x.clinic, phone: x.phone, email: '',
      address: x.address, notes: c.other ? '' : x.type, result: '', follow: { needed: false, note: '' }, followOf: null, pending: false, source: 'email',
      emailId: x.emailId, cancelled: false, files: [], unsorted: false, created: iso(new Date()), snooze: ''
    }, extra);
  }

  /* Which app visit is a reschedule/cancel about? Returns {visit} or {gone:true} (user removed it) or {}. */
  function findTarget(db, seen, childId, x) {
    const byId = id => db.visits.find(v => v.id === id);
    const oldDate = x.oldDate || (x.status === 'Cancelled' ? x.date : ''), oldTime = x.oldTime || (x.status === 'Cancelled' ? x.time : '');
    if (x.ref) {
      const ids = Object.keys(seen).filter(k => k.startsWith(x.ref + '~' + childId + '~')).map(k => seen[k]);
      const found = [...new Set(ids)].map(byId).filter(Boolean);
      const exact = found.length > 1 ? found.filter(v => v.date === oldDate) : found;
      if (exact.length === 1) return { visit: exact[0] };
      if (ids.length && !found.length) return { gone: true };
    }
    if (!oldDate) return {};
    let m = db.visits.filter(v => v.child === childId && v.date === oldDate && !v.cancelled && (!oldTime || !v.time || v.time === oldTime));
    if (m.length > 1 && x.clinic) m = m.filter(v => fold(v.clinic) === fold(x.clinic));
    return m.length === 1 ? { visit: m[0] } : {};
  }

  /* An upcoming visit that looks like this booking (child, clinic, category) on another date or time.
     Therapy is booked as a series, so it is not flagged. */
  function otherDate(db, childId, x) {
    if (!x.clinic || x.date < iso(new Date()) || /therap|physio|speech|orthophon|occupational|\bergo|psych/.test(fold(x.type))) return null;
    const cat = category(db, childId, x.type).id;
    return db.visits.find(v => v.child === childId && v.cat === cat && !v.cancelled && !v.pending && v.date >= iso(new Date()) &&
      fold(v.clinic) === fold(x.clinic) && (v.date !== x.date || (x.time && v.time && v.time !== x.time)) &&
      Math.abs(new Date(v.date) - new Date(x.date)) <= 60 * 864e5) || null;
  }

  function apply(db, items) {
    const sync = db.sync = db.sync || {}, seen = sync.seen = sync.seen || {};
    const sum = { added: 0, flagged: 0, already: 0, noDate: 0, noChild: 0 };
    const present = new Set(items.map(x => { const c = childOf(db, x.child); return c ? keyOf(x, c.id) : ''; }));
    const add = (key, v) => { db.visits.push(v); seen[key] = v.id; sum.added++; if (v.review) sum.flagged++; };
    const flag = (key, v, review) => { v.review = review; seen[key] = v.id; sum.flagged++; };

    for (const x of items) {
      const child = childOf(db, x.child);
      if (!child) { sum.noChild++; continue; }
      const key = keyOf(x, child.id);
      if (Object.prototype.hasOwnProperty.call(seen, key)) { sum.already++; continue; }
      const untimed = x.time && seen[keyOf(Object.assign({}, x, { time: '' }), child.id)];
      if (untimed) {
        const v = db.visits.find(y => y.id === untimed);
        if (v && !v.time && v.date === x.date) v.time = x.time;
        seen[key] = untimed; sum.already++; continue;
      }
      const next = { date: x.date, time: x.time, clinic: x.clinic, address: x.address, phone: x.phone };

      if (x.status === 'Booking') {
        if (!x.date) { sum.noDate++; continue; }
        // The row for this email was edited in the sheet: the old key is no longer there.
        const before = Object.keys(seen).find(k => k.startsWith(x.emailId + '~' + child.id + '~') && k.endsWith('~Booking') && !present.has(k));
        if (before) {
          const v = db.visits.find(y => y.id === seen[before]);
          if (v && (v.date !== x.date || (x.time && v.time !== x.time))) flag(key, v, Object.assign({ kind: 'changed' }, next));
          else { seen[key] = seen[before]; sum.already++; }
          continue;
        }
        const same = db.visits.find(v => v.child === child.id && !v.cancelled && v.date === x.date && (x.time && v.time ? v.time === x.time
          : (x.clinic && fold(v.clinic) === fold(x.clinic)) || v.cat === category(db, child.id, x.type).id));
        if (same) { seen[key] = same.id; sum.already++; continue; }
        const other = otherDate(db, child.id, x);
        add(key, newVisit(db, child.id, x, other ? { review: { kind: 'twin', other: other.id } } : x.review ? { review: { kind: 'check' } } : {}));
        continue;
      }

      const found = findTarget(db, seen, child.id, x), v = found.visit;
      if (x.status === 'Cancelled') {
        if (v && !v.cancelled) flag(key, v, { kind: 'cancelled' });
        else if (v || found.gone) { seen[key] = v ? v.id : ''; sum.already++; }
        else if (x.date) add(key, newVisit(db, child.id, x, { cancelled: true, review: { kind: 'unmatched-cancel' } }));
        else sum.noDate++;
      } else {
        if (v && x.date && v.date === x.date && (!x.time || v.time === x.time)) { seen[key] = v.id; sum.already++; }
        else if (v) flag(key, v, Object.assign({ kind: 'moved' }, next));
        else if (x.date) add(key, newVisit(db, child.id, x, { review: { kind: 'unmatched-move', oldDate: x.oldDate } }));
        else sum.noDate++;
      }
    }
    sync.last = new Date().toISOString();
    return sum;
  }

  /* The appointment a "which is right?" question compares with. If an earlier answer removed that one, take
     another upcoming one like it; none means there is nothing left to ask. */
  function partner(db, v) {
    const o = db.visits.find(x => x.id === v.review.other && !x.cancelled);
    return o || db.visits.find(x => x.id !== v.id && x.child === v.child && x.cat === v.cat && !x.cancelled && !x.pending &&
      x.date >= iso(new Date()) && fold(x.clinic) === fold(v.clinic) && Math.abs(new Date(x.date) - new Date(v.date)) <= 60 * 864e5) || null;
  }
  function tidy(db) {
    db.visits.forEach(v => {
      if (!v.review || v.review.kind !== 'twin') return;
      const o = !v.cancelled && partner(db, v);
      if (o) v.review.other = o.id; else delete v.review;
    });
  }

  /* The user's answer to a flag. */
  function resolve(db, id, yes) {
    const v = db.visits.find(x => x.id === id), r = v && v.review;
    if (!r) return;
    if (yes && r.kind === 'cancelled') v.cancelled = true;
    if (yes && (r.kind === 'moved' || r.kind === 'changed') && date(r.date)) {
      v.date = r.date; v.pending = false;
      if (time(r.time)) v.time = r.time;
      // Anything filled in from the email has not been confirmed, so the appointment is "to check" again.
      ['clinic', 'address', 'phone'].forEach(f => { if (!v[f] && r[f]) { v[f] = clean(r[f]); v.emailData = true; delete v.checked; } });
    }
    if (r.kind === 'twin') {
      const other = partner(db, v);
      if (yes === 'other') v.cancelled = true;
      else if (yes && other) other.cancelled = true;
      if (other && other.review && other.review.other === v.id) delete other.review;
    }
    delete v.review;
    tidy(db);
  }

  /* ---------- what the app shows ---------- */
  const ICON = '<span aria-hidden="true">!</span> ';
  const tag = v => (v && v.review ? ' <span class="tg gsync-tag">' + ICON + esc(t('tag')) + '</span>' : '');

  function review(v) {
    const r = v && v.review;
    if (!r) return '';
    const when = nice(date(r.date)) + (time(r.time) ? ', ' + time(r.time) : '');
    let msg = t('check2'), yes = '', other = '', keep = t('keep');
    if (r.kind === 'moved') { msg = date(r.date) ? t('moved', { d: when }) : t('movedNo'); if (date(r.date)) yes = t('useNew'); }
    else if (r.kind === 'changed') { msg = t('changed', { d: when }); yes = t('useNew'); }
    else if (r.kind === 'cancelled') { msg = t('cancelled'); yes = t('doCancel'); }
    else if (r.kind === 'twin') {
      const o = partner(app().db(), v);
      if (o) { const d = nice(o.date) + (o.time ? ', ' + o.time : ''); msg = t('twin', { d }); yes = t('keepThis'); other = t('keepOther'); keep = t('keepBoth'); }
    }
    else if (r.kind === 'unmatched-move') msg = date(r.oldDate) ? t('umove', { o: nice(r.oldDate) }) : t('umoveNo');
    else if (r.kind === 'unmatched-cancel') msg = t('ucancel');
    const btn = (act, label, soft) => '<button type="button" class="btn' + (soft ? ' soft' : '') + '" data-sync="' + act + '" data-id="' + esc(v.id) + '">' + esc(label) + '</button>';
    return '<div class="conf gsync-review" role="group" aria-label="' + esc(t('tag')) + '"><p>' + esc(msg) + '</p><div class="pacts">' +
      (yes ? btn('accept', yes) + (other ? btn('other', other, true) : '') + btn('keep', keep, true) : btn('keep', t('seen'))) + '</div></div>';
  }

  /* ---------- Google: choose the sheet, read it. The token comes from app/drive.js. ---------- */
  let status = '';
  const script = src => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('load')); };
    document.head.appendChild(s);
  });
  let pickerLoading = null;
  function loadPicker() {
    pickerLoading = pickerLoading || (window.google && window.google.picker ? Promise.resolve()
      : script(GAPI).then(() => new Promise(res => window.gapi.load('picker', res)))).catch(e => { pickerLoading = null; throw e; });
    return pickerLoading;
  }
  /* Google's own file chooser. Resolves to the chosen sheet's id, or null if she closed it. */
  async function pick(token) {
    await loadPicker();
    return new Promise(done => {
      const g = window.google.picker;
      new g.PickerBuilder().setOAuthToken(token).setDeveloperKey(cfg().apiKey).setAppId(cfg().appId)
        .addView(new g.DocsView(g.ViewId.SPREADSHEETS).setMode(g.DocsViewMode.LIST))
        .setCallback(data => {
          if (data.action === g.Action.PICKED && data.docs && data.docs[0]) done(data.docs[0].id);
          else if (data.action !== 'loaded') done(null);
        }).build().setVisible(true);
    });
  }
  const sheetId = () => (cfg().scope === 'readonly' ? cfg().sheetId : (app().db().sync || {}).sheetId);
  const on = () => !!app() && configured() && !!(app().db().sync || {}).consent;

  /* One look at the sheet. Returns {code, sum, changed}; it never opens a window. */
  let lastRead = 0;
  async function read(token) {
    const id = sheetId();
    if (!id) return { code: 'none' };
    lastRead = Date.now();
    try {
      const res = await fetch(API + encodeURIComponent(id) + '/values/A:P', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      if (res.status === 401) return { code: 'again' };
      if (res.status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(await res.text().catch(() => ''))) return { code: 'apiOff' };
      if (res.status === 403 || res.status === 404) return { code: 'choose', id };
      if (!res.ok) throw new Error('http');
      const items = parseRows((await res.json()).values), db = app().db();
      if (!on()) return { code: 'none' };   // disconnected while waiting
      const before = JSON.stringify([db.visits, db.sync.seen || {}]), sum = apply(db, items);
      const changed = JSON.stringify([db.visits, db.sync.seen || {}]) !== before;
      app().save();
      return { code: 'done', sum, changed };
    } catch (e) { return { code: e.message === 'bad-sheet' ? 'badSheet' : 'fail' }; }
  }
  /* The sentence for a look at the sheet. asked = she tapped for it, so say something even when nothing is new. */
  function message(r, asked) {
    if (!r || r.code === 'none') return '';
    if (r.code !== 'done') return t(r.code);
    const s = r.sum;
    if (!asked && !r.changed) return '';
    return (s.added ? t('done', { a: s.added }) : '') + (s.flagged ? (s.added ? ' ' : '') + t('check', { f: s.flagged }) : '') + (!s.added && !s.flagged ? t('none') : '') +
      (s.noDate ? ' ' + t('nodate', { n: s.noDate }) : '') + (s.noChild ? ' ' + t('nochild', { n: s.noChild }) : '');
  }
  function show(r) { app().render(); if (app().ask && r.changed !== false) app().ask(); }
  /* Look without being asked: only with a sign-in already there, at most every 15 minutes. It opens no window,
     and when Google says no it changes nothing and says nothing (null). */
  async function auto() {
    const tok = on() && window.CareDrive && window.CareDrive.token();
    if (!tok || !sheetId() || Date.now() - lastRead < 15 * 60000) return null;
    const r = await read(tok);
    if (r.code !== 'done') return null;
    if (r.changed) show(r);
    return r;
  }

  /* Made-up rows, used only in demo mode while the sample family is loaded. */
  function demoRows() {
    const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return iso(x); };
    return [['email_id', 'child', 'type', 'clinic', 'date', 'time', 'address', 'phone', 'status', 'added', 'review', 'ref_email_id', 'old_date', 'old_time'],
      ['demo-0001', 'Sam', 'dentist', 'Smile Kids Dental', d(21), '10:30', 'not stated', '514-555-0166', 'Booking'],
      ['demo-0002', 'Robin', 'eye exam', 'Optique Vision Plus', d(34), '15:15', 'not stated', '581-555-0156', 'Booking'],
      ['demo-0003', 'Sam', 'dentist', 'Smile Kids Dental', d(28), '09:00', 'not stated', '514-555-0166', 'Rescheduled', '', 'YES', 'demo-0001', d(21), '10:30']];
  }

  /* ---------- demo mode only: with Google set up, the one block is drawn by app/drive.js ---------- */
  const unified = () => !!cfg().googleClientId && !!window.CareDrive;
  const btn = (act, label) => '<button type="button" class="mrowbtn" style="margin-top:12px" data-sync="' + act + '"><span>' + esc(label) + '</span></button>';
  function inner() {
    const h = '<h3 class="h3" style="margin-bottom:0">' + esc(t('title')) + '</h3><p class="note" style="margin:8px 0 0">' + esc(t('demo')) + '</p>' + (app().db().sample ? btn('demo', t('demoBtn')) : '');
    return h + '<p class="note" role="status" style="margin:8px 0 0">' + esc(status) + '</p>';
  }
  const section = () => (unified() ? '' : '<div class="abt" id="gsync">' + inner() + '</div>');
  function paint() {
    const el = document.getElementById('gsync');
    if (el) el.innerHTML = inner();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-sync]');
    if (!b || !app()) return;
    const a = b.dataset.sync, db = app().db();
    if (a === 'accept' || a === 'keep' || a === 'other') { const popup = !!b.closest('#modal[data-ask]'); resolve(db, b.dataset.id, a === 'other' ? 'other' : a === 'accept'); app().save(); app().render(); if (popup) app().askNext(); else { app().event(b.dataset.id); if (app().settle) app().settle(); } }
    else if (a === 'demo') {
      const r = { code: 'done', sum: apply(db, parseRows(demoRows())), changed: true };
      app().save(); show(r); status = message(r, true); paint();
    }
  });

  window.CareSync = { section, tag, review, parseRows, apply, resolve, configured, on, sheetId, read, auto, pick, message, show };
})();
