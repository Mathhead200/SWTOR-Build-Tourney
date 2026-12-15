/** @OnlyCurrentDoc */
// Sheets: Factions(id,name,image,description)
//         Characters(id,name,image,status,faction_id,race,description,faction_name*)
//         Traits(id,category,name,image,description)
//         Elo(char_id,char_name*,trait_id,trait_name*,rating,n)      *=formula columns, never written by the script
// Run setup() once (WARNING: wipes all four sheets). After editing this file, redeploy as a NEW VERSION.
const BASE = 1500;
const scry = n => 'https://api.scryfall.com/cards/named?fuzzy=' + encodeURIComponent(n) + '&format=image&version=art_crop';

const FACTIONS = {
  Azorius: 'The Senate: lawmakers and bureaucrats who enforce order through rigid law.',
  Boros: 'The Legion: disciplined soldiers and angels of fiery, righteous justice.',
  Dimir: 'The House Dimir: spies, assassins and mind-manipulators dealing in secrets.',
  Golgari: 'The Swarm: rot and decay as renewal, ruling the undercity.',
  Gruul: 'The Clans: wild raiders who reject civilization and live for destruction.',
  Izzet: 'The League: eccentric mages obsessed with lightning and experimentation.',
  Orzhov: 'The Syndicate: a church and bank that rules through faith, debt and ghosts.',
  Rakdos: 'The Cult: anarchic performers of chaos, carnage and spectacle.',
  Selesnya: 'The Conclave: harmony, nature and community, bound together as one.',
  Simic: 'The Combine: biomancers who fuse and adapt living creatures.'
};
// Characters: guild/faction -> { race: Scryfall card name for the art }. Mirrors the live sheet (Dec 13 export).
// 'Independent' characters get id and name from the race alone (e.g. 'angel').
const CARDS = {
  Azorius: { Human: 'Azorius Guildmage', Vedalken: 'Court Hussar', Sphinx: 'Isperia, Supreme Judge', Archon: 'Archon of the Triumvirate', Angel: 'Angel of Grace', Homunculus: 'Fblthp, the Lost', Bird: 'Senate Courier' },
  Boros: { Human: 'Boros Swiftblade', Minotaur: 'Boros Reckoner', Angel: 'Aurelia, the Warleader', Viashino: 'Feldwebel der Garnison', Giant: 'Oathsworn Giant', Goblin: 'Legion Loyalist', Elemental: 'Spark Trooper' },
  Dimir: { Human: 'Dimir Guildmage', Vedalken: 'Vedalken Entrancer', Zombie: 'Roofstalker Wight', Shapeshifter: 'Dimir Doppelganger', Vampire: 'Szadek, Lord of Secrets', Faerie: 'Surveilling Sprite', Specter: 'Nightveil Specter', Horror: 'Consuming Aberration' },
  Golgari: { Elf: 'Golgari Guildmage', Troll: 'Golgari Grave-Troll', Zombie: 'Dreg Mangler', Gorgon: 'Sisters of Stone Death', Insect: 'Kraul Harpooner', Human: 'Golgari Thug', Plant: 'Shambling Shell' },
  Gruul: { Centaur: 'Burning-Tree Shaman', Ogre: 'Ruric Thar, the Unbowed', Goblin: 'Feral Animist', Giant: 'Skarrgan Skybreaker', Human: 'Zhur-Taa Druid', Viashino: 'Burning-Tree Vandal', Cyclops: 'Borborygmos', Elf: 'Silhana Ledgewalker' },
  Izzet: { Human: 'Izzet Guildmage', Goblin: 'Goblin Electromancer', Vedalken: 'Beamsplitter Mage', Elemental: 'Nivmagus Elemental', Viashino: 'Rals Ladungsmagier', Dragon: 'Niv-Mizzet, Parun', Weird: 'Melek, Izzet Paragon', Cyclops: 'Nivix Cyclops', Faerie: 'Wee Dragonauts', Ogre: 'Ogre Savant', Djinn: 'Djinn Illuminatus', Homunculus: 'Doorkeeper' },
  Orzhov: { Human: 'Orzhov Pontiff', Vampire: 'Blood Baron of Vizkopa', Spirit: 'Ghost Council of Orzhova', Angel: 'Seraph of the Scales', Thrull: 'Treasury Thrull', Giant: 'Palisade Giant', Gargoyle: 'Orzhov Gargoyle', Ogre: 'Ogre Slumlord', Zombie: 'Pontiff of Blight' },
  Rakdos: { Human: 'Rakdos Guildmage', Devil: 'Rakdos Cackler', Goblin: 'Spike Jester', Ogre: 'Rakdos Roustabout', Demon: 'Rakdos, Lord of Riots', Vampire: 'Vampire Aristocrat', Viashino: 'Viashino Racketeer', Zombie: 'Dead Reveler', Skeleton: 'Gutterbones' },
  Selesnya: { Human: 'Selesnya Guildmage', Elf: 'Emmara, Soul of the Accord', Loxodon: 'Loxodon Hierarch', Centaur: 'Centaur Healer', Dryad: 'Dryad Militant', Elemental: 'Voice of Resurgence', Wolf: 'Watchwolf' },
  Simic: { Merfolk: 'Prime Speaker Zegana', Vedalken: 'Vigean Graftmage', Elf: 'Simic Guildmage', Hydra: 'Hydroid Krasis', Mutant: 'Zameck Guildmage', Human: 'Roalesk, Apex Hybrid', Ooze: 'Experiment Kraj', Krasis: 'Hydroid Krasis' },
  Independent: { Angel: 'Angel of Vitality' }
};

// [name, description, icon file on StrategyWiki ('' = none)]. Icon URLs are built in wiki() below.
const F = 'KotOR Feat ', P = 'KotOR Force power ', I = 'KotOR Icon ';
const TRAITS = {
  'Base class': [
    ['Scoundrel', 'Skilled rogue who relies on sneak attacks, luck and wits.', ''],
    ['Scout', 'Versatile specialist strong in awareness, tech and ranged play.', ''],
    ['Soldier', 'Armored front-line fighter with the most health and weapon feats.', '']],
  'Jedi class': [
    ['Jedi Guardian', 'Frontline lightsaber fighter focused on combat power.', ''],
    ['Jedi Sentinel', 'Balanced Jedi mixing combat, skills and Force powers.', ''],
    ['Jedi Consular', 'Force-focused Jedi with the strongest powers and diplomacy.', '']],
  'Prestige class': [
    ['Weapon Master', 'Guardian prestige class: a lightsaber duelist with elite weapon techniques.', ''],
    ['Jedi Watchman', 'Sentinel prestige class: a Force-powered battle coordinator.', ''],
    ['Jedi Master', 'Consular prestige class: master of Force powers and wisdom.', ''],
    ['Sith Marauder', 'Guardian prestige class: a brutal, aggressive Sith warrior.', ''],
    ['Sith Assassin', 'Sentinel prestige class: a stealthy Sith killer with dark powers.', ''],
    ['Sith Lord', 'Consular prestige class: master of corrupting, destructive Force powers.', '']],
  'Stat': [
    ['Strength', 'Raw physical power; boosts melee attack and damage.', ''],
    ['Dexterity', 'Agility and reflexes; boosts defense, ranged attacks and finesse.', ''],
    ['Constitution', 'Toughness and endurance; boosts vitality.', ''],
    ['Intelligence', 'Mental sharpness; grants skill points and tech aptitude.', ''],
    ['Wisdom', 'Insight and willpower; boosts Force points and Force defense.', ''],
    ['Charisma', 'Force of personality; boosts persuasion and Force powers.', '']],
  'Ability': [
    ['Computer Use', 'Slicing terminals and computer systems.', I + 'Computer Use'],
    ['Demolitions', 'Disarming and laying mines.', I + 'Demolitions'],
    ['Stealth', 'Moving unseen and avoiding detection.', I + 'Stealth'],
    ['Awareness', 'Noticing hidden dangers, mines and secrets.', I + 'Awareness'],
    ['Persuade', 'Talking, bluffing and intimidating others.', I + 'Persuade'],
    ['Repair', 'Fixing droids and building or upgrading equipment.', I + 'Repair'],
    ['Security', 'Picking locks and bypassing security.', I + 'Security'],
    ['Treat Injury', 'Healing with medical gear.', I + 'Treat Injury']],
  'Feat': [
    ['Power Attack', 'Trade accuracy for stronger melee hits.', F + 'Power Attack'],
    ['Critical Strike', 'A powerful, accurate melee attack that hits harder.', F + 'Critical Strike'],
    ['Flurry', 'Extra attacks at a penalty to accuracy.', F + 'Flurry'],
    ['Rapid Shot', 'Extra ranged attacks at a penalty to accuracy.', F + 'Rapid Shot'],
    ['Sniper Shot', 'A precise, high-damage ranged shot.', F + 'Sniper Shot'],
    ['Dueling', 'Better defense and attack when using one blade.', F + 'Dueling'],
    ['Two-Weapon Fighting', 'Fight with two weapons at reduced penalties.', F + 'Two-Weapon Fighting'],
    ['Toughness', 'Extra vitality at every level.', F + 'Toughness'],
    ["Scoundrel's Luck", 'Bonus to defense and saves from pure luck.', F + "Scoundrel's Luck"],
    ['Conditioning', 'Higher vitality, saves and recovery.', F + 'Conditioning'],
    ['Empathy', 'Gain bonuses from the strength of your allies.', F + 'Empathy'],
    ['Gear Head', 'Bonus to Computer Use and Repair.', F + 'Gear Head']],
  'Force power': [
    ['Affect Mind', 'Clouds a target and weakens their will to fight.', P + 'Affect Mind'],
    ['Burst of Speed', 'Move and act at high speed for a short time.', P + 'Burst of Speed'],
    ['Choke', 'Squeezes a target with the Force, damaging and stunning.', P + 'Choke'],
    ['Cure', 'A basic Force healing power.', P + 'Cure'],
    ['Drain Life', 'Drains an enemy to restore your own vitality.', P + 'Drain Life'],
    ['Fear', 'Terrifies enemies so they flee or freeze.', P + 'Fear'],
    ['Force Armor', 'Wraps the user in a Force barrier that absorbs damage.', P + 'Force Armor'],
    ['Force Aura', 'Boosts defense and saves with a Force aura.', P + 'Force Aura'],
    ['Force Breach', 'Strikes at an enemy’s Force connection and defenses.', P + 'Force Breach'],
    ['Force Lightning', 'Blasts enemies with lightning from the dark side.', P + 'Force Lightning'],
    ['Force Push', 'Hurls a target away with a telekinetic shove.', P + 'Force Push'],
    ['Force Shield', 'Protects against damage for a short time.', P + 'Force Shield'],
    ['Force Storm', 'A swirling storm of Force energy that hits everyone nearby.', P + 'Force Storm'],
    ['Force Valor', 'Boosts allies’ physical abilities.', P + 'Force Valor'],
    ['Force Wave', 'Knocks back and damages nearby enemies.', P + 'Force Wave'],
    ['Force Whirlwind', 'Lifts a target into the air, helpless.', P + 'Force Whirlwind'],
    ['Heal', 'A stronger Force healing power than Cure.', P + 'Heal'],
    ['Horror', 'Instills terror in a target, hindering them.', P + 'Horror']]
};

const sh = n => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n);
const rows = s => sh(s).getDataRange().getValues().slice(1).filter(r => r[0] !== '');
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
// First empty row judged by column A only, so spilled formula cells in other columns are ignored.
function nextRow(s) {
  const n = s.getRange(1, 1, s.getMaxRows(), 1).getValues().filter(r => r[0] !== '').length + 1;
  if (n > s.getMaxRows()) s.insertRowAfter(s.getMaxRows());
  return n;
}
// StrategyWiki icon URL: MediaWiki stores files under /<md5[0]>/<md5[0..1]>/ of the underscored filename.
function wiki(name) {
  if (!name) return '';
  const f = name.replace(/ /g, '_') + '.png';
  const h = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, f, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  return 'https://cdn.wikimg.net/en/strategywiki/images/' + h[0] + '/' + h.slice(0, 2) + '/' + encodeURIComponent(f).replace(/'/g, '%27');
}

function setup() {
  if (sh('Characters') && rows('Characters').length)
    throw new Error('Already set up. setup() would wipe all data including ratings, so it is blocked. To wipe on purpose, run wipeAndSetup().');
  wipeAndSetup();
}

function wipeAndSetup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const defs = {
    Factions: ['id', 'name', 'image', 'description'],
    Characters: ['id', 'name', 'image', 'status', 'faction_id', 'race', 'description', 'faction_name'],
    Traits: ['id', 'category', 'name', 'image', 'description'],
    Elo: ['char_id', 'char_name', 'trait_id', 'trait_name', 'rating', 'n']
  };
  Object.entries(defs).forEach(([n, h]) => {
    const s = ss.getSheetByName(n) || ss.insertSheet(n);
    s.clear(); s.appendRow(h); s.setFrozenRows(1);
  });
  const facs = Object.entries(FACTIONS).map(([f, d]) => [slug(f), f, scry(f + ' Charm'), d]);
  facs.push(['independent', 'Independent', '', 'Characters that do not belong to a faction.']);
  sh('Factions').getRange(2, 1, facs.length, 4).setValues(facs);
  const chars = [];
  Object.entries(CARDS).forEach(([f, races]) => Object.entries(races).forEach(([r, card]) => {
    const solo = f === 'Independent', nm = solo ? r : f + ' ' + r;
    chars.push([slug(nm), nm, scry(card), 'approved', slug(f), r, '']);
  }));
  sh('Characters').getRange(2, 1, chars.length, 7).setValues(chars);
  const traits = [];
  Object.entries(TRAITS).forEach(([c, l]) => l.forEach(([n, d, icon]) => traits.push([slug(c) + '-' + slug(n), c, n, wiki(icon), d])));
  sh('Traits').getRange(2, 1, traits.length, 5).setValues(traits);
  // Readable names: one self-filling formula per column (header + lookup for every row below).
  sh('Characters').getRange('H1').setFormula('={"faction_name";ARRAYFORMULA(IF(E2:E="","",IFERROR(VLOOKUP(E2:E,Factions!A:B,2,FALSE),"?")))}');
  const e = sh('Elo');
  e.getRange('B1').setFormula('={"char_name";ARRAYFORMULA(IF(A2:A="","",IFERROR(VLOOKUP(A2:A,Characters!A:B,2,FALSE),"?")))}');
  e.getRange('D1').setFormula('={"trait_name";ARRAYFORMULA(IF(C2:C="","",IFERROR(VLOOKUP(C2:C,Traits!A:C,3,FALSE),"?")))}');
}

function doGet() {
  const elo = {};
  rows('Elo').forEach(r => { (elo[r[0]] = elo[r[0]] || {})[r[2]] = [r[4], r[5]]; });
  return out({
    factions: rows('Factions').map(r => ({ id: r[0], name: r[1], image: r[2], description: r[3] })),
    chars: rows('Characters').filter(r => r[3] === 'approved').map(r => ({ id: r[0], name: r[1], image: r[2], faction: r[4], race: r[5], description: r[6] })),
    traits: rows('Traits').map(r => ({ id: r[0], category: r[1], name: r[2], image: r[3], description: r[4] })),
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
    if (b.action === 'pending') {
      const fn = {}; rows('Factions').forEach(r => { fn[r[0]] = r[1]; });
      return out({ pending: rows('Characters').filter(r => r[3] === 'pending').map(r => ({
        id: r[0], name: r[1], image: r[2],
        faction: String(r[4]).indexOf('new:') === 0 ? 'NEW: ' + String(r[4]).slice(4) : (fn[r[4]] || r[4]) })) });
    }
    if (b.action === 'review') return out(review(b));
    return out({ error: 'bad action' });
  } finally { lock.releaseLock(); }
}

function review(b) {
  const s = sh('Characters'), v = s.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (v[i][0] !== b.id || v[i][3] !== 'pending') continue;
    if (b.decision !== 'approved') { s.getRange(i + 1, 4).setValue('rejected'); break; }
    let f = String(v[i][4]);
    if (f.indexOf('new:') === 0) {                    // create the faction only now that a human approved it
      const nm = f.slice(4), fs = rows('Factions');
      const ex = fs.find(r => String(r[1]).toLowerCase() === nm.toLowerCase());
      f = ex ? ex[0] : (fs.some(r => r[0] === slug(nm)) ? slug(nm) + '-' + Utilities.getUuid().slice(0, 4) : slug(nm));
      if (!ex) sh('Factions').appendRow([f, nm, '', '']);
      s.getRange(i + 1, 5).setValue(f);
    }
    s.getRange(i + 1, 4).setValue('approved');
    break;
  }
  return { ok: true };
}

function addChar(b) {
  if (b.website) return { ok: true }; // honeypot
  const name = String(b.name || '').trim(), image = String(b.image || '').trim();
  if (name.length < 2 || name.length > 40) return { error: 'Name must be 2-40 characters.' };
  if (!/^https:\/\/[^\s"'<>]{5,400}$/.test(image)) return { error: 'Image must be an https URL.' };
  const all = rows('Characters'), facs = rows('Factions');
  if (all.filter(r => r[3] === 'pending').length >= 50) return { error: 'Queue is full. Try again later.' };
  if (all.some(r => String(r[1]).toLowerCase() === name.toLowerCase() && r[3] !== 'rejected')) return { error: 'That name already exists.' };
  let fid = 'independent';
  const nf = String(b.newFaction || '').trim();
  if (nf) {
    if (nf.length > 30) return { error: 'Faction name must be 30 characters or fewer.' };
    const ex = facs.find(r => String(r[1]).toLowerCase() === nf.toLowerCase());
    fid = ex ? ex[0] : 'new:' + nf;
  } else if (b.faction) {
    if (!facs.some(r => r[0] === b.faction)) return { error: 'Unknown faction.' };
    fid = b.faction;
  }
  const s = sh('Characters'), r = nextRow(s);
  s.getRange(r, 1, 1, 7).setValues([[slug(name) + '-' + Utilities.getUuid().slice(0, 4), name, image, 'pending', fid, '', '']]);
  return { ok: true };
}

// matches: [{t: traitId, a: charId, b: charId|null (null = virtual 1500 opponent), s: 0..1 score for a, k: 0..40, t2?: traitId for b (default t)}]
function applyMatches(ms) {
  const okC = new Set(rows('Characters').filter(r => r[3] === 'approved').map(r => r[0]));
  const okT = new Set(rows('Traits').map(r => r[0]));
  const map = {};
  rows('Elo').forEach(r => { map[r[0] + '|' + r[2]] = [r[0], r[2], r[4], r[5]]; });
  const cell = (id, t) => map[id + '|' + t] || (map[id + '|' + t] = [id, t, BASE, 0]);
  const touched = {};
  (ms || []).slice(0, 600).forEach(m => {
    const s = Math.min(1, Math.max(0, +m.s)), k = Math.min(40, Math.max(0, +m.k));
    const t2 = m.t2 || m.t;
    if (!okT.has(m.t) || !okT.has(t2) || !okC.has(m.a) || (m.b && !okC.has(m.b)) || isNaN(s) || isNaN(k) || (m.b === m.a && t2 === m.t)) return;
    const A = cell(m.a, m.t), B = m.b ? cell(m.b, t2) : null;
    const e = 1 / (1 + Math.pow(10, ((B ? B[2] : BASE) - A[2]) / 400));
    A[2] += k * (s - e); A[3]++;
    if (B) { B[2] -= k * (s - e); B[3]++; }
    [A, B].forEach(c => { if (c) (touched[c[0]] = touched[c[0]] || {})[c[1]] = [c[2], c[3]]; });
  });
  writeElo(Object.values(map));
  return { elo: touched };
}

function writeElo(vals) {
  const s = sh('Elo');
  if (s.getMaxRows() < vals.length + 1) s.insertRowsAfter(s.getMaxRows(), vals.length + 1 - s.getMaxRows());
  const last = s.getMaxRows() - 1;
  [[1, 1], [3, 1], [5, 2]].forEach(([c, w]) => s.getRange(2, c, last, w).clearContent()); // never touches formula cols B, D
  if (vals.length) {
    s.getRange(2, 1, vals.length, 1).setValues(vals.map(v => [v[0]]));
    s.getRange(2, 3, vals.length, 1).setValues(vals.map(v => [v[1]]));
    s.getRange(2, 5, vals.length, 2).setValues(vals.map(v => [v[2], v[3]]));
  }
}

// One-time, non-destructive cleanup: removes traits that are granted automatically in game (not selectable in a build)
// and the Elo rows for those traits. Everything else is left untouched. Safe to run more than once.
const REMOVED_TRAITS = ['feat-jedi-defense', 'feat-force-focus', 'feat-force-immunity', 'feat-battle-meditation'];
function removeUnselectableTraits() {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const t = sh('Traits'), tv = t.getDataRange().getValues().slice(1).filter(r => r[0] !== '');
    const tk = tv.filter(r => REMOVED_TRAITS.indexOf(r[0]) < 0);
    t.getRange(2, 1, t.getMaxRows() - 1, 5).clearContent();
    if (tk.length) t.getRange(2, 1, tk.length, 5).setValues(tk);
    const ev = rows('Elo'), ek = ev.filter(r => REMOVED_TRAITS.indexOf(r[2]) < 0);
    writeElo(ek.map(r => [r[0], r[2], r[4], r[5]]));
    Logger.log('Removed ' + (tv.length - tk.length) + ' traits and ' + (ev.length - ek.length) + ' Elo rows. Kept ' + tk.length + ' traits and ' + ek.length + ' Elo rows.');
  } finally { lock.releaseLock(); }
}
