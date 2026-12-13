/** @OnlyCurrentDoc */
// Sheets: Characters(id,name,image,status,faction,race)  Traits(id,category,name,image)
//         Elo(char_id,char_name*,trait_id,trait_name*,rating,n)   *=formula columns, never written by the script
// Run setup() once (WARNING: it wipes all three sheets). Redeploy as a NEW VERSION after editing.
const BASE = 1500;
const FACTIONS = {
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
const TRAITS = {
  'Base class': ['Scoundrel', 'Scout', 'Soldier'],
  'Jedi class': ['Jedi Guardian', 'Jedi Sentinel', 'Jedi Consular'],
  'Prestige class': ['Weapon Master', 'Jedi Watchman', 'Jedi Master', 'Sith Marauder', 'Sith Assassin', 'Sith Lord'],
  'Stat': ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'],
  'Ability': ['Computer Use', 'Demolitions', 'Stealth', 'Awareness', 'Persuade', 'Repair', 'Security', 'Treat Injury'],
  'Feat': ['Power Attack', 'Critical Strike', 'Flurry', 'Rapid Shot', 'Sniper Shot', 'Dueling', 'Two-Weapon Fighting', 'Toughness', 'Implant', 'Conditioning', 'Jedi Defense', 'Force Focus', 'Force Immunity', 'Empathy', 'Gear Head', 'Caution'],
  'Force power': ['Force Push', 'Force Jump', 'Force Lightning', 'Force Drain', 'Force Valor', 'Force Speed', 'Force Heal', 'Force Barrier', 'Force Mind', 'Affect Mind', 'Force Stun', 'Force Wave', 'Force Storm', 'Force Scream', 'Force Whirlwind', 'Battle Meditation']
};
const sh = n => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n);
const rows = s => sh(s).getDataRange().getValues().slice(1).filter(r => r[0] !== '');
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const defs = {
    Characters: ['id', 'name', 'image', 'status', 'faction', 'race'],
    Traits: ['id', 'category', 'name', 'image'],
    Elo: ['char_id', 'char_name', 'trait_id', 'trait_name', 'rating', 'n']
  };
  Object.entries(defs).forEach(([n, h]) => {
    const s = ss.getSheetByName(n) || ss.insertSheet(n);
    s.clear(); s.appendRow(h); s.setFrozenRows(1);
  });
  const chars = [];
  Object.entries(FACTIONS).forEach(([f, races]) => races.forEach(r => chars.push([
    slug(f + ' ' + r), f + ' ' + r,
    'https://api.scryfall.com/cards/named?fuzzy=' + encodeURIComponent(f + ' Charm') + '&format=image&version=art_crop',
    'approved', f, r])));
  sh('Characters').getRange(2, 1, chars.length, 6).setValues(chars);
  const traits = [];
  Object.entries(TRAITS).forEach(([c, l]) => l.forEach(t => traits.push([slug(c) + '-' + slug(t), c, t, ''])));
  sh('Traits').getRange(2, 1, traits.length, 4).setValues(traits);
  // Readable names: one self-filling formula per column (header + lookup for every row below).
  const e = sh('Elo');
  e.getRange('B1').setFormula('={"char_name";ARRAYFORMULA(IF(A2:A="","",IFERROR(VLOOKUP(A2:A,Characters!A:B,2,FALSE),"?")))}');
  e.getRange('D1').setFormula('={"trait_name";ARRAYFORMULA(IF(C2:C="","",IFERROR(VLOOKUP(C2:C,Traits!A:C,3,FALSE),"?")))}');
}

function doGet() {
  const elo = {};
  rows('Elo').forEach(r => { (elo[r[0]] = elo[r[0]] || {})[r[2]] = [r[4], r[5]]; });
  return out({
    chars: rows('Characters').filter(r => r[3] === 'approved').map(r => ({ id: r[0], name: r[1], image: r[2], faction: r[4], race: r[5] })),
    traits: rows('Traits').map(r => ({ id: r[0], category: r[1], name: r[2], image: r[3] })),
    elo
  });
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
      return out({ pending: rows('Characters').filter(r => r[3] === 'pending').map(r => ({ id: r[0], name: r[1], image: r[2], faction: r[4] })) });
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
  if (b.website) return { ok: true }; // honeypot
  const name = String(b.name || '').trim(), image = String(b.image || '').trim();
  let faction = String(b.faction || '').trim() || 'Independent';
  if (name.length < 2 || name.length > 40) return { error: 'Name must be 2-40 characters.' };
  if (faction.length > 30) return { error: 'Faction name must be 30 characters or fewer.' };
  if (!/^https:\/\/[^\s"'<>]{5,400}$/.test(image)) return { error: 'Image must be an https URL.' };
  const all = rows('Characters');
  if (all.filter(r => r[3] === 'pending').length >= 50) return { error: 'Queue is full. Try again later.' };
  if (all.some(r => String(r[1]).toLowerCase() === name.toLowerCase() && r[3] !== 'rejected')) return { error: 'That name already exists.' };
  const known = all.find(r => String(r[4]).toLowerCase() === faction.toLowerCase());
  if (known) faction = known[4]; // reuse existing spelling
  sh('Characters').appendRow([slug(name) + '-' + Utilities.getUuid().slice(0, 4), name, image, 'pending', faction, '']);
  return { ok: true };
}

// matches: [{t: traitId, a: charId, b: charId|null (null = virtual 1500 opponent), s: 0..1 score for a, k: 0..40}]
function applyMatches(ms) {
  const okC = new Set(rows('Characters').filter(r => r[3] === 'approved').map(r => r[0]));
  const okT = new Set(rows('Traits').map(r => r[0]));
  const map = {};
  rows('Elo').forEach(r => { map[r[0] + '|' + r[2]] = [r[0], r[2], r[4], r[5]]; });
  const cell = (id, t) => map[id + '|' + t] || (map[id + '|' + t] = [id, t, BASE, 0]);
  const touched = {};
  (ms || []).slice(0, 60).forEach(m => {
    const s = Math.min(1, Math.max(0, +m.s)), k = Math.min(40, Math.max(0, +m.k));
    if (!okT.has(m.t) || !okC.has(m.a) || (m.b && !okC.has(m.b)) || isNaN(s) || isNaN(k)) return;
    const A = cell(m.a, m.t), B = m.b ? cell(m.b, m.t) : null;
    const e = 1 / (1 + Math.pow(10, ((B ? B[2] : BASE) - A[2]) / 400));
    A[2] += k * (s - e); A[3]++;
    if (B) { B[2] -= k * (s - e); B[3]++; }
    [A, B].forEach(c => { if (c) (touched[c[0]] = touched[c[0]] || {})[c[1]] = [c[2], c[3]]; });
  });
  const vals = Object.values(map), s = sh('Elo');
  if (s.getMaxRows() < vals.length + 1) s.insertRowsAfter(s.getMaxRows(), vals.length + 1 - s.getMaxRows());
  const last = s.getMaxRows() - 1;
  [[1, 1], [3, 1], [5, 2]].forEach(([c, w]) => s.getRange(2, c, last, w).clearContent()); // never touches formula cols B, D
  if (vals.length) {
    s.getRange(2, 1, vals.length, 1).setValues(vals.map(v => [v[0]]));
    s.getRange(2, 3, vals.length, 1).setValues(vals.map(v => [v[1]]));
    s.getRange(2, 5, vals.length, 2).setValues(vals.map(v => [v[2], v[3]]));
  }
  return { elo: touched };
}
