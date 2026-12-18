// DOM renderer: turns engine state into the lantern-lit table.
// Cards are real DOM so they flip, lunge and snap with CSS transitions;
// the canvas behind everything only paints drifting ember motes.

import { FAMILIES, LANE_NAMES, keywordLabel } from './cards.js';
import { cardCost, effectiveAtk, shrineFamily, canPlay, canAttack } from './engine.js';

const $ = (id) => document.getElementById(id);
export const els = {
  banner: $('turn-banner'), foeRow: $('foe-row'), heroRow: $('hero-row'),
  lanes: $('lanes'), hand: $('hand'), prompt: $('prompt'), log: $('log'),
  ember: $('ember-meter'), endTurn: $('end-turn'), overlay: $('overlay'),
  fx: $('fx-layer'), table: $('table'),
};

function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

export function cardElement(state, who, card, { board = false, lane = -1 } = {}) {
  const def = card.def;
  const node = el('article', `card ${def.family}${board ? ' board' : ''}`);
  node.dataset.uid = card.uid;
  const fam = FAMILIES[def.family];
  if (!board) {
    const cost = cardCost(state, who, card);
    const pip = el('div', `cost${cost < def.cost ? ' discount' : ''}`, String(cost));
    pip.title = cost < def.cost ? `Resonance discount (printed ${def.cost})` : `${def.cost} Ember`;
    node.append(pip);
  }
  node.append(el('div', 'fam-tag', `<span class="fam ${def.family}">${fam.glyph}</span>`));
  node.append(el('h3', '', def.name));
  node.append(el('div', 'art', def.art));
  const kindLine = def.kind === 'spell'
    ? `${fam.label} spell`
    : board
      ? `${fam.label}${lane >= 0 && def.family === shrineFamily(state, lane) ? ' · shrine +1' : ' creature'}`
      : `${fam.label} creature`;
  node.append(el('div', 'kind', kindLine));
  node.append(el('div', 'text', def.text));
  if (def.kind === 'creature') {
    const stats = el('div', 'stats');
    const atkShown = board ? effectiveAtk(state, who, lane, card) : def.atk;
    stats.append(el('div', 'atk', String(atkShown)));
    stats.append(el('div', 'kw', keywordLabel(def)));
    stats.append(el('div', `hp${card.hp < card.maxHp ? ' hurt' : ''}`, String(card.hp)));
    node.append(stats);
  } else if (!board) {
    const stats = el('div', 'stats');
    stats.append(el('div', 'kw', '✦ spell ✦'));
    node.append(stats);
  }
  if (board && card.shield) node.classList.add('shielded');
  if (board && card.attacked) node.classList.add('spent');
  return node;
}

function heroRow(state, who, handlers) {
  const side = state[who];
  const isFoe = who === 'foe';
  const frag = document.createDocumentFragment();
  const portrait = el('div', `portrait ${isFoe ? 'foe' : 'hero'}`, isFoe ? '🦉' : '🏮');
  portrait.title = isFoe ? 'The Warden' : 'You, the Lantern Keeper';
  if (handlers.heroTargetable && isFoe) {
    portrait.classList.add('targetable');
    portrait.addEventListener('click', () => handlers.onHeroTarget());
  }
  frag.append(portrait);
  const meta = el('div', 'hero-meta');
  meta.append(el('div', 'hero-name', isFoe ? `${state.diff.label} 🦉` : 'You — Lantern Keeper'));
  meta.append(el('div', 'hero-sub',
    `${isFoe ? 'Rival hand' : 'Your deck'}: ${isFoe ? `${side.hand.length} cards` : `${side.deck.length} left`} · Ember ${side.ember}/${side.emberMax}`));
  const bar = el('div', 'life-bar');
  const fill = el('div', `life-fill${isFoe ? ' foe' : ''}`);
  fill.style.width = `${Math.max(0, Math.min(100, (side.hp / side.maxHp) * 100))}%`;
  bar.append(fill);
  meta.append(bar);
  frag.append(meta);
  frag.append(el('div', 'life-num', `${Math.max(0, side.hp)} <small>/ ${side.maxHp} life</small>`));
  if (isFoe && state.intent) {
    const intent = el('div', 'intent',
      `Warden’s intent: <b>${state.intent.label}</b><span>${state.intent.detail}</span>`);
    frag.append(intent);
  }
  if (!isFoe) {
    const score = el('div', 'score-strip',
      `<span>Damage dealt <b>${state.stats.dealt}</b></span>` +
      `<span>Chains <b>${state.stats.chains}</b></span>` +
      `<span>Kills <b>${state.stats.kills}</b></span>`);
    frag.append(score);
  }
  return frag;
}

export function renderAll(state, ui, handlers) {
  els.banner.textContent = state.winner
    ? 'The duel is decided'
    : `Round ${state.round} · ${state.turn === 'hero' ? 'Your turn' : 'Warden’s turn'} · Shrines: ${[0, 1, 2].map((i) => FAMILIES[shrineFamily(state, i)].label).join(' / ')}`;
  els.foeRow.replaceChildren(heroRow(state, 'foe', handlers));
  els.heroRow.replaceChildren(heroRow(state, 'hero', handlers));

  const lanesFrag = document.createDocumentFragment();
  for (let lane = 0; lane < 3; lane++) {
    const shrine = shrineFamily(state, lane);
    const laneNode = el('div', `lane shrine-${shrine}`);
    laneNode.append(el('div', 'shrine-label',
      `${LANE_NAMES[lane]} · <b class="fam ${shrine}">${FAMILIES[shrine].glyph} ${FAMILIES[shrine].label} shrine +1</b> <kbd>${'QWE'[lane]}</kbd>`));
    laneNode.append(slotNode(state, 'foe', lane, ui, handlers));
    laneNode.append(el('div', 'vs', '⚔'));
    laneNode.append(slotNode(state, 'hero', lane, ui, handlers));
    lanesFrag.append(laneNode);
  }
  els.lanes.replaceChildren(lanesFrag);

  const handFrag = document.createDocumentFragment();
  state.hero.hand.forEach((card, i) => {
    const node = cardElement(state, 'hero', card);
    const playable = state.phase === 'play' && state.turn === 'hero' && !ui.busy && canPlay(state, 'hero', card);
    node.classList.toggle('playable', playable);
    node.classList.toggle('unaffordable', !playable);
    node.classList.toggle('selected', ui.selectedUid === card.uid);
    if (ui.dealtUids.has(card.uid)) node.classList.add('dealt');
    node.append(el('div', 'key-hint', `[${i + 1}]`));
    node.title = `${card.def.name} — ${card.def.text}`;
    node.addEventListener('click', () => handlers.onHandCard(card.uid));
    handFrag.append(node);
  });
  if (state.hero.hand.length === 0) {
    handFrag.append(el('div', '', '<span style="color:var(--dim)">Your hand is empty — the deck will provide.</span>'));
  }
  els.hand.replaceChildren(handFrag);

  const emberFrag = document.createDocumentFragment();
  for (let i = 0; i < Math.max(state.hero.emberMax, 1); i++) {
    emberFrag.append(el('div', `ember-pip${i < state.hero.ember ? ' full' : ''}`));
  }
  els.ember.replaceChildren(emberFrag);
  els.endTurn.disabled = !(state.phase === 'play' && state.turn === 'hero' && !ui.busy && !state.winner);
  els.prompt.textContent = ui.prompt;

  els.log.replaceChildren(...state.log.slice(-14).map((line) => el('li', '', line)));
  els.log.scrollTop = els.log.scrollHeight;
}

function slotNode(state, who, lane, ui, handlers) {
  const creature = state[who].lanes[lane];
  const wrap = el('div', 'slot');
  if (!creature) {
    wrap.classList.add('empty');
    const legal = ui.legalTargets.some((t) => t.who === who && t.lane === lane);
    wrap.classList.toggle('legal', legal);
    wrap.textContent = legal ? '✦ play here ✦' : (who === 'foe' ? 'rival lane' : 'your lane');
    if (legal) wrap.addEventListener('click', () => handlers.onLane(who, lane));
    return wrap;
  }
  const node = cardElement(state, who, creature, { board: true, lane });
  const legal = ui.legalTargets.some((t) => t.who === who && t.lane === lane);
  if (legal) {
    node.classList.add('ready');
    node.title = 'Click to target';
    node.addEventListener('click', () => handlers.onLane(who, lane));
  } else if (who === 'hero' && state.phase === 'play' && state.turn === 'hero' && !ui.busy && canAttack(state, 'hero', lane)) {
    node.classList.add('ready');
    node.title = 'Click to attack straight across';
    node.addEventListener('click', () => handlers.onAttack(lane));
  } else if (who === 'hero' && creature.ready && !creature.attacked && state.turn === 'hero') {
    node.title = 'Ready — a Guard will intercept if its lane is open';
  }
  wrap.append(node);
  return wrap;
}

// Floating combat numbers anchored to a lane or hero portrait.
export function floatText(text, { lane = null, who = null, kind = '' } = {}) {
  const layer = els.fx;
  const node = el('div', `float-num ${kind}`, text);
  let x = 50;
  let y = who === 'foe' ? 12 : 88;
  if (lane !== null) {
    x = 18 + lane * 32;
    y = who === 'foe' ? 34 : 66;
  }
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  layer.append(node);
  setTimeout(() => node.remove(), 1150);
}

export function animateLane(who, lane, className) {
  const laneNode = els.lanes.children[lane];
  if (!laneNode) return;
  const slots = laneNode.querySelectorAll('.slot');
  const card = slots[who === 'foe' ? 0 : 1]?.querySelector('.card');
  if (card) {
    card.classList.remove(className);
    void card.offsetWidth;
    card.classList.add(className);
  }
}

// Drifting ember motes over a deep-violet sky.
export function startSky() {
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  let motes = [];
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    motes = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.8 + Math.random() * 2.4,
      vy: -(0.12 + Math.random() * 0.4),
      vx: (Math.random() - 0.5) * 0.25,
      hue: 24 + Math.random() * 26,
      tw: Math.random() * Math.PI * 2,
    }));
  };
  resize();
  window.addEventListener('resize', resize);
  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const m of motes) {
      m.y += m.vy;
      m.x += m.vx + Math.sin(m.tw += 0.012) * 0.18;
      if (m.y < -6) { m.y = canvas.height + 6; m.x = Math.random() * canvas.width; }
      const glow = 0.45 + 0.4 * Math.sin(m.tw * 2.1);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${m.hue}, 95%, 66%, ${glow})`;
      ctx.shadowColor = `hsla(${m.hue}, 95%, 60%, .9)`;
      ctx.shadowBlur = 9;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    requestAnimationFrame(tick);
  };
  tick();
}
