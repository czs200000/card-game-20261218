// Deterministic showcase states for screenshots (?shot=title|table|win|loss).
// Each is a real duel state built with the engine's own pieces, so a shot is
// exactly what a player would see mid-game — never a mock-up.

import { instantiate, pushLog } from './engine.js';

function place(state, who, lane, cardId, { hp = null, atkBonus = 0, ready = true, shield = false } = {}) {
  const card = instantiate(cardId);
  if (hp !== null) card.hp = hp;
  card.atk += atkBonus;
  card.ready = ready;
  card.shield = shield;
  state[who].lanes[lane] = card;
  return card;
}

function setHand(state, who, ids) {
  state[who].hand = ids.map((id) => instantiate(id));
}

export function applyShot(state, kind) {
  state.round = 4;
  state.phase = 'play';
  state.turn = 'hero';
  state.hero.hp = 24;
  state.foe.hp = 19;
  state.hero.ember = 5;
  state.hero.emberMax = 5;
  state.foe.ember = 0;
  state.foe.emberMax = 5;
  state.stats = { dealt: 11, taken: 6, chains: 3, played: 7, kills: 2 };
  state.intent = {
    kind: 'assault', label: 'Assault',
    detail: 'Warden creatures gain +1 Attack on its turn. Trade or remove them now.',
  };
  state.log = [];
  place(state, 'foe', 0, 'magma-tortoise', { hp: 4 });
  place(state, 'foe', 1, 'riptide-serpent', { hp: 3, shield: true });
  place(state, 'foe', 2, 'storm-dancer', { hp: 2 });
  place(state, 'hero', 0, 'thornback', { hp: 3 });
  place(state, 'hero', 1, 'lantern-fox', { hp: 2, atkBonus: 2 });
  place(state, 'hero', 2, 'moon-jelly', { hp: 5 });
  setHand(state, 'hero', ['ember-bolt', 'tidal-mend', 'gale-trick', 'wild-growth', 'ash-phoenix']);
  setHand(state, 'foe', ['cinder-imp', 'coral-guard', 'gale-trick', 'elder-treant']);
  pushLog(state, 'Resonance ×2 — Ember answers Ember.');
  pushLog(state, 'You play <b>Lantern Fox</b> (1 Ember).');
  pushLog(state, '<b>Lantern Fox</b> strikes the Warden for <b>5</b>.');
  pushLog(state, '— Round 4: your turn, <b>5 Ember</b>. Shrines turn. —');

  if (kind === 'win') {
    state.round = 8;
    state.foe.hp = 0;
    state.hero.hp = 17;
    state.winner = 'hero';
    state.phase = 'over';
    state.stats = { dealt: 31, taken: 13, chains: 6, played: 14, kills: 7 };
    pushLog(state, '<b>Ash Phoenix</b> strikes the Warden for <b>7</b>.');
  }
  if (kind === 'loss') {
    state.round = 9;
    state.hero.hp = 0;
    state.foe.hp = 9;
    state.winner = 'foe';
    state.phase = 'over';
    state.stats = { dealt: 21, taken: 30, chains: 4, played: 13, kills: 5 };
    pushLog(state, '<b>Abyss Leviathan</b> strikes you for <b>8</b>.');
  }
  return state;
}
