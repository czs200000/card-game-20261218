// Card catalogue for Emberfall: four families, creatures and lantern-spells.
// Families form a readable triangle — Ember burns Grove, Grove drinks Tide,
// Tide douses Ember — while Gale is wild: swift, and outside the triangle.

export const FAMILIES = {
  ember: { label: 'Ember', glyph: '▲', beats: 'grove' },
  tide:  { label: 'Tide',  glyph: '●', beats: 'ember' },
  grove: { label: 'Grove', glyph: '◆', beats: 'tide' },
  gale:  { label: 'Gale',  glyph: '✦', beats: null },
};

export const SHRINE_ORDER = ['ember', 'tide', 'grove'];
export const LANE_NAMES = ['West Shrine', 'Lantern Court', 'East Shrine'];

// kind: 'creature' | 'spell'
// keywords: swift (attacks at once), guard (must be attacked first in its lane
// is inherent — guard instead shields the hero from lane-mates' spells),
// drain (heals your hero for damage dealt), shield (blocks the first hit),
// thorns (attacker takes damage back).
// surge: effect when played. target: for spells — 'foe-lane', 'own-lane',
// 'foe-hero-or-lane', 'none'.
export const CARDS = [
  // ---- Ember: fast, hot, fragile ----
  { id: 'cinder-imp', name: 'Cinder Imp', family: 'ember', cost: 1, kind: 'creature', atk: 2, hp: 1,
    art: '♨', keywords: ['swift'], text: 'Swift. A spark with somewhere to be.' },
  { id: 'lantern-fox', name: 'Lantern Fox', family: 'ember', cost: 2, kind: 'creature', atk: 3, hp: 2,
    art: '🦊', keywords: [], surge: 'ping-hero', text: 'Surge: deal 1 damage to the rival hero.' },
  { id: 'magma-tortoise', name: 'Magma Tortoise', family: 'ember', cost: 3, kind: 'creature', atk: 2, hp: 5,
    art: '🐢', keywords: ['guard', 'thorns'], text: 'Guard. Thorns 1: attackers take 1 back.' },
  { id: 'pyre-herald', name: 'Pyre Herald', family: 'ember', cost: 4, kind: 'creature', atk: 5, hp: 3,
    art: '🔥', keywords: [], surge: 'rally-ember', text: 'Surge: your other Ember allies gain +2 Attack.' },
  { id: 'ash-phoenix', name: 'Ash Phoenix', family: 'ember', cost: 6, kind: 'creature', atk: 6, hp: 5,
    art: '🕊', keywords: ['swift'], surge: 'rebirth', text: 'Swift. Surge: heal 5 if below half life.' },
  { id: 'ember-bolt', name: 'Ember Bolt', family: 'ember', cost: 2, kind: 'spell', target: 'foe-hero-or-lane',
    art: '⚡', text: 'Deal 3 damage to a rival creature or hero.' },

  // ---- Tide: patient, draining, warded ----
  { id: 'mist-eel', name: 'Mist Eel', family: 'tide', cost: 1, kind: 'creature', atk: 1, hp: 3,
    art: '🐍', keywords: ['drain'], text: 'Drain: damage it deals heals your hero.' },
  { id: 'coral-guard', name: 'Coral Guard', family: 'tide', cost: 2, kind: 'creature', atk: 1, hp: 4,
    art: '🪸', keywords: ['guard', 'shield'], text: 'Guard. Shield: blocks the first hit.' },
  { id: 'riptide-serpent', name: 'Riptide Serpent', family: 'tide', cost: 3, kind: 'creature', atk: 4, hp: 3,
    art: '🌊', keywords: [], surge: 'bounce-weak', text: 'Surge: return a rival creature with 2 or less Attack to its hand.' },
  { id: 'moon-jelly', name: 'Moon Jelly', family: 'tide', cost: 4, kind: 'creature', atk: 3, hp: 5,
    art: '🪼', keywords: ['drain'], surge: 'heal-hero', text: 'Drain. Surge: heal your hero for 3.' },
  { id: 'abyss-leviathan', name: 'Abyss Leviathan', family: 'tide', cost: 7, kind: 'creature', atk: 8, hp: 7,
    art: '🐋', keywords: ['guard'], text: 'Guard. The deep keeps its own lanterns.' },
  { id: 'tidal-mend', name: 'Tidal Mend', family: 'tide', cost: 1, kind: 'spell', target: 'none',
    art: '💧', text: 'Heal your hero for 4. Draw a card.' },

  // ---- Grove: sturdy, growing, generous ----
  { id: 'sprout-sprite', name: 'Sprout Sprite', family: 'grove', cost: 1, kind: 'creature', atk: 1, hp: 2,
    art: '🌱', keywords: [], surge: 'gain-ember', text: 'Surge: gain 1 Ember this turn.' },
  { id: 'thornback', name: 'Thornback', family: 'grove', cost: 2, kind: 'creature', atk: 2, hp: 4,
    art: '🦔', keywords: ['guard', 'thorns'], text: 'Guard. Thorns 1: attackers take 1 back.' },
  { id: 'bloom-stag', name: 'Bloom Stag', family: 'grove', cost: 3, kind: 'creature', atk: 3, hp: 4,
    art: '🦌', keywords: [], surge: 'bloom', text: 'Surge: heal your other creatures for 2.' },
  { id: 'elder-treant', name: 'Elder Treant', family: 'grove', cost: 5, kind: 'creature', atk: 4, hp: 8,
    art: '🌳', keywords: ['guard'], text: 'Guard. Older than the shrine it defends.' },
  { id: 'worldseed', name: 'Worldseed Keeper', family: 'grove', cost: 6, kind: 'creature', atk: 5, hp: 6,
    art: '🌰', keywords: ['drain'], surge: 'worldseed', text: 'Drain. Surge: heal 4 and draw a card.' },
  { id: 'wild-growth', name: 'Wild Growth', family: 'grove', cost: 2, kind: 'spell', target: 'own-lane',
    art: '🍃', text: 'Give one of your creatures +2 Attack and +2 Health.' },

  // ---- Gale: wild, swift, tricky ----
  { id: 'gust-runner', name: 'Gust Runner', family: 'gale', cost: 2, kind: 'creature', atk: 3, hp: 1,
    art: '💨', keywords: ['swift'], text: 'Swift. Gone before the lantern swings back.' },
  { id: 'storm-dancer', name: 'Storm Dancer', family: 'gale', cost: 3, kind: 'creature', atk: 3, hp: 3,
    art: '🌀', keywords: ['swift', 'drain'], text: 'Swift. Drain.' },
  { id: 'sky-roc', name: 'Sky Roc', family: 'gale', cost: 5, kind: 'creature', atk: 6, hp: 4,
    art: '🦅', keywords: ['swift'], text: 'Swift. Its shadow arrives a turn early.' },
  { id: 'gale-trick', name: 'Gale Trick', family: 'gale', cost: 1, kind: 'spell', target: 'foe-lane',
    art: '🎐', text: 'Return a rival creature to its owner’s hand.' },
  { id: 'eclipse-lantern', name: 'Eclipse Lantern', family: 'gale', cost: 5, kind: 'spell', target: 'none',
    art: '🌑', text: 'Deal 2 damage to every rival creature.' },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// A 35-card duelling deck: two copies of the early game, single finishers,
// so every family shows up but fatigue still closes a stalled duel.
export function buildDeckList() {
  const pairs = [
    'cinder-imp', 'lantern-fox', 'ember-bolt',
    'mist-eel', 'coral-guard', 'tidal-mend',
    'sprout-sprite', 'thornback', 'wild-growth',
    'gust-runner', 'gale-trick',
  ];
  const singles = [
    'magma-tortoise', 'pyre-herald', 'ash-phoenix', 'riptide-serpent',
    'moon-jelly', 'abyss-leviathan', 'bloom-stag', 'elder-treant',
    'worldseed', 'storm-dancer', 'sky-roc', 'eclipse-lantern',
    'lantern-fox',
  ];
  return [...pairs.flatMap((id) => [id, id]), ...singles].slice(0, 35);
}

export function keywordLabel(card) {
  return (card.keywords ?? []).map((k) => k[0].toUpperCase() + k.slice(1)).join(' · ');
}
