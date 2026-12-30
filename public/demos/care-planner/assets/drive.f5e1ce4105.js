/* The app's one Google connection: shares its data between signed-in devices through a folder in the owner's
 * Google Drive, and signs in for app/sync.js (appointments from the Google Sheet). One consent, one sign-in,
 * one block in Profile, one status line.
 *
 * How it stays safe without any locking from Drive:
 *  - every device writes only ITS OWN file (state-<device>.json), so two devices can never overwrite each other;
 *  - every record carries a version vector, and a device reads all the files and merges them;
 *  - changes that did not see each other are kept side by side until the user picks one;
 *  - deletions are kept as markers, so an old device cannot bring things back.
 * The chosen sheet travels in an extra top-level "sheet" field of each state file, so a new device does not have
 * to choose it. Older versions of the app ignore that field (the records themselves are unchanged).
 * Needs window.CareApp from the app and window.CARE_CONFIG.googleClientId (app/config.js).
 */
(function () {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const GIS = 'https://accounts.google.com/gsi/client';
  const API = 'https://www.googleapis.com/drive/v3/', UP = 'https://www.googleapis.com/upload/drive/v3/';
  const META = 'care-app-drive', DBKEY = 'care-app-v4';   // "care-app" prefix: "Delete all my data" removes it too
  const FORMAT = 'care-app-drive', VERSION = 1, KEEP_BACKUPS = 5;
  const cfg = () => window.CARE_CONFIG || {};
  const app = () => window.CareApp;

  /* ---------- words ---------- */
  const T = {
    en: {
      title: 'Google', notSet: 'Google is not set up yet. See the setup guide.', connect: 'Connect Google',
      ask: 'The app will keep a folder called “Care calendar” in your Google Drive, with your appointments, health details and files, so your devices stay the same. It only opens files it made itself. Use the same Google account on each device.',
      askSheet: 'The app will keep a folder called “Care calendar” in your Google Drive, with your appointments, health details and files, so your devices stay the same. It will also read your appointment list from email, which you choose once, and never change it. It cannot open your other files. Use the same Google account on each device.',
      yes: 'Yes, connect', no: 'Not now', sync: 'Sync now', signin: 'Sign in to sync', tap: 'Tap to sync', off: 'Disconnect Google on this device', loading: 'Loading Google…',
      cont: 'Now tap “Sign in to sync” to continue.', blocked: 'Your browser blocked the Google window. Tap the button again.', closed: 'The Google window was closed. Tap the button to try again.',
      denied: 'Google was not allowed to connect. Tap the button to try again, and allow it.', tapAgain: 'Tap the button to sign in again.',
      choose: 'Choose appointment list', change: 'Choose a different appointment list', needList: 'Last step: choose your appointment list.', picking: 'Choose your appointment list in the Google window.',
      share: 'Also share between your devices', addSheet: 'Also get appointments from email', who: 'On your other devices, sign in as {a}.', start: 'Remove the sample family', listOk: 'Up to date ({t}).',
      offDone: 'Google is disconnected on this device. Everything stays on this device and in your Drive.', again: 'Please tap the button to sign in again.', working: 'Syncing…', ok: 'Up to date ({t}).',
      net: 'No connection. Your changes are safe on this device and will be sent later.', google: 'Google did not accept the request. Your changes are safe on this device.',
      full: 'Your Google Drive is full. Your changes are safe on this device.', newer: 'Another device has a newer version of the app. Update this one to keep syncing.',
      account: 'This device shares with {a}. You signed in as {b}. Nothing was sent. Sign in with {a}.', sample: 'This device only has the sample family, which is never shared. First tap “Clear sample data” below.',
      left: 'One item could not be shared. Everything else is up to date.', partial: 'Some files are not copied yet. They will be tried again.', corrupt: 'One copy in Drive could not be read. It was left as it is.',
      space: 'This device has no room left. Nothing was changed.', later: 'Close this screen to finish syncing.',
      q: 'Two devices changed this differently. Which one is right?', keep: 'Keep this one', gone: 'Deleted', opt: 'Choice {n}',
      kid: 'Profile', med: 'Medicine', meas: 'Height and weight', cat: 'Category', ord: 'Order of the cards', visit: 'Appointment', vf: 'Attached file', uns: 'Unsorted file', none: '(empty)', yesW: 'yes', noW: 'no'
    },
    fr: {
      title: 'Google', notSet: 'Google n’est pas encore configuré. Voir le guide.', connect: 'Connecter Google',
      ask: 'L’application gardera un dossier « Care calendar » dans votre Google Drive, avec vos rendez-vous, renseignements de santé et fichiers, pour que vos appareils restent pareils. Elle n’ouvre que les fichiers qu’elle a créés. Utilisez le même compte Google sur chaque appareil.',
      askSheet: 'L’application gardera un dossier « Care calendar » dans votre Google Drive, avec vos rendez-vous, renseignements de santé et fichiers, pour que vos appareils restent pareils. Elle lira aussi votre liste de rendez-vous reçus par courriel, que vous choisissez une fois, sans jamais la modifier. Elle ne peut pas ouvrir vos autres fichiers. Utilisez le même compte Google sur chaque appareil.',
      yes: 'Oui, connecter', no: 'Pas maintenant', sync: 'Synchroniser', signin: 'Se connecter pour synchroniser', tap: 'Toucher pour synchroniser', off: 'Déconnecter Google sur cet appareil', loading: 'Chargement de Google…',
      cont: 'Touchez maintenant « Se connecter pour synchroniser » pour continuer.', blocked: 'Votre navigateur a bloqué la fenêtre Google. Touchez le bouton de nouveau.', closed: 'La fenêtre Google a été fermée. Touchez le bouton pour réessayer.',
      denied: 'Google n’a pas été autorisé. Touchez le bouton pour réessayer, puis autorisez.', tapAgain: 'Touchez le bouton pour vous reconnecter.',
      choose: 'Choisir la liste de rendez-vous', change: 'Choisir une autre liste de rendez-vous', needList: 'Dernière étape : choisissez votre liste de rendez-vous.', picking: 'Choisissez votre liste de rendez-vous dans la fenêtre Google.',
      share: 'Partager aussi entre vos appareils', addSheet: 'Recevoir aussi les rendez-vous par courriel', who: 'Sur vos autres appareils, connectez-vous avec {a}.', start: 'Retirer la famille d’exemple', listOk: 'À jour ({t}).',
      offDone: 'Google est déconnecté sur cet appareil. Tout reste sur cet appareil et dans votre Drive.', again: 'Touchez le bouton pour vous reconnecter.', working: 'Synchronisation…', ok: 'À jour ({t}).',
      net: 'Pas de connexion. Vos changements sont conservés ici et seront envoyés plus tard.', google: 'Google a refusé la demande. Vos changements sont conservés ici.',
      full: 'Votre Google Drive est plein. Vos changements sont conservés ici.', newer: 'Un autre appareil a une version plus récente. Mettez celui-ci à jour pour continuer.',
      account: 'Cet appareil partage avec {a}. Vous êtes connecté comme {b}. Rien n’a été envoyé. Connectez-vous avec {a}.', sample: 'Cet appareil ne contient que la famille d’exemple, jamais partagée. Touchez d’abord « Effacer les données d’exemple » ci-dessous.',
      left: 'Un élément n’a pas pu être partagé. Tout le reste est à jour.', partial: 'Certains fichiers ne sont pas encore copiés. Un nouvel essai aura lieu.', corrupt: 'Une copie dans Drive est illisible. Elle a été laissée telle quelle.',
      space: 'Il n’y a plus de place sur cet appareil. Rien n’a été modifié.', later: 'Fermez cet écran pour terminer la synchronisation.',
      q: 'Deux appareils ont changé ceci différemment. Lequel est le bon ?', keep: 'Garder celui-ci', gone: 'Supprimé', opt: 'Choix {n}',
      kid: 'Profil', med: 'Médicament', meas: 'Taille et poids', cat: 'Catégorie', ord: 'Ordre des cartes', visit: 'Rendez-vous', vf: 'Fichier joint', uns: 'Fichier à classer', none: '(vide)', yesW: 'oui', noW: 'non'
    }
  };
  const lang = () => (app() && app().db().lang === 'fr' ? 'fr' : 'en');
  const t = (k, v) => String(T[lang()][k]).replace(/\{(\w)\}/g, (m, n) => (v && n in v ? v[n] : m));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- records: the app's data cut into small pieces that merge separately ---------- */
  const stable = x => (x === null || typeof x !== 'object' ? JSON.stringify(x === undefined ? null : x)
    : Array.isArray(x) ? '[' + x.map(stable).join(',') + ']'
      : '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(x[k])).join(',') + '}');
  function hash(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  const kindOf = key => key.slice(0, key.indexOf(':'));
  const without = (o, keys) => { const r = Object.assign({}, o); keys.forEach(k => delete r[k]); return JSON.parse(JSON.stringify(r)); };
  // "created" is not something the user edits, so two imports of the same email on different days are the same visit.
  const contentHash = (key, d) => (d === null ? null : hash(stable(kindOf(key) === 'visit' ? without(d, ['created']) : d)));
  const fileInfo = id => { const r = app() && app().file(id); return r ? { name: r.name, type: r.type, created: r.created || '', thumb: r.thumb || '' } : null; };

  /* prev = the records we knew last time, used to keep file details when a file is not on this device yet */
  function extract(db, info) {
    const out = new Map(), put = (k, d) => out.set(k, d);
    db.children.forEach(k => {
      put('kid:' + k.id, without(k, ['medList', 'meas', 'attnMin']));
      (k.medList || []).forEach(m => { if (m.id) put('med:' + k.id + ':' + m.id, without(m, [])); });
      (k.meas || []).forEach(m => { if (m.id) put('meas:' + k.id + ':' + m.id, without(m, [])); });
      const ids = db.cats.filter(c => c.child === k.id).sort((a, b) => a.order - b.order).map(c => c.id);
      put('ord:' + k.id, ids);
    });
    db.cats.forEach(c => put('cat:' + c.id, without(c, ['order'])));
    db.visits.forEach(v => {
      put('visit:' + v.id, without(v, ['files']));
      (v.files || []).forEach(f => put('vf:' + v.id + ':' + f, info('vf:' + v.id + ':' + f, f)));
    });
    (db.unsortedFiles || []).forEach(u => put('uns:' + u.id, Object.assign({}, info('uns:' + u.id, u.id), without(u, []))));
    const s = db.sync || {};
    Object.keys(s.seen || {}).forEach(k => put('seen:' + k, String(s.seen[k])));
    return out;
  }

  /* ---------- the built-in sample family is recognised by signatures taken when it was made ---------- */
  const KID_HEALTH = ['dob', 'diag', 'allergies', 'meds', 'cond', 'fdoc', 'ins', 'comfort', 'imm'];
  function seedSig(db) {
    const sig = {};
    for (const [k, d] of extract(db, () => ({ sample: true }))) sig[k] = contentHash(k, d);
    db.children.forEach(k => KID_HEALTH.forEach(f => { sig['kid:' + k.id + '.' + f] = hash(stable(k[f] || '')); }));
    return sig;
  }
  const isSeed = (db, key, d) => !!db.seedSig && key in db.seedSig && (kindOf(key) === 'vf' || kindOf(key) === 'uns' || db.seedSig[key] === contentHash(key, d));
  /* children, categories and card order nobody has touched since the sample family was made */
  const pristine = db => [...extract(db, () => ({}))].filter(([k, d]) => ['kid', 'cat', 'ord'].includes(kindOf(k)) && isSeed(db, k, d)).map(([k]) => k);
  /* after the sample content is blanked, those (and only those) still count as untouched */
  function resign(db, keys) {
    const sig = seedSig(db);
    db.seedSig = {};
    keys.forEach(k => { if (k in sig) db.seedSig[k] = sig[k]; });
  }
  /* Data saved before signatures existed: compare with a sample family made now. Its dates are all shifted by the same
     number of days, and French screens may have saved the French wording. Anything that differs counts as hers. */
  function recognise(db) {
    const fresh = app().sample(), sig = {};
    const days = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
    const is = (x, y, f) => (x[f] || '') === (y[f] || '') || (!!(y.fr && y.fr[f]) && x[f] === y.fr[f]);
    const sameVisit = (v, s) => ['child', 'cat', 'time', 'clinic', 'phone', 'email', 'address', 'source'].every(f => (v[f] || '') === (s[f] || '')) &&
      ['title', 'notes', 'result'].every(f => is(v, s, f)) && !v.cancelled === !s.cancelled && !v.date === !s.date &&
      !!(v.follow && v.follow.needed) === !!(s.follow && s.follow.needed) &&
      ((v.follow && v.follow.note) || '') === ((s.follow && s.follow.note) || '');
    const offsets = {};
    db.visits.forEach(v => fresh.visits.forEach(s => { if (v.date && s.date && sameVisit(v, s)) { const n = days(v.date, s.date); offsets[n] = (offsets[n] || 0) + 1; } }));
    const off = Object.keys(offsets).sort((a, b) => offsets[b] - offsets[a])[0];
    const shifted = (a, b) => (!a && !b) || (!!a && !!b && off !== undefined && days(a, b) === +off);
    const mark = (key, d) => { sig[key] = contentHash(key, d); };
    db.visits.forEach(v => { if (fresh.visits.some(s => sameVisit(v, s) && shifted(v.date, s.date))) mark('visit:' + v.id, without(v, ['files'])); });
    Object.keys(fresh.seedSig).filter(k => /^(vf|uns):/.test(k)).forEach(k => {
      const fid = k.split(':').pop();
      if (k.startsWith('uns:')) sig[k] = 1; else db.visits.forEach(v => { if ((v.files || []).includes(fid) && sig['visit:' + v.id]) sig['vf:' + v.id + ':' + fid] = 1; });
    });
    db.children.forEach(k => {
      const s = fresh.children.find(c => c.id === k.id);
      if (!s) return;
      let all = is(k, s, 'name') && is(k, s, 'nick');
      KID_HEALTH.forEach(f => { if (f === 'dob' ? shifted(k.dob, s.dob) : is(k, s, f)) sig['kid:' + k.id + '.' + f] = hash(stable(k[f] || '')); else all = false; });
      if (all) mark('kid:' + k.id, without(k, ['medList', 'meas', 'attnMin']));
      (k.medList || []).forEach(m => { if ((s.medList || []).some(x => ['n', 'd', 'f'].every(f => is(m, x, f)))) mark('med:' + k.id + ':' + m.id, without(m, [])); });
      (k.meas || []).forEach(m => { if ((s.meas || []).some(x => x.h === m.h && x.w === m.w && shifted(m.date, x.date))) mark('meas:' + k.id + ':' + m.id, without(m, [])); });
    });
    const shape = c => stable([c.child, c.parent, c.name, c.hue, c.icon, c.m, c.note, !!c.hidden, c.defaults]);
    db.cats.forEach(c => { if (fresh.cats.some(s => s.id === c.id && shape(s) === shape(c))) mark('cat:' + c.id, without(c, ['order'])); });
    const ords = extract(fresh, () => ({}));
    for (const [k, d] of extract(db, () => ({}))) if (kindOf(k) === 'ord' && stable(d) === stable(ords.get(k))) mark(k, d);
    return sig;
  }
  function ownThings(db) {   // anything the user typed on a device that still shows the sample family
    for (const [k, d] of extract(db, () => ({ sample: true }))) {
      if (['ord', 'seen'].includes(kindOf(k))) continue;
      if (!isSeed(db, k, d)) return true;
    }
    return false;
  }
  function stripSample(db) {
    const drop = new Set(), untouched = pristine(db);
    db.visits = db.visits.filter(v => { const keep = !isSeed(db, 'visit:' + v.id, without(v, ['files'])) || (v.files || []).some(f => !db.seedSig['vf:' + v.id + ':' + f]); if (!keep) (v.files || []).forEach(f => drop.add(f)); return keep; });
    db.unsortedFiles = db.unsortedFiles.filter(u => { const keep = !db.seedSig['uns:' + u.id]; if (!keep) drop.add(u.id); return keep; });
    db.children.forEach(k => {
      k.medList = (k.medList || []).filter(m => !isSeed(db, 'med:' + k.id + ':' + m.id, without(m, [])));
      k.meas = (k.meas || []).filter(m => !isSeed(db, 'meas:' + k.id + ':' + m.id, without(m, [])));
      KID_HEALTH.forEach(f => {
        if (db.seedSig['kid:' + k.id + '.' + f] === hash(stable(k[f] || ''))) { k[f] = ''; if (k.fr) delete k.fr[f]; }
      });
    });
    db.cats.forEach(c => { if (isSeed(db, 'cat:' + c.id, without(c, ['order']))) { c.defaults = { clinic: '', phone: '', email: '', address: '', time: '', notes: '' }; delete c.declined; } });
    db.sample = false;
    resign(db, untouched);
    drop.forEach(id => app().dropFile(id));
  }

  /* "Clear sample data and start fresh": only the sample family's untouched content goes. What she added or changed stays. */
  function clearSample(db) {
    if (!db.seedSig) db.seedSig = recognise(db);
    const fresh = app().sample(), untouched = pristine(db);
    // as before, the two profiles stay as they are: name, nickname, birth date and diagnosis
    const keep = db.children.map(k => ({ dob: k.dob, diag: k.diag, frDiag: k.fr && k.fr.diag }));
    stripSample(db);
    db.children.forEach((k, i) => { k.dob = keep[i].dob; k.diag = keep[i].diag; if (k.fr && keep[i].frDiag !== undefined) k.fr.diag = keep[i].frDiag; });
    // usual details that are still the made-up ones go too, even if she renamed or moved the card
    db.cats.forEach(c => {
      const s = fresh.cats.find(x => x.id === c.id);
      if (s && c.defaults && stable(c.defaults) === stable(s.defaults)) c.defaults = { clinic: '', phone: '', email: '', address: '', time: '', notes: '' };
    });
    resign(db, untouched);
  }

  /* ---------- version vectors ---------- */
  const geq = (a, b) => Object.keys(b).every(k => (a[k] || 0) >= b[k]);
  const join = (a, b) => { const r = Object.assign({}, a); Object.keys(b).forEach(k => { r[k] = Math.max(r[k] || 0, b[k]); }); return r; };
  const dominates = (a, b) => geq(a.vv, b.vv) && !geq(b.vv, a.vv);
  const newest = list => list.filter(v => !list.some(w => dominates(w, v)));

  /* Card orders that agree on the cards they share are simply combined. */
  function joinOrders(a, b) {
    const common = x => x.filter(i => a.includes(i) && b.includes(i));
    if (stable(common(a)) !== stable(common(b))) return null;
    const out = a.slice();
    b.forEach((id, i) => { if (!out.includes(id)) out.splice(i ? out.indexOf(b[i - 1]) + 1 : 0, 0, id); });
    return out;
  }

  /* All known versions of one record -> the ones that are still possible. More than one = ask the user. */
  function reduce(key, versions) {
    let list = newest(versions.map(v => ({ vv: v.vv, d: v.d, was: v.was, had: v.had, h: contentHash(key, v.d) })));
    const same = [];
    for (const v of list) {
      const hit = same.find(x => x.h === v.h);
      if (hit) { hit.vv = join(hit.vv, v.vv); hit.was = hit.was || v.was; if (hit.had || v.had) hit.had = [...new Set([...(hit.had || []), ...(v.had || [])])].sort(); } else same.push(v);
    }
    list = same;
    // Confirming an email appointment only adds "checked": if that is all that differs, the confirmation wins.
    if (kindOf(key) === 'visit' && list.length > 1) {
      const bare = v => (v.d === null ? null : contentHash(key, without(v.d, ['checked'])));
      list = list.filter(v => {
        if (v.d === null || v.d.checked === true) return true;
        const hit = list.find(w => w.d && w.d.checked === true && bare(w) === bare(v));
        if (hit) hit.vv = join(hit.vv, v.vv);
        return !hit;
      });
    }
    // The "to check" mark on usual details is worked out by each device: if that is all that differs, keep the marked one.
    if (kindOf(key) === 'cat' && list.length > 1) {
      const bare = v => (v.d === null ? null : contentHash(key, without(v.d, ['unsure'])));
      const marks = v => Object.keys((v.d && v.d.unsure) || {}).length;
      list = list.slice().sort((a, b) => marks(b) - marks(a)).reduce((kept, v) => {
        const hit = v.d && kept.find(w => w.d && bare(w) === bare(v));
        if (hit) hit.vv = join(hit.vv, v.vv); else kept.push(v);
        return kept;
      }, []);
    }
    const gone = list.find(v => v.d === null);                      // an untouched copy of a deleted thing stays deleted
    if (gone) list = list.filter(v => { if (v === gone || v.h !== gone.was) return true; gone.vv = join(gone.vv, v.vv); return false; });
    list = newest(list).sort((a, b) => String(a.h).localeCompare(String(b.h)));
    if (list.length > 1) {
      const kind = kindOf(key);
      const all = () => list.reduce((r, v) => join(r, v.vv), {});
      if (list.every(v => !Object.keys(v.vv).length)) list = [list[list.length - 1]];            // untouched defaults
      else if (kind === 'seen') list = [Object.assign({}, list.find(v => v.d !== null) || list[0], { vv: all() })];  // bookkeeping, not her data
      else if (kind === 'ord') {
        const m = list.reduce((r, v) => (r && v.d ? joinOrders(r, v.d) : null), list[0].d);
        if (m) list = [{ vv: all(), d: m, h: contentHash(key, m) }];
      }
    }
    return list;
  }

  /* ---------- the health card number was removed: drop any stored value ---------- */
  const hasCard = d => !!d && ('hcn' in d || !!(d.fr && 'hcn' in d.fr));
  const dropCard = d => { if (!d) return; delete d.hcn; if (d.fr) delete d.fr.hcn; };
  /* What we remember from the last sync is cleaned in place, without a new version, so it raises no question. */
  function scrubMeta(m) {
    let changed = false;
    Object.keys(m.recs).filter(k => kindOf(k) === 'kid').forEach(key => {
      const r = m.recs[key], out = [];
      r.vs.forEach(v => {
        if (hasCard(v.d)) {
          const old = v.h;
          dropCard(v.d); v.h = contentHash(key, v.d); changed = true;
          if (r.h === old) r.h = v.h;
        }
        const same = out.find(x => x.h === v.h);
        if (same) same.vv = join(same.vv, v.vv); else out.push(v);
      });
      r.vs = out;
    });
    return changed;
  }
  /* called on every load, import and take-over of the app's data */
  function scrub(db) {
    (db.children || []).forEach(k => {
      if (!k) return;
      const sig = db.seedSig, key = 'kid:' + k.id;
      if (sig && hasCard(k)) {
        const rec = () => without(k, ['medList', 'meas', 'attnMin']);
        const untouched = sig[key] === contentHash(key, rec());
        dropCard(k);
        if (untouched) sig[key] = contentHash(key, rec());
      }
      dropCard(k);
      if (sig) delete sig[key + '.hcn'];
    });
    try {
      const m = JSON.parse(localStorage.getItem(META));
      if (m && m.v === 1 && m.recs && scrubMeta(m)) saveMeta(m);
    } catch (e) { /* nothing stored, or unreadable: loadMeta handles it */ }
  }

  /* ---------- local bookkeeping ---------- */
  const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join('');
  const fresh = () => ({ v: 1, dev: rand(), seq: 0, recs: {} });
  function loadMeta() {
    try { const m = JSON.parse(localStorage.getItem(META)); if (m && m.v === 1 && m.recs) { scrubMeta(m); return m; } } catch (e) { /* start again */ }
    return fresh();
  }
  const saveMeta = m => localStorage.setItem(META, JSON.stringify(m));
  const bump = m => (m.seq += 1);
  const isFile = key => kindOf(key) === 'vf' || kindOf(key) === 'uns';

  /* Compare the app's data with what we knew, and give every change a new version. */
  function stamp(meta, db) {
    const known = k => { const r = meta.recs[k]; return r && r.vs.find(v => v.h === r.h); };
    const now = extract(db, (key, id) => fileInfo(id) || (known(key) && known(key).d) || { name: '', type: '', created: '', thumb: '' });
    const set = new Map();
    for (const [key, d] of now) {
      const h = contentHash(key, d), r = meta.recs[key];
      let vs;
      if (!r) vs = [{ vv: isSeed(db, key, d) ? {} : { [meta.dev]: bump(meta) }, d, h }];
      else if (h === r.h || (isFile(key) && r.h !== null)) vs = r.vs.map(v => Object.assign({}, v, v.h === r.h ? { d } : {}));
      else {   // she changed it: the new version follows the one she was looking at
        const base = r.vs.find(v => v.h === r.h) || { vv: {} };
        vs = r.vs.filter(v => v !== base).concat({ vv: join(base.vv, { [meta.dev]: bump(meta) }), d, h });
      }
      set.set(key, { shown: r && isFile(key) && r.h !== null ? r.h : h, vs });
    }
    for (const key of Object.keys(meta.recs)) {
      if (set.has(key)) continue;
      const r = meta.recs[key];
      // Files of an appointment that is not here (deleted, or waiting for her answer) are left alone, so restoring it restores them.
      if (r.h === null || (kindOf(key) === 'vf' && !db.visits.some(v => v.id === key.split(':')[1]))) { set.set(key, { shown: r.h, vs: r.vs.slice() }); continue; }
      const had = kindOf(key) === 'visit' ? Object.keys(meta.recs).filter(k => k.startsWith('vf:' + key.slice(6) + ':') && meta.recs[k].h !== null).map(k => k.split(':')[2]).sort() : undefined;
      const base = r.vs.find(v => v.h === r.h) || { vv: {} };
      set.set(key, { shown: null, vs: r.vs.filter(v => v !== base).concat({ vv: join(base.vv, { [meta.dev]: bump(meta) }), d: null, was: r.h, had, h: null }) });
    }
    return set;
  }

  /* ---------- reading a state file (never trusted blindly) ---------- */
  const ID = /^[\w.\-]{1,80}$/;
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  const idOk = x => typeof x === 'string' && ID.test(x);
  function valueOk(key, d) {
    const kind = kindOf(key), p = key.split(':');
    if (d === null) return true;
    if (kind === 'seen') return typeof d === 'string';
    if (kind === 'ord') return Array.isArray(d) && d.every(idOk);
    if (!obj(d)) return false;
    if (kind === 'vf' || kind === 'uns') return idOk(p[p.length - 1]) && (!d.thumb || /^data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+$/.test(d.thumb));
    if (!idOk(d.id) || d.id !== p[p.length - 1]) return false;
    if (kind === 'kid') return typeof d.name === 'string';
    if (kind === 'cat') return idOk(d.child) && (d.parent === null || idOk(d.parent)) && typeof d.name === 'string' && typeof d.icon === 'string' && typeof d.hue === 'number';
    if (kind === 'visit') return idOk(d.child) && idOk(d.cat) && typeof d.date === 'string' && /^(\d{4,6}-\d\d-\d\d)?$/.test(d.date) && (!d.followOf || idOk(d.followOf)) && (!d.follow || (obj(d.follow) && (!d.follow.followId || idOk(d.follow.followId))));
    return kind === 'med' || kind === 'meas';
  }
  const versionOk = (k, v) => /^(kid|med|meas|cat|ord|visit|vf|uns|seen):/.test(k) && obj(v) && obj(v.vv) && Object.values(v.vv).every(n => Number.isSafeInteger(n) && n >= 0) &&
    (v.had === undefined || (Array.isArray(v.had) && v.had.every(idOk))) && v.d !== undefined && valueOk(k, v.d);
  /* A record that makes no sense is left out; the rest of the file is still used. */
  function parseState(text) {
    let x;
    try { x = JSON.parse(text); } catch (e) { return { bad: true }; }
    if (obj(x) && x.format === FORMAT && x.v > VERSION) return { newer: true };
    if (!(obj(x) && x.format === FORMAT && x.v === VERSION && idOk(x.dev) && obj(x.recs))) return { bad: true };
    const recs = {};
    let bad = false;
    Object.keys(x.recs).forEach(k => {
      const all = Array.isArray(x.recs[k]) ? x.recs[k] : [];
      if (k.startsWith('kid:')) all.forEach(v => { if (obj(v) && obj(v.d)) dropCard(v.d); });
      const good = all.filter(v => versionOk(k, v));
      if (!all.length || good.length < all.length) bad = true;
      if (good.length) recs[k] = good;
    });
    return { state: Object.assign(x, { recs }), bad };
  }

  /* ---------- merge, then write the result into the app ---------- */
  function merge(local, states) {
    const out = new Map();
    const keys = new Set(local.keys());
    states.forEach(s => Object.keys(s.recs).forEach(k => keys.add(k)));
    for (const key of keys) {
      const mine = local.get(key), all = mine ? mine.vs.slice() : [];
      states.forEach(s => { if (Object.prototype.hasOwnProperty.call(s.recs, key)) all.push(...s.recs[key]); });
      const vs = reduce(key, all);
      // keep showing what this device already shows while a question is open
      let pick = mine && vs.find(v => v.h === mine.shown);
      if (!pick) pick = vs.find(v => v.d !== null) || vs[0];
      out.set(key, { pick, vs });
    }
    return out;
  }

  function writeInto(db, merged) {
    const live = kind => [...merged].filter(([k, r]) => kindOf(k) === kind && r.pick.d !== null).map(([k, r]) => [k, JSON.parse(JSON.stringify(r.pick.d))]);
    const ordered = (old, incoming) => {   // keep the local array order, new things at the end
      const m = new Map(incoming.map(x => [x.id, x]));
      const out = old.filter(x => m.has(x.id)).map(x => m.get(x.id));
      const had = new Set(old.map(x => x.id));
      return out.concat(incoming.filter(x => !had.has(x.id)));
    };
    live('kid').forEach(([, d]) => {
      const i = db.children.findIndex(k => k.id === d.id), old = i < 0 ? { medList: [], meas: [] } : db.children[i];
      const next = Object.assign(d, { medList: old.medList || [], meas: old.meas || [] });
      if (old.attnMin !== undefined) next.attnMin = old.attnMin;
      if (i < 0) db.children.push(next); else db.children[i] = next;
    });
    db.children.forEach(k => {
      ['med', 'meas'].forEach(kind => {
        const f = kind === 'med' ? 'medList' : 'meas';
        k[f] = ordered(k[f] || [], live(kind).filter(([key]) => key.split(':')[1] === k.id).map(x => x[1]));
      });
    });
    const oldCats = new Map(db.cats.map(c => [c.id, c]));
    db.cats = live('cat').map(([, d]) => Object.assign(d, { order: oldCats.has(d.id) ? oldCats.get(d.id).order : 1e6 }));
    live('ord').forEach(([key, ids]) => {
      const mine = db.cats.filter(c => c.child === key.slice(4));
      const rank = c => (ids.indexOf(c.id) < 0 ? 1e6 : ids.indexOf(c.id));
      mine.sort((a, b) => rank(a) - rank(b) || a.order - b.order).forEach((c, i) => { c.order = i; });
    });
    db.cats.forEach(c => { if (c.parent && !db.cats.some(p => p.id === c.parent)) c.parent = null; });

    const oldVisits = new Map(db.visits.map(v => [v.id, v]));
    db.visits = ordered(db.visits, live('visit').map(x => x[1]));
    const refs = {};
    live('vf').forEach(([key]) => { const p = key.split(':'); (refs[p[1]] = refs[p[1]] || []).push(p[2]); });
    db.visits.forEach(v => {
      if (!v.follow) v.follow = { needed: false, note: '' };
      const want = refs[v.id] || [], old = (oldVisits.get(v.id) || {}).files || [];
      v.files = old.filter(f => want.includes(f)).concat(want.filter(f => !old.includes(f)));
      // added on one device while its category was deleted on another: keep it visible
      if (!db.cats.some(c => c.id === v.cat)) {
        const other = db.cats.find(c => c.child === v.child && c.other);
        if (other) { if (!v.title) v.title = v.notes || 'Appointment'; v.cat = other.id; }
      }
    });
    db.unsortedFiles = ordered(db.unsortedFiles, live('uns').map(([k, d]) => ({ id: k.slice(4), name: d.name, type: d.type, added: d.added || d.created, child: d.child })));
    // a file added to an appointment that another device deleted goes to "Unsorted" instead of vanishing
    Object.keys(refs).forEach(vid => {
      const r = merged.get('visit:' + vid);
      if (!r || r.vs.some(v => v.d !== null)) return;
      const gone = r.vs[0], had = gone.had || [];
      refs[vid].filter(f => !had.includes(f)).forEach(f => {
        gone.had = had.concat(refs[vid]).filter((x, i, a) => a.indexOf(x) === i).sort();   // handled once
        const info = merged.get('vf:' + vid + ':' + f).pick.d;
        if (!db.unsortedFiles.some(u => u.id === f)) db.unsortedFiles.push({ id: f, name: info.name, type: info.type, added: info.created, child: db.activeChild });
      });
    });
    const seen = {};
    live('seen').forEach(([k, d]) => { seen[k.slice(5)] = d; });
    if (Object.keys(seen).length) { db.sync = db.sync || {}; db.sync.seen = seen; }
  }

  const metaRecs = merged => {
    const out = {};
    for (const [k, r] of merged) out[k] = { h: r.pick.h, vs: r.vs.map(v => ({ vv: v.vv, h: v.h, was: v.was, had: v.had, d: v.d })) };
    return out;
  };
  const wire = v => (v.d === null ? { vv: v.vv, d: null, was: v.was, had: v.had } : { vv: v.vv, d: v.d });
  /* left = how many of our own records cannot be written in a form other devices accept (they stay on this device) */
  function stateFile(meta) {
    let left = 0;
    const recs = Object.fromEntries(Object.keys(meta.recs).sort().map(k => {
      const all = meta.recs[k].vs.map(wire), good = all.filter(v => versionOk(k, v));
      if (good.length < all.length) left++;
      return [k, good];
    }).filter(x => x[1].length));
    return Object.assign(new String(JSON.stringify({ format: FORMAT, v: VERSION, dev: meta.dev, seq: meta.seq, recs, sheet: meta.sheet })), { left });
  }

  /* Save the app's data and check it really was saved, before we record that we have it. */
  function commit(meta) {
    app().save();
    if (localStorage.getItem(DBKEY) !== JSON.stringify(app().db())) throw fail('space');
    try { saveMeta(meta); } catch (e) { throw fail('space'); }
  }
  const fail = code => Object.assign(new Error(code), { code });
  /* Another window of the app saved. Take its data over at once: otherwise this window's next save would drop what
     was just synced there, and the sync after that would take the gap for a deletion. */
  window.addEventListener('storage', e => { if (e.key === DBKEY && e.newValue && app() && localStorage.getItem(META)) app().adopt(e.newValue); });

  /* ---------- Google Drive (plain REST) ---------- */
  let token = null, tokenUntil = 0, client = null, ready = false, asking = false, running = null, status = null, after = 'tap', picking = false;
  const signedIn = () => !!token && Date.now() < tokenUntil;

  async function call(url, opt) {
    if (!signedIn()) throw fail('again');
    opt = opt || {};
    let res;
    try { res = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opt.headers), cache: 'no-store' })); }
    catch (e) { throw fail('net'); }
    if (res.status === 401) { token = null; throw fail('again'); }
    if (res.status === 404) throw fail('missing');
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw fail(/storageQuota/i.test(body) ? 'full' : res.status >= 500 || res.status === 429 ? 'net' : 'google');
    }
    return res;
  }
  const json = async (url, opt) => { const r = await call(url, opt); try { return await r.json(); } catch (e) { throw fail('net'); } };
  async function list() {
    const files = [];
    let page = '';
    const q = "trashed = false and 'me' in owners";
    do {
      const r = await json(API + 'files?q=' + encodeURIComponent(q) + '&spaces=drive&pageSize=1000&fields=' + encodeURIComponent('nextPageToken,files(id,name,appProperties,createdTime,modifiedTime,mimeType)') + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
      files.push(...(r.files || []));
      page = r.nextPageToken;
    } while (page);
    return files;
  }
  const of = (files, care) => files.filter(f => f.appProperties.care === care);
  async function folder(files) {
    const f = of(files, 'folder').sort((a, b) => String(a.createdTime).localeCompare(String(b.createdTime)) || a.id.localeCompare(b.id))[0];
    if (f) return f.id;
    const made = await json(API + 'files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Care calendar', mimeType: 'application/vnd.google-apps.folder', appProperties: { care: 'folder' } }) });
    files.push({ id: made.id, appProperties: { care: 'folder' }, createdTime: '' });
    return made.id;
  }
  async function create(meta, blob, type) {
    if (blob.size <= 4 * 1024 * 1024) {
      const b = 'care' + rand();
      const body = await new Blob(['--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + type + '\r\n\r\n', blob, '\r\n--' + b + '--']).arrayBuffer();   // plain bytes, not a Blob
      return json(UP + 'files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body });
    }
    const start = await call(UP + 'files?uploadType=resumable&fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type }, body: JSON.stringify(meta) });
    const to = start.headers.get('Location');
    if (!to) throw fail('google');
    return json(to, { method: 'PUT', headers: { 'Content-Type': type }, body: await blob.arrayBuffer() });
  }
  const update = (id, text) => json(UP + 'files/' + encodeURIComponent(id) + '?uploadType=media&fields=id', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text });
  const download = id => call(API + 'files/' + encodeURIComponent(id) + '?alt=media');

  /* ---------- one sync ---------- */
  const refsIn = meta => {   // every file that any version of the data still points to
    const out = new Map();
    Object.keys(meta.recs).forEach(k => {
      const kind = kindOf(k);
      if (kind !== 'vf' && kind !== 'uns') return;
      const d = meta.recs[k].vs.map(v => v.d).find(Boolean);
      const visit = kind === 'vf' && meta.recs['visit:' + k.split(':')[1]];
      if (d && !(visit && visit.vs.every(v => v.d === null))) out.set(k.split(':').pop(), d);
    });
    return out;
  };

  /* ---------- which appointment sheet: chosen once, remembered through the Drive data ---------- */
  const sheetOn = () => !!(window.CareSync && window.CareSync.on());
  const sheetPossible = () => !!(window.CareSync && window.CareSync.configured());
  const chosenByHand = () => sheetPossible() && cfg().scope !== 'readonly';
  const sheetOk = x => obj(x) && idOk(x.id) && Number.isSafeInteger(x.at) && x.at >= 0;
  /* newest choice wins; a sheet this device could not open is not taken again */
  function shareSheet(meta, db, states, spreadsheets) {
    const mine = db.sync && db.sync.sheetId;
    if (mine && idOk(mine) && (!meta.sheet || meta.sheet.id !== mine)) meta.sheet = { id: mine, at: 0 };
    states.forEach(s => { if (sheetOk(s.sheet) && s.sheet.id !== meta.sheetBad && (!meta.sheet || s.sheet.at > meta.sheet.at)) meta.sheet = { id: s.sheet.id, at: s.sheet.at }; });
    if (!sheetOn() || !chosenByHand()) return;
    // chosen on a device that does not share yet: Google lists for us only the spreadsheets this app was given
    if (!meta.sheet && spreadsheets.length === 1 && spreadsheets[0].id !== meta.sheetBad && idOk(spreadsheets[0].id)) meta.sheet = { id: spreadsheets[0].id, at: 0 };
    if (meta.sheet && (!mine || meta.sheet.at > 0)) db.sync.sheetId = meta.sheet.id;
  }
  function chose(id) {
    const m = loadMeta();
    delete m.sheetBad;
    m.sheet = { id, at: Math.max(Date.now(), ((m.sheet && m.sheet.at) || 0) + 1) };
    saveMeta(m);
    const db = app().db(); db.sync = db.sync || {}; db.sync.sheetId = id; app().save();
  }
  function cannotOpen(id) {
    const m = loadMeta();
    m.sheetBad = id;
    if (m.sheet && m.sheet.id === id) delete m.sheet;
    saveMeta(m);
    const db = app().db(); if (db.sync) delete db.sync.sheetId; app().save();
  }
  function choose() {
    if (picking || !signedIn()) return;
    picking = true; say('picking');
    window.CareSync.pick(token).then(id => {
      picking = false;
      if (id && sheetOn()) { chose(id); (running || Promise.resolve()).then(() => syncNow('tap')); } else say('needList');
    }, () => { picking = false; say('net'); });
  }

  async function run() {
    const about = await json(API + 'about?fields=' + encodeURIComponent('user(permissionId,emailAddress)'));
    const who = about.user || {};
    if (!who.permissionId) throw fail('google');
    let meta = loadMeta();
    if (meta.account && meta.account.id !== who.permissionId) throw Object.assign(fail('account'), { vars: { a: meta.account.email, b: who.emailAddress } });

    const all = await list();
    const files = all.filter(f => f.appProperties && f.appProperties.care);
    const spreadsheets = all.filter(f => f.mimeType === 'application/vnd.google-apps.spreadsheet');
    const states = [];
    let corrupt = false, own = null, damaged = null;
    for (const f of of(files, 'state').sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)))) {
      let text;
      try { text = await (await download(f.id)).text(); }
      catch (e) { if (e.code === 'missing') continue; throw e.code ? e : fail('net'); }
      const p = parseState(text);
      if (p.newer) throw fail('newer');
      const isOwn = f.appProperties.dev === meta.dev;
      if (p.bad) { corrupt = true; if (isOwn) damaged = f; }
      if (!p.state) continue;
      states.push(p.state);
      if (isOwn && !p.bad && !own) own = { id: f.id, dev: f.appProperties.dev, text };
    }

    // ---- from here to the upload nothing is awaited, so the user cannot change data half way ----
    if (app().hold()) throw fail('later');
    app().flush();
    meta = loadMeta();
    let db = app().db();
    if (db.sample && Object.keys(meta.recs).length) meta = Object.assign(fresh(), { account: meta.account, consent: meta.consent, sheet: meta.sheet, sheetBad: meta.sheetBad });   // the app's data was reset
    if (db.sample) {
      if (!db.seedSig) db.seedSig = recognise(db);
      if (!states.length && !ownThings(db)) throw fail('sample');
      stripSample(db);
    }
    if (states.some(s => s.dev === meta.dev && s.seq > meta.seq)) meta.dev = rand();   // this device was rolled back: take a new name
    meta.account = { id: who.permissionId, email: who.emailAddress || '' };
    const before = String(stateFile(meta)), dataBefore = stable(db), had = refsIn(meta);
    shareSheet(meta, db, states, spreadsheets);
    const merged = merge(stamp(meta, db), states);
    writeInto(db, merged);
    meta.recs = metaRecs(merged);
    // what writeInto itself had to adjust (orphans) is a change of ours, so record it now
    const settled = merge(stamp(meta, db), []);
    meta.recs = metaRecs(settled);
    commit(meta);
    const changed = stable(db) !== dataBefore;
    if (changed || before !== String(stateFile(meta))) app().redraw();

    // ---- files, then our state file, then a backup ----
    let partial = false;
    const parent = await folder(files);
    const want = refsIn(meta);
    const cloud = new Map(of(files, 'blob').map(f => [f.appProperties.fid, f.id]));
    let got = false;
    for (const [fid, info] of want) {
      try {
        const local = app().file(fid);
        if (local && local.blob && !cloud.has(fid)) {
          await create({ name: (info.name || 'file').slice(0, 100), parents: [parent], appProperties: { care: 'blob', fid } }, local.blob, local.type || 'application/octet-stream');
        } else if (!local && cloud.has(fid)) {
          const data = await (await download(cloud.get(fid))).blob();
          const type = info.type === 'application/pdf' ? info.type : 'image/jpeg';
          await app().putFile({ id: fid, name: info.name || 'file', type, size: data.size, created: info.created, thumb: info.thumb || '', blob: new Blob([data], { type }) });
          got = true;
        } else if (!local && !cloud.has(fid)) partial = true;
      } catch (e) {
        if (e.code === 'again') throw e;
        partial = true;
      }
    }
    had.forEach((_, fid) => { if (!want.has(fid) && cloud.has(fid)) app().dropFile(fid); });
    if (got && !app().hold()) app().redraw();

    const file = stateFile(meta), text = String(file);
    // our own damaged file is set aside (never deleted) and a good one written
    if (damaged) await call(API + 'files/' + encodeURIComponent(damaged.id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'damaged-' + damaged.name, appProperties: { care: 'damaged' } }) });
    if (!own || own.dev !== meta.dev) await create({ name: 'state-' + meta.dev + '.json', parents: [parent], appProperties: { care: 'state', dev: meta.dev } }, new Blob([text]), 'application/json');
    else if (own.text !== text) await update(own.id, text);
    await backup(files, parent, meta.dev).catch(e => { if (e.code === 'again') throw e; });
    return { partial, corrupt, left: file.left };
  }

  /* One dated copy per day (the app's own backup format, so Profile -> Import can read it). Only the newest few are kept. */
  async function backup(files, parent, dev) {
    const day = new Date().toISOString().slice(0, 10), have = of(files, 'backup');
    if (have.some(f => f.appProperties.day === day)) return;
    const state = without(app().db(), ['consent', 'sync', 'seedSig']);
    const made = await create({ name: 'backup-' + day + '.json', parents: [parent], appProperties: { care: 'backup', day, dev } },
      new Blob([JSON.stringify({ format: 'care-app-export', version: 1, drive: true, exported: new Date().toISOString(), state, files: [] })]), 'application/json');
    const old = have.concat({ id: made.id, appProperties: { day } }).sort((a, b) => String(b.appProperties.day).localeCompare(String(a.appProperties.day))).slice(KEEP_BACKUPS);
    for (const f of old) await call(API + 'files/' + encodeURIComponent(f.id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  }

  const consented = () => !!loadMeta().consent;   // sharing through Drive
  const connected = () => !!cfg().googleClientId && !!app() && (consented() || sheetOn());
  let seen = null;   // the saved data as last synced, to notice a change
  const clock = () => new Date().toLocaleTimeString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { hour: 'numeric', minute: '2-digit' });
  const shareNow = () => {
    seen = localStorage.getItem(DBKEY);
    const locked = navigator.locks ? () => navigator.locks.request('care-drive', run) : run;
    return locked().then(r => {
      seen = localStorage.getItem(DBKEY);
      return { k: r.left ? 'left' : r.partial ? 'partial' : r.corrupt ? 'corrupt' : 'ok', v: { t: clock() }, ok: true };
    }, e => ({ k: T.en[e.code] ? e.code : 'google', v: e.vars }));
  };
  /* One round: share with the other devices, then look for emailed appointments.
     how: 'auto' (nobody asked), 'tap' (the small button), 'block' (the button in Profile: may open the sheet chooser) */
  async function round(how) {
    const asked = how !== 'auto';
    let drive = null, mail = null, needList = false;
    if (consented()) {
      drive = await shareNow();
      // the wrong account or an expired sign-in: nothing else is tried
      if (drive.k === 'account' || drive.k === 'again') return { drive };
    }
    if (sheetOn() && !(drive && drive.k === 'later') && !(how === 'auto' && app().hold())) {
      if (!window.CareSync.sheetId()) needList = chosenByHand();
      else {
        mail = asked ? await window.CareSync.read(token) : await window.CareSync.auto();
        if (mail && mail.code === 'again') { token = null; return { drive: null, mail: { k: 'again' } }; }
        if (mail && mail.code === 'choose') cannotOpen(mail.id);
        if (mail && mail.code === 'done') {
          if (asked) window.CareSync.show(mail);
          // send on what just arrived; a sample device that now has real appointments can start sharing
          if (mail.changed && drive && (drive.ok || drive.k === 'sample')) drive = await shareNow();
        }
      }
    }
    return { drive, mail, needList, how };
  }
  function syncNow(how) {
    how = typeof how === 'string' ? how : 'auto';
    if (!connected()) return Promise.resolve();
    if (!signedIn()) { say('again'); return Promise.resolve(); }
    if (running) return how === 'auto' ? running : running.then(() => syncNow(how));
    say('working');
    let open = false;
    running = round(how).then(r => {
      const parts = [], d = r.drive;
      let mail = r.mail && (r.mail.k ? t(r.mail.k) : window.CareSync.message(r.mail, how !== 'auto'));
      if (d && !d.ok && r.mail && r.mail.code === 'fail') mail = '';   // one "no connection" is enough
      if (d) parts.push({ k: d.k, v: d.v });
      else if (!d && !(r.mail && r.mail.code && r.mail.code !== 'done') && !(r.mail && r.mail.k) && !r.needList) parts.push({ k: 'listOk', v: { t: clock() } });
      if (mail) parts.push({ text: mail });
      if (r.needList) parts.push({ k: 'needList' });
      say(parts);
      // the sheet chooser opens by itself only right after she asked, and never over a refused account
      open = r.needList && r.how === 'block';
    }).catch(() => say('google')).finally(() => { running = null; paint(); if (open) choose(); });
    return running;
  }

  /* ---------- the user's answers ---------- */
  const questions = () => { const m = loadMeta(); return Object.keys(m.recs).filter(k => m.recs[k].vs.length > 1).map(k => ({ key: k, rec: m.recs[k] })); };
  function answer(key, h) {
    app().flush();
    const meta = loadMeta(), db = app().db();
    const set = stamp(meta, db), r = set.get(key);
    if (!r) return;
    const v = r.vs.find(x => String(x.h) === h);
    if (!v) { paint(); return; }
    const all = r.vs.reduce((a, x) => join(a, x.vv), {});
    r.vs = [{ vv: join(all, { [meta.dev]: bump(meta) }), d: v.d, h: v.h, had: v.had, was: v.d === null ? (v.was || (r.vs.find(x => x.d !== null) || {}).h) : undefined }];
    r.shown = v.h;
    const merged = merge(set, []);
    writeInto(db, merged);
    meta.recs = metaRecs(merged);
    try { commit(meta); } catch (e) { say('space'); return; }
    app().redraw();
    syncNow();
  }

  /* a plain description of one version, showing what differs */
  const SKIP = new Set(['id', 'child', 'created', 'snooze', 'fr', 'i18n', 'thumb', 'source', 'emailId', 'other', 'unsorted', 'followId', 'emailData', 'unsure']);
  const LABEL = { en: { date: 'Date', time: 'Time', clinic: 'Clinic', phone: 'Phone', email: 'Email', address: 'Address', notes: 'Notes', result: 'Result', title: 'Title', cancelled: 'Cancelled', name: 'Name', nick: 'Nickname', dob: 'Birth date', diag: 'Diagnosis', allergies: 'Allergies', meds: 'Medicine notes', cond: 'Conditions', fdoc: 'Family doctor', ins: 'Insurance', comfort: 'Comfort', imm: 'Vaccines', n: 'Name', d: 'Dose', f: 'How often', h: 'Height', w: 'Weight', hidden: 'Hidden', note: 'How often', cat: 'Category', follow: 'Follow-up', pending: 'Needs a date', defaults: 'Usual details', review: 'To check', checked: 'Confirmed', parent: 'Inside', hue: 'Colour', icon: 'Icon', m: 'Months' },
    fr: { date: 'Date', time: 'Heure', clinic: 'Clinique', phone: 'Téléphone', email: 'Courriel', address: 'Adresse', notes: 'Notes', result: 'Résultat', title: 'Titre', cancelled: 'Annulé', name: 'Nom', nick: 'Surnom', dob: 'Naissance', diag: 'Diagnostic', allergies: 'Allergies', meds: 'Notes médicaments', cond: 'Conditions', fdoc: 'Médecin de famille', ins: 'Assurance', comfort: 'Réconfort', imm: 'Vaccins', n: 'Nom', d: 'Dose', f: 'Fréquence', h: 'Taille', w: 'Poids', hidden: 'Masqué', note: 'Fréquence', cat: 'Catégorie', follow: 'Suivi', pending: 'Date à fixer', defaults: 'Détails habituels', review: 'À vérifier', checked: 'Confirmé', parent: 'Dans', hue: 'Couleur', icon: 'Icône', m: 'Mois' } };
  const nice = d => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(d + 'T12:00:00').toLocaleDateString(lang() === 'fr' ? 'fr-CA' : 'en-CA', { day: 'numeric', month: 'long', year: 'numeric' }) : d || '');
  const catName = id => { const c = app().db().cats.find(x => x.id === id); return c ? (lang() === 'fr' && c.i18n && c.i18n.fr && c.i18n.fr.name) || c.name : ''; };
  function show(key, val) {
    if (val === true) return t('yesW');
    if (val === false) return t('noW');
    if (key === 'date' || key === 'dob') return nice(val) || t('none');
    if (key === 'cat' || key === 'parent') return catName(val) || t('none');
    if (val && typeof val === 'object') return Object.values(val).filter(x => x !== '' && x !== false && x !== null && typeof x !== 'object').map(x => (x === true ? t('yesW') : x)).join(', ') || t('none');
    return val === '' || val == null ? t('none') : String(val);
  }
  function describe(key, v, others) {
    if (v.d === null) return '<b>' + esc(t('gone')) + '</b>';
    if (Array.isArray(v.d)) return esc(v.d.map(catName).filter(Boolean).join(', '));
    const keys = Object.keys(v.d).filter(k => !SKIP.has(k));
    let diff = keys.filter(k => others.some(o => o.d && stable(o.d[k]) !== stable(v.d[k])));
    // against a deletion there is nothing to compare with, so say what would be kept
    if (!diff.length) diff = keys.filter(k => ['date', 'time', 'clinic', 'name', 'n', 'd', 'h', 'w', 'title', 'notes', 'result'].includes(k) && v.d[k] !== '');
    return diff.slice(0, 8).map(k => esc(LABEL[lang()][k] || k) + ': <b>' + esc(show(k, v.d[k]).slice(0, 160)) + '</b>').join('<br>');
  }
  function heading(q) {
    const kind = kindOf(q.key), d = q.rec.vs.map(v => v.d).find(Boolean) || {};
    const p = q.key.split(':');
    const kid = app().db().children.find(k => k.id === (d.child || p[1]));
    const what = kind === 'visit' ? [catName(d.cat) || d.title, nice(d.date)].filter(Boolean).join(', ') : kind === 'cat' ? catName(d.id) || d.name : d.name || d.n || nice(d.date);
    return [t(kind), kid && kid.name, what !== (kid && kid.name) && what].filter(Boolean).join(' · ');
  }
  function questionHtml(q) {
    return '<div class="conf gdrive-q" role="group" style="margin-top:12px"><p><b>' + esc(heading(q)) + '</b><br>' + esc(t('q')) + '</p>' + q.rec.vs.map((v, i) =>
      '<p class="note" style="margin:8px 0 4px;overflow-wrap:anywhere">' + esc(t('opt', { n: i + 1 })) + '<br>' + describe(q.key, v, q.rec.vs.filter(o => o !== v)) + '</p>' +
      '<button type="button" class="btn soft" data-drive="pick" data-k="' + esc(q.key) + '" data-h="' + esc(String(v.h)) + '">' + esc(t('keep')) + '</button>').join('') + '</div>';
  }

  /* ---------- sign-in and the one block on the Profile screen ---------- */
  const scopes = () => (sheetPossible() && cfg().scope === 'readonly' ? SCOPE + ' https://www.googleapis.com/auth/spreadsheets.readonly' : SCOPE);
  let loading = null;
  function loadGoogle() {
    loading = loading || new Promise((res, rej) => {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) { res(); return; }
      const s = document.createElement('script');
      s.src = GIS; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('load')); };
      document.head.appendChild(s);
    }).then(() => {
      client = window.google.accounts.oauth2.initTokenClient({
        client_id: cfg().googleClientId, scope: scopes(),
        callback: r => {
          if (!r || r.error || !r.access_token) { say(r && r.error === 'access_denied' ? 'denied' : 'tapAgain'); return; }
          token = r.access_token; tokenUntil = Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000;
          if (after === 'choose') { after = 'tap'; choose(); } else syncNow(after);
        },
        error_callback: e => say(e && e.type === 'popup_failed_to_open' ? 'blocked' : e && e.type === 'popup_closed' ? 'closed' : 'tapAgain')
      });
      ready = true; paint();
    }).catch(() => { loading = null; say('net'); });
    return loading;
  }
  function ask() {
    const acct = loadMeta().account;
    client.requestAccessToken(acct ? { prompt: '', login_hint: acct.email } : undefined);
  }
  /* Must be called straight from a tap, or the Google window is blocked. */
  function signIn(how) {
    after = how;
    if (signedIn()) { syncNow(how); return; }
    if (ready) { ask(); return; }
    say('loading');
    loadGoogle().then(() => {
      if (!ready) return;
      // if the browser no longer counts this as her tap, one more tap is needed
      if (!navigator.userActivation || navigator.userActivation.isActive) ask(); else say('cont');
    });
  }

  const fresher = () => !!app() && !!app().db().sample && !!cfg().googleClientId && !consented() && !sheetOn() && !loadMeta().account && !loadMeta().off;
  const btn = (act, label, off) => '<button type="button" class="mrowbtn" style="margin-top:12px" data-drive="' + act + '"' + (off ? ' disabled' : '') + '><span>' + esc(label) + '</span></button>';
  const line = x => (x.text !== undefined ? x.text : t(x.k, x.v));
  const statusText = () => (status ? status.map(line).join(' ') : '');
  function inner() {
    let h = '<h3 class="h3" style="margin-bottom:0">' + esc(t('title')) + '</h3>';
    if (!cfg().googleClientId) return h + '<p class="note" role="status" style="margin:8px 0 0">' + esc(t('notSet')) + '</p>';
    const share = consented(), mail = sheetOn(), busy = !ready && !!loading;
    if (asking) h += '<div class="conf" role="group"><p>' + esc(t(sheetPossible() ? 'askSheet' : 'ask')) + '</p><div class="pacts"><button type="button" class="btn" data-drive="yes">' + esc(t('yes')) + '</button><button type="button" class="btn soft" data-drive="no">' + esc(t('no')) + '</button></div></div>';
    else if (!share && !mail) h += btn('ask', t('connect'));
    else {
      h += btn('sync', signedIn() ? t('sync') : t('signin'), busy);
      if (share) h += questions().map(questionHtml).join('');
      if (mail && chosenByHand() && !window.CareSync.sheetId()) h += btn('choose', t('choose'), busy);
      if (status && status.some(x => x.k === 'sample')) h += btn('sample', t('start'));
    }
    h += '<p class="note" role="status" style="margin:8px 0 0">' + esc(statusText()) + '</p>';
    if (asking || (!share && !mail)) return h;
    if (!share) h += btn('ask', t('share'));
    if (!mail && sheetPossible()) h += btn('addsheet', t('addSheet'), busy);
    if (share && loadMeta().account && loadMeta().account.email) h += '<p class="note" style="margin:12px 0 0;overflow-wrap:anywhere">' + esc(t('who', { a: loadMeta().account.email })) + '</p>';
    if (mail && chosenByHand() && window.CareSync.sheetId()) h += btn('choose', t('change'), busy);
    return h + btn('off', t('off'));
  }
  function section() {
    if (connected()) loadGoogle();   // load early so the sign-in tap works first time
    return '<div class="abt" id="gdrive">' + inner() + '</div>';
  }
  const needsTap = () => connected() && !signedIn() && ((consented() && !!loadMeta().account) || (sheetOn() && !!window.CareSync.sheetId()));
  function indicator() {   // one quiet dot on the profile button when something needs her
    const need = connected() && (needsTap() || (consented() && questions().length > 0));
    document.body.classList.toggle('drive-attn', need);
    pill(needsTap() ? 'sync' : fresher() ? 'start' : '');
  }
  function pill(act) {
    let b = document.getElementById('gpill');
    if (!act) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.id = 'gpill'; b.type = 'button';
      document.body.prepend(b);
    }
    b.dataset.drive = act;
    b.textContent = act === 'sync' ? '↻ ' + t('tap') : t('connect');
  }
  function paint(focus) {
    if (!app()) return;
    indicator();
    const el = document.getElementById('gdrive');
    if (!el) return;
    el.innerHTML = inner();
    if (focus) { const b = el.querySelector('[data-drive]'); if (b) b.focus(); }
  }
  /* one status line: a word from T, or several sentences */
  function say(k, v) { status = typeof k === 'string' ? [{ k, v }] : k; paint(); }

  function agree() {   // the one consent: sharing, and the appointment sheet where this app is set up for it
    asking = false;
    const m = loadMeta(); m.consent = m.consent || new Date().toISOString(); delete m.off; saveMeta(m);
    allowSheet();
  }
  function allowSheet() {
    if (!sheetPossible()) return;
    const db = app().db(); db.sync = db.sync || {};
    db.sync.consent = db.sync.consent || new Date().toISOString();
    const m = loadMeta();
    if (chosenByHand() && !db.sync.sheetId && m.sheet) db.sync.sheetId = m.sheet.id;
    app().save();
  }
  function openBlock() {
    const b = [...document.querySelectorAll('[data-act="profile"]')].find(x => x.offsetParent !== null || x.getClientRects().length);
    if (!b) return;
    b.click(); asking = true; status = null; paint(true);
    const el = document.getElementById('gdrive'); if (el) el.scrollIntoView({ block: 'start' });
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-drive]');
    if (!b || !app()) return;
    const a = b.dataset.drive;
    if (a === 'ask') { asking = true; status = null; paint(true); }
    else if (a === 'no') { asking = false; paint(true); }
    else if (a === 'yes') { agree(); paint(true); signIn('block'); }
    else if (a === 'addsheet') { allowSheet(); paint(true); signIn('block'); }
    else if (a === 'sync') signIn(b.id === 'gpill' ? 'tap' : 'block');
    else if (a === 'choose') { if (signedIn()) choose(); else signIn('choose'); }
    else if (a === 'start') openBlock();
    else if (a === 'sample') { const q = document.querySelector('[data-act="sampq"]'); if (q) { q.click(); q.scrollIntoView({ block: 'center' }); } }
    else if (a === 'pick') answer(b.dataset.k, b.dataset.h);
    else if (a === 'off') {
      const m = loadMeta();
      // A device that has shared only forgets the token: revoking would also sign out the other devices.
      // The account and versions are kept, so a later reconnect cannot mix accounts or bring deleted things back.
      if (!m.account && token && window.google && window.google.accounts) window.google.accounts.oauth2.revoke(token, () => {});
      token = null; delete m.consent; m.off = true; saveMeta(m);
      const db = app().db(); if (db.sync) { delete db.sync.consent; delete db.sync.sheetId; app().save(); }
      say('offDone');
    }
  });

  /* "Import backup" replaced the data: compare it with Drive afresh, so nothing is deleted just because the backup is older. */
  function imported() {
    let m;
    try { m = JSON.parse(localStorage.getItem(META)); } catch (e) { return; }
    if (!m || !m.recs) return;
    Object.keys(m.recs).forEach(k => { if (m.recs[k].h !== null) delete m.recs[k]; });
    m.dev = rand();
    saveMeta(m);
  }

  const auto = () => { if (signedIn() && connected()) syncNow(); else paint(); };
  window.addEventListener('online', auto);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') auto(); });
  setInterval(auto, 60000);
  setInterval(() => { if (!running && signedIn() && consented() && seen !== null && localStorage.getItem(DBKEY) !== seen) syncNow(); }, 4000);
  window.addEventListener('load', () => { if (connected()) loadGoogle(); paint(); });

  window.CareDrive = { token: () => (signedIn() && connected() ? token : null), clearSample, scrub, section, syncNow, seedSig, pristine, resign, imported, parseState, reduce };
})();
