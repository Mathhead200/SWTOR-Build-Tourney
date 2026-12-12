// Paste into Extensions > Apps Script of a new Google Sheet.
// 1) Run setup() once. 2) Project Settings > Script Properties: add ADMIN_TOKEN = a long random string.
// 3) Deploy > New deployment > Web app > Execute as: Me, Access: Anyone. Copy the /exec URL into config.js.
const BASE = 1500;
const GUILDS = {
  Azorius: ['Human', 'Vedalken', 'Sphinx', 'Angel'],
  Boros: ['Human', 'Minotaur', 'Angel', 'Viashino', 'Giant'],
  Dimir: ['Human', 'Vedalken', 'Zombie', 'Shapeshifter'],
  Golgari: ['Elf', 'Dryad', 'Troll', 'Zombie'],
  Gruul: ['Centaur', 'Ogre', 'Goblin', 'Giant', 'Human'],
  Izzet: ['Human', 'Goblin', 'Vedalken', 'Elemental', 'Viashino', 'Dragon'],
  Orzhov: ['Human', 'Vampire', 'Spirit', 'Ogre', 'Angel'],
  Rakdos: ['Human', 'Devil', 'Goblin', 'Ogre', 'Minotaur'],
  Selesnya: ['Human', 'Elf', 'Loxodon', 'Centaur', 'Dryad'],
  Simic: ['Merfolk', 'Vedalken', 'Elf', 'Loxodon', 'Hydra']
};
const sh = n => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n);
const rows = s => sh(s).getDataRange().getValues().slice(1);
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  [['Characters', ['id', 'name', 'image', 'status', 'guild', 'race']], ['Elo', ['id', 'trait', 'rating', 'n']]].forEach(([n, h]) => {
    const s = ss.getSheetByName(n) || ss.insertSheet(n);
    s.clear(); s.appendRow(h);
  });
  const data = [];
  Object.entries(GUILDS).forEach(([g, races]) => races.forEach(r => data.push([
    Utilities.getUuid().slice(0, 8), g + ' ' + r,
    'https://api.scryfall.com/cards/named?fuzzy=' + encodeURIComponent(g + ' Charm') + '&format=image&version=art_crop',
    'approved', g, r])));
  sh('Characters').getRange(2, 1, data.length, 6).setValues(data);
}

function doGet() {
  const chars = rows('Characters').filter(r => r[3] === 'approved')
    .map(r => ({ id: r[0], name: r[1], image: r[2], guild: r[4], race: r[5] }));
  const elo = {};
  rows('Elo').forEach(r => { (elo[r[0]] = elo[r[0]] || {})[r[1]] = [r[2], r[3]]; });
  return out({ chars, elo });
}

function doPost(e) {
  const b = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (b.action === 'matches') return out(applyMatches(b.matches));
    if (b.action === 'addCharacter') return out(addChar(b));
    const tok = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN');
    if (!tok || b.token !== tok) return out({ error: 'unauthorized' });
    if (b.action === 'pending')
      return out({ pending: rows('Characters').filter(r => r[3] === 'pending').map(r => ({ id: r[0], name: r[1], image: r[2], guild: r[4] })) });
    if (b.action === 'review') {
      const s = sh('Characters'), v = s.getDataRange().getValues();
      for (let i = 1; i < v.length; i++) if (v[i][0] === b.id && v[i][3] === 'pending')
        s.getRange(i + 1, 4).setValue(b.decision === 'approved' ? 'approved' : 'rejected');
      return out({ ok: true });
    }
    return out({ error: 'bad action' });
  } finally { lock.releaseLock(); }
}

function addChar(b) {
  const name = String(b.name || '').trim(), image = String(b.image || '').trim();
  if (b.website) return out({ ok: true }); // honeypot: silently drop bots
  if (name.length < 2 || name.length > 40) return { error: 'Name must be 2-40 characters.' };
  if (!/^https:\/\/[^\s"'<>]{5,400}$/.test(image)) return { error: 'Image must be an https URL.' };
  const all = rows('Characters');
  if (all.filter(r => r[3] === 'pending').length >= 50) return { error: 'Queue is full. Try again later.' };
  if (all.some(r => String(r[1]).toLowerCase() === name.toLowerCase() && r[3] !== 'rejected')) return { error: 'That name already exists.' };
  sh('Characters').appendRow([Utilities.getUuid().slice(0, 8), name, image, 'pending', String(b.guild || '').slice(0, 20), '']);
  return { ok: true };
}

// matches: [{t: trait, a: charId, b: charId|null (null = virtual 1500 opponent), s: 0..1 score for a, k: 0..40}]
function applyMatches(ms) {
  const ok = new Set(rows('Characters').filter(r => r[3] === 'approved').map(r => r[0]));
  const map = {};
  rows('Elo').forEach(r => { map[r[0] + '|' + r[1]] = [r[0], r[1], r[2], r[3]]; });
  const cell = (id, t) => map[id + '|' + t] || (map[id + '|' + t] = [id, t, BASE, 0]);
  const touched = {};
  (ms || []).slice(0, 60).forEach(m => {
    const t = String(m.t).slice(0, 60), s = Math.min(1, Math.max(0, +m.s)), k = Math.min(40, Math.max(0, +m.k));
    if (!ok.has(m.a) || (m.b && !ok.has(m.b)) || isNaN(s) || isNaN(k)) return;
    const A = cell(m.a, t), B = m.b ? cell(m.b, t) : null;
    const e = 1 / (1 + Math.pow(10, ((B ? B[2] : BASE) - A[2]) / 400));
    A[2] += k * (s - e); A[3]++;
    if (B) { B[2] -= k * (s - e); B[3]++; }
    [A, B].forEach(c => { if (c) (touched[c[0]] = touched[c[0]] || {})[c[1]] = [c[2], c[3]]; });
  });
  const vals = Object.values(map);
  const s = sh('Elo'); s.getRange(2, 1, Math.max(s.getLastRow(), 2), 4).clearContent();
  if (vals.length) s.getRange(2, 1, vals.length, 4).setValues(vals);
  return { elo: touched };
}
