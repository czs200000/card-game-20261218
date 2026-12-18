// Emberfall duel engine: pure state + rules + the Warden's brain.
// The renderer only reads this state; every rule lives here so a duel can be
// replayed headlessly in tests.

import { CARD_BY_ID, FAMILIES, SHRINE_ORDER, buildDeckList } from './cards.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let uidCounter = 1;
export function instantiate(cardId) {
  const def = CARD_BY_ID[cardId];
  return {
    uid: uidCounter++, id: cardId, def,
    atk: def.atk ?? 0, hp: def.hp ?? 0, maxHp: def.hp ?? 0,
    shield: (def.keywords ?? []).includes('shield'),
    ready: false, attacked: false, justPlayed: false,
  };
}

export const DIFFICULTIES = {
  novice: { label: 'Novice Warden', foeHp: 26, foeHand: 4, blunder: 0.35, blurb: '26 life · learning the lanterns' },
  adept:  { label: 'Adept Warden',  foeHp: 30, foeHand: 5, blunder: 0.12, blurb: '30 life · a fair duel' },
  master: { label: 'Master Warden', foeHp: 34, foeHand: 6, blunder: 0,    blurb: '34 life · reads your hand’s shadow' },
};

export function newDuel({ seed = 1, difficulty = 'adept' } = {}) {
  const rng = makeRng(seed);
  const diff = DIFFICULTIES[difficulty] ?? DIFFICULTIES.adept;
  const shuffle = (ids) => {
    const deck = ids.map(instantiate);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  };
  const side = (hp) => ({
    hp, maxHp: hp, deck: shuffle(buildDeckList()), hand: [],
    lanes: [null, null, null], ember: 0, emberMax: 0, fatigue: 0,
    playedFamilies: [], resonance: 0,
  });
  const state = {
    rng, difficulty, diff, round: 1, turn: 'hero', phase: 'title',
    hero: side(30), foe: side(diff.foeHp),
    intent: null, log: [], stats: { dealt: 0, taken: 0, chains: 0, played: 0, kills: 0 },
    winner: null, lastEvents: [],
  };
  for (let i = 0; i < 5; i++) drawCard(state, 'hero', true);
  for (let i = 0; i < diff.foeHand; i++) drawCard(state, 'foe', true);
  state.intent = chooseIntent(state);
  return state;
}

export function other(who) { return who === 'hero' ? 'foe' : 'hero'; }
export function shrineFamily(state, lane) {
  return SHRINE_ORDER[(state.round - 1 + lane) % SHRINE_ORDER.length];
}

// Effective attack: base + shrine blessing (+1 on its family's shrine)
// + the Warden's Assault intent (+1 for foe creatures that round).
export function effectiveAtk(state, who, lane, creature) {
  let atk = creature.atk;
  if (creature.def.family === shrineFamily(state, lane)) atk += 1;
  if (who === 'foe' && state.intent?.kind === 'assault' && state.turn === 'foe') atk += 1;
  return atk;
}

export function familyBonus(attackerDef, defenderDef) {
  return FAMILIES[attackerDef.family]?.beats === defenderDef.family ? 1 : 0;
}

// Resonance: the 2nd card of a family in one turn costs 1 less,
// the 3rd costs 1 less and draws a card. Chains reward committing to a suit.
export function cardCost(state, who, card) {
  const side = state[who];
  const sameFamily = side.playedFamilies.filter((f) => f === card.def.family).length;
  return Math.max(0, card.def.cost - (sameFamily >= 1 ? 1 : 0));
}

export function drawCard(state, who, silent = false) {
  const side = state[who];
  if (side.deck.length === 0) {
    side.fatigue += 1;
    damageHero(state, who, side.fatigue, 'fatigue');
    if (!silent) pushLog(state, `${who === 'hero' ? 'You' : 'The Warden'} draw${who === 'hero' ? '' : 's'} from an empty deck — <b>${side.fatigue} fatigue</b>.`);
    return null;
  }
  if (side.hand.length >= 8) {
    const burned = side.deck.pop();
    if (!silent) pushLog(state, `${who === 'hero' ? 'Your' : 'The Warden’s'} hand is full — <b>${burned.def.name}</b> burns away.`);
    return null;
  }
  const card = side.deck.pop();
  side.hand.push(card);
  return card;
}

export function pushLog(state, html) {
  state.log.push(html);
  if (state.log.length > 60) state.log.shift();
}

function emit(state, event) { state.lastEvents.push(event); }

export function damageHero(state, who, amount, source = '') {
  const side = state[who];
  const dealt = Math.max(0, amount);
  side.hp -= dealt;
  if (who === 'foe') state.stats.dealt += dealt; else state.stats.taken += dealt;
  emit(state, { type: 'hero-damage', who, amount: dealt, source });
  checkWinner(state);
  return dealt;
}

export function healHero(state, who, amount) {
  const side = state[who];
  const healed = Math.min(amount, side.maxHp - side.hp);
  side.hp += healed;
  if (healed > 0) emit(state, { type: 'hero-heal', who, amount: healed });
  return healed;
}

// Returns true if the creature died.
export function damageCreature(state, who, lane, amount, sourceDef = null) {
  const creature = state[who].lanes[lane];
  if (!creature || amount <= 0) return false;
  if (creature.shield) {
    creature.shield = false;
    emit(state, { type: 'shield-pop', who, lane, name: creature.def.name });
    pushLog(state, `<b>${creature.def.name}</b>’s shield shatters and eats the hit.`);
    return false;
  }
  creature.hp -= amount;
  emit(state, { type: 'creature-damage', who, lane, amount, name: creature.def.name });
  if (creature.hp <= 0) {
    state[who].lanes[lane] = null;
    if (who === 'foe') state.stats.kills += 1;
    emit(state, { type: 'creature-died', who, lane, name: creature.def.name });
    pushLog(state, `<b>${creature.def.name}</b> gutters out like a spent lantern.`);
    return true;
  }
  return false;
}

export function checkWinner(state) {
  if (state.winner) return state.winner;
  if (state.foe.hp <= 0 && state.hero.hp <= 0) state.winner = 'draw';
  else if (state.foe.hp <= 0) state.winner = 'hero';
  else if (state.hero.hp <= 0) state.winner = 'foe';
  if (state.winner) state.phase = 'over';
  return state.winner;
}

// ---- playing cards -------------------------------------------------------

export function legalLanes(state, who, card) {
  const def = card.def;
  if (def.kind === 'creature') {
    return [0, 1, 2].filter((lane) => !state[who].lanes[lane]);
  }
  if (def.target === 'foe-lane' || def.target === 'foe-hero-or-lane') {
    return [0, 1, 2].filter((lane) => state[other(who)].lanes[lane]);
  }
  if (def.target === 'own-lane') {
    return [0, 1, 2].filter((lane) => state[who].lanes[lane]);
  }
  return [];
}

export function canPlay(state, who, card) {
  if (state.winner || state.turn !== who) return false;
  if (cardCost(state, who, card) > state[who].ember) return false;
  if (card.def.kind === 'creature') return legalLanes(state, who, card).length > 0;
  if (card.def.target === 'none') return true;
  if (card.def.target === 'foe-hero-or-lane') return true; // hero is always a target
  return legalLanes(state, who, card).length > 0;
}

// lane may be -1 for "the rival hero" (Ember Bolt) or null for untargeted.
export function playCard(state, who, cardUid, lane) {
  const side = state[who];
  const idx = side.hand.findIndex((c) => c.uid === cardUid);
  if (idx < 0) return { ok: false, why: 'not in hand' };
  const card = side.hand[idx];
  if (!canPlay(state, who, card)) return { ok: false, why: 'cannot play' };
  const cost = cardCost(state, who, card);
  side.ember -= cost;
  side.hand.splice(idx, 1);
  const chain = side.playedFamilies.filter((f) => f === card.def.family).length + 1;
  side.playedFamilies.push(card.def.family);
  if (who === 'hero') state.stats.played += 1;
  if (chain >= 2) {
    side.resonance = chain;
    if (who === 'hero') state.stats.chains += 1;
    emit(state, { type: 'resonance', who, chain, family: card.def.family });
    pushLog(state, `Resonance ×${chain} — ${FAMILIES[card.def.family].label} answers ${FAMILIES[card.def.family].label}.`);
    if (chain >= 3) drawCard(state, who);
  }
  const name = who === 'hero' ? 'You play' : 'The Warden plays';
  pushLog(state, `${name} <b>${card.def.name}</b> (${cost} Ember).`);
  emit(state, { type: 'played', who, lane, name: card.def.name, family: card.def.family });

  if (card.def.kind === 'creature') {
    card.ready = (card.def.keywords ?? []).includes('swift');
    card.attacked = false;
    card.justPlayed = true;
    side.lanes[lane] = card;
    applySurge(state, who, lane, card);
  } else {
    applySpell(state, who, card, lane);
  }
  checkWinner(state);
  return { ok: true, card, chain };
}

function applySurge(state, who, lane, card) {
  const foe = other(who);
  switch (card.def.surge) {
    case 'ping-hero':
      damageHero(state, foe, 1, card.def.name);
      break;
    case 'rally-ember':
      state[who].lanes.forEach((c, i) => {
        if (c && i !== lane && c.def.family === 'ember') c.atk += 2;
      });
      break;
    case 'rebirth':
      if (state[who].hp * 2 <= state[who].maxHp) healHero(state, who, 5);
      break;
    case 'bounce-weak': {
      const weak = [0, 1, 2].filter((i) => {
        const c = state[foe].lanes[i];
        return c && effectiveAtk(state, foe, i, c) <= 2;
      });
      if (weak.length) bounceCreature(state, foe, weak[0]);
      break;
    }
    case 'heal-hero':
      healHero(state, who, 3);
      break;
    case 'gain-ember':
      state[who].ember += 1;
      emit(state, { type: 'ember', who, amount: 1 });
      break;
    case 'bloom':
      state[who].lanes.forEach((c, i) => {
        if (c && i !== lane) c.hp = Math.min(c.maxHp, c.hp + 2);
      });
      break;
    case 'worldseed':
      healHero(state, who, 4);
      drawCard(state, who);
      break;
    default:
      break;
  }
}

export function bounceCreature(state, who, lane) {
  const creature = state[who].lanes[lane];
  if (!creature) return;
  state[who].lanes[lane] = null;
  const fresh = instantiate(creature.id);
  if (state[who].hand.length < 8) state[who].hand.push(fresh);
  emit(state, { type: 'bounced', who, lane, name: creature.def.name });
  pushLog(state, `<b>${creature.def.name}</b> is blown back to ${who === 'hero' ? 'your' : 'the Warden’s'} hand.`);
}

function applySpell(state, who, card, lane) {
  const foe = other(who);
  switch (card.id) {
    case 'ember-bolt':
      if (lane === -1 || lane === null || lane === undefined) {
        damageHero(state, foe, 3, card.def.name);
        pushLog(state, `Ember Bolt scorches ${foe === 'hero' ? 'you' : 'the Warden'} for <b>3</b>.`);
      } else {
        damageCreature(state, foe, lane, 3, card.def);
      }
      break;
    case 'tidal-mend':
      healHero(state, who, 4);
      drawCard(state, who);
      break;
    case 'wild-growth': {
      const c = state[who].lanes[lane];
      if (c) { c.atk += 2; c.hp += 2; c.maxHp += 2; emit(state, { type: 'buff', who, lane }); }
      break;
    }
    case 'gale-trick':
      bounceCreature(state, foe, lane);
      break;
    case 'eclipse-lantern':
      [0, 1, 2].forEach((i) => damageCreature(state, foe, i, 2, card.def));
      break;
    default:
      break;
  }
}

// ---- combat --------------------------------------------------------------
// A creature attacks straight across its lane: the creature opposite, or the
// rival hero if that lane stands empty. Guard creatures anywhere on the
// defending side must be answered first before a hero can be struck through
// an empty lane — that is what makes Guard a real wall.

export function guardLanes(state, who) {
  return [0, 1, 2].filter((i) => {
    const c = state[who].lanes[i];
    return c && (c.def.keywords ?? []).includes('guard');
  });
}

export function attackTarget(state, who, lane) {
  const foe = other(who);
  if (state[foe].lanes[lane]) return { kind: 'creature', lane };
  const guards = guardLanes(state, foe);
  // A Guard steps across the court and intercepts: the attacker must fight
  // it instead of striking the hero, so Guard walls without stalling play.
  if (guards.length) return { kind: 'creature', lane: guards[0], intercepted: true };
  return { kind: 'hero', lane };
}

export function canAttack(state, who, lane) {
  const c = state[who].lanes[lane];
  return Boolean(c && c.ready && !c.attacked && state.turn === who && !state.winner);
}

export function attack(state, who, lane) {
  if (!canAttack(state, who, lane)) return { ok: false };
  const foe = other(who);
  const attacker = state[who].lanes[lane];
  const target = attackTarget(state, who, lane);
  attacker.attacked = true;
  const power = effectiveAtk(state, who, lane, attacker);
  emit(state, { type: 'attack', who, lane, targetKind: target.kind });
  if (target.kind === 'hero') {
    damageHero(state, foe, power, attacker.def.name);
    pushLog(state, `<b>${attacker.def.name}</b> strikes ${foe === 'hero' ? 'you' : 'the Warden'} for <b>${power}</b>.`);
    if ((attacker.def.keywords ?? []).includes('drain')) healHero(state, who, power);
  } else {
    const defender = state[foe].lanes[target.lane];
    const bonus = familyBonus(attacker.def, defender.def);
    const dealt = power + bonus;
    pushLog(state, target.intercepted
      ? `<b>${defender.def.name}</b> intercepts — <b>${attacker.def.name}</b> hits the Guard for <b>${dealt}</b>${bonus ? ' (family advantage +1)' : ''}.`
      : `<b>${attacker.def.name}</b> hits <b>${defender.def.name}</b> for <b>${dealt}</b>${bonus ? ' (family advantage +1)' : ''}.`);
    const died = damageCreature(state, foe, target.lane, dealt, attacker.def);
    if ((attacker.def.keywords ?? []).includes('drain')) healHero(state, who, dealt);
    if (!died) {
      const back = effectiveAtk(state, foe, target.lane, defender) + familyBonus(defender.def, attacker.def);
      damageCreature(state, who, lane, back, defender.def);
    }
    if (state[who].lanes[lane] === attacker && (defender.def.keywords ?? []).includes('thorns')) {
      damageCreature(state, who, lane, 1, defender.def);
    }
  }
  checkWinner(state);
  return { ok: true, target };
}

// ---- turn flow -----------------------------------------------------------

export function startTurn(state, who) {
  const side = state[who];
  state.turn = who;
  side.emberMax = Math.min(10, state.round + 1);
  side.ember = side.emberMax;
  side.playedFamilies = [];
  side.resonance = 0;
  side.lanes.forEach((c) => { if (c) { c.ready = true; c.attacked = false; c.justPlayed = false; } });
  if (!(who === 'hero' && state.round === 1)) drawCard(state, who);
  if (who === 'foe') applyIntent(state);
  pushLog(state, who === 'hero'
    ? `— Round ${state.round}: your turn, <b>${side.ember} Ember</b>. Shrines turn. —`
    : `— The Warden’s turn (${side.ember} Ember). —`);
}

export function endTurn(state, who) {
  if (who === 'foe') {
    state.round += 1;
    state.intent = chooseIntent(state);
  }
}

// The Warden telegraphs one intent each round. It is honest: the bonus
// really lands, so the player can play around it — kill the board before an
// Assault, race before a Ritual, save removal for a Guarded wall.
export function chooseIntent(state) {
  const board = state.foe.lanes.filter(Boolean);
  const heroBoard = state.hero.lanes.filter(Boolean);
  if (state.foe.hp <= 10) {
    return { kind: 'ritual', label: 'Ritual', detail: 'At the start of the Warden’s turn it heals 2. Race it down or burst past.' };
  }
  if (board.length >= 2 || (board.length >= 1 && heroBoard.length === 0)) {
    return { kind: 'assault', label: 'Assault', detail: 'Warden creatures gain +1 Attack on its turn. Trade or remove them now.' };
  }
  return { kind: 'ward', label: 'Ward', detail: 'At the start of the Warden’s turn its frailest creature gains Shield. Spend a cheap hit first.' };
}

function applyIntent(state) {
  const intent = state.intent;
  if (!intent) return;
  if (intent.kind === 'ritual') {
    healHero(state, 'foe', 2);
    pushLog(state, 'The Ritual completes — the Warden heals <b>2</b>.');
  } else if (intent.kind === 'ward') {
    // Only the frailest creature is warded, so a cheap hit still answers it.
    const frail = state.foe.lanes.filter(Boolean).sort((a, b) => a.hp - b.hp)[0];
    if (frail) frail.shield = true;
    pushLog(state, 'The Ward settles — the frailest Warden creature gains <b>Shield</b>.');
  } else if (intent.kind === 'assault') {
    pushLog(state, 'The Assault begins — Warden creatures hit for <b>+1</b> this turn.');
  }
  emit(state, { type: 'intent', kind: intent.kind });
}

// ---- the Warden's brain --------------------------------------------------
// Greedy with one-ply lookahead: score every legal play by board swing,
// removal value, lethal pressure and shrine fit; attack where the trade is
// favourable, always take lethal, and hold burn for the hero when close.

export function scorePlay(state, card, lane) {
  const def = card.def;
  let score = 0;
  const foe = 'foe';
  if (def.kind === 'creature') {
    score += def.atk * 1.15 + def.hp * 0.95 - def.cost * 0.55;
    if (def.family === shrineFamily(state, lane)) score += 1.4;
    const opposite = state.hero.lanes[lane];
    if (opposite) {
      const power = def.atk + (def.family === shrineFamily(state, lane) ? 1 : 0) + familyBonus(def, opposite.def);
      if ((def.keywords ?? []).includes('swift') && power >= opposite.hp) score += 3.2;
      if (opposite.atk >= def.hp && def.cost >= 4) score -= 1.6;
    } else {
      score += 1.1; // open lane = hero pressure
    }
    if ((def.keywords ?? []).includes('guard') && state.foe.hp <= 14) score += 2.2;
    if ((def.keywords ?? []).includes('drain') && state.foe.hp <= 16) score += 1.4;
    if (def.surge === 'ping-hero' && state.hero.hp <= 8) score += 3;
    if (def.surge === 'heal-hero' || def.surge === 'worldseed') score += state.foe.hp <= 16 ? 2 : 0.4;
    if (def.surge === 'gain-ember') score += 0.9;
  } else if (card.id === 'ember-bolt') {
    if (lane === -1) score = state.hero.hp <= 9 ? 9 : 2.4;
    else {
      const target = state.hero.lanes[lane];
      score = target ? (3 >= target.hp ? 3 + target.atk * 0.8 : 1.2) : 0;
    }
  } else if (card.id === 'eclipse-lantern') {
    score = state.hero.lanes.reduce((sum, c) => sum + (c ? (c.hp <= 2 ? 3.4 : 1.5) : 0), 0);
  } else if (card.id === 'gale-trick') {
    const target = state.hero.lanes[lane];
    score = target ? 1 + target.def.cost * 0.75 : 0;
  } else if (card.id === 'wild-growth') {
    const target = state.foe.lanes[lane];
    score = target ? 2.6 + (target.ready && !target.attacked ? 1.6 : 0) : 0;
  } else if (card.id === 'tidal-mend') {
    score = state.foe.hp <= 18 ? 4.2 : 1.1;
  }
  // Resonance: prefer continuing a family chain already started this turn.
  if (state[foe].playedFamilies.includes(def.family)) score += 1.3;
  return score;
}

export function planFoePlays(state) {
  const plans = [];
  for (const card of state.foe.hand) {
    if (!canPlay(state, 'foe', card)) continue;
    const lanes = card.def.kind === 'creature' || card.def.target !== 'none'
      ? legalLanes(state, 'foe', card)
      : [null];
    const options = card.id === 'ember-bolt' ? [...lanes, -1] : lanes;
    for (const lane of options) {
      plans.push({ cardUid: card.uid, lane, score: scorePlay(state, card, lane) });
    }
  }
  plans.sort((a, b) => b.score - a.score);
  return plans;
}

export function chooseAttack(state, lane) {
  const attacker = state.foe.lanes[lane];
  if (!attacker || !canAttack(state, 'foe', lane)) return null;
  const target = attackTarget(state, 'foe', lane);
  if (target.kind === 'hero') return { lane, value: 10 };
  const defender = state.hero.lanes[target.lane];
  const power = effectiveAtk(state, 'foe', lane, attacker) + familyBonus(attacker.def, defender.def);
  const back = effectiveAtk(state, 'hero', target.lane, defender) + familyBonus(defender.def, attacker.def);
  const kills = power >= defender.hp || defender.shield;
  const dies = back >= attacker.hp && !attacker.shield;
  let value = 0;
  if (kills && !dies) value = 8 + defender.atk;
  else if (kills && dies) value = defender.def.cost >= attacker.def.cost ? 5 : 1.5;
  else if (!kills && dies) value = -4;
  else value = 2.2; // chip damage that sticks
  if ((attacker.def.keywords ?? []).includes('drain')) value += 1.2;
  if (state.hero.hp <= 10 && target.kind === 'creature') value -= 1.5; // prefer racing
  return { lane, value };
}

export function starRating(state) {
  if (state.winner !== 'hero') return 0;
  let stars = 1;
  if (state.hero.hp >= 12) stars += 1;
  if (state.round <= 9 || state.hero.hp >= 22) stars += 1;
  return stars;
}
