// Emberfall entry point: input, turn flow, the Warden's animated turn,
// overlays (title / help / victory / defeat) and keyboard play.

import {
  DIFFICULTIES, newDuel, startTurn, endTurn, playCard, attack, canPlay,
  legalLanes, attackTarget, planFoePlays, chooseAttack, starRating, instantiate,
} from './engine.js';
import { els, renderAll, cardElement, floatText, animateLane, startSky } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let difficulty = params.get('difficulty') || 'adept';
let seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
let state = newDuel({ seed, difficulty });

const ui = {
  selectedUid: null, legalTargets: [], busy: false, helpOpen: false,
  prompt: 'Light the lanterns to begin.', dealtUids: new Set(),
};
let prevHandUids = new Set();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, shot ? 0 : ms));

function refresh() {
  const now = new Set(state.hero.hand.map((c) => c.uid));
  ui.dealtUids = new Set([...now].filter((uid) => !prevHandUids.has(uid)));
  prevHandUids = now;
  renderAll(state, ui, handlers);
  renderOverlay();
}

function drainEvents() {
  const events = state.lastEvents.splice(0);
  for (const e of events) {
    if (e.type === 'hero-damage' && e.amount > 0) {
      floatText(`-${e.amount}`, { who: e.who });
      sfx.hit();
    } else if (e.type === 'hero-heal') {
      floatText(`+${e.amount}`, { who: e.who, kind: 'heal' });
      sfx.heal();
    } else if (e.type === 'creature-damage') {
      floatText(`-${e.amount}`, { who: e.who, lane: e.lane });
    } else if (e.type === 'creature-died') {
      floatText('✦', { who: e.who, lane: e.lane, kind: 'info' });
      sfx.die();
    } else if (e.type === 'shield-pop') {
      floatText('⛨ blocked', { who: e.who, lane: e.lane, kind: 'info' });
      sfx.shield();
    } else if (e.type === 'resonance') {
      floatText(`Resonance ×${e.chain}`, { who: e.who, kind: 'info' });
      sfx.resonance(e.chain);
    } else if (e.type === 'bounced') {
      floatText('↩ returned', { who: e.who, lane: e.lane, kind: 'info' });
    } else if (e.type === 'buff') {
      floatText('+2/+2', { who: e.who, lane: e.lane, kind: 'heal' });
      sfx.heal();
    }
  }
}

function defaultPrompt() {
  if (state.winner) return 'The lanterns settle. Play again?';
  if (state.turn === 'foe') return 'The Warden is thinking… watch its intent.';
  const ready = state.hero.lanes.filter((c) => c && c.ready && !c.attacked).length;
  const playable = state.hero.hand.filter((c) => canPlay(state, 'hero', c)).length;
  if (ready && playable) return `${playable} card${playable > 1 ? 's' : ''} playable · ${ready} creature${ready > 1 ? 's' : ''} ready to attack (gold ring).`;
  if (ready) return 'Your gold-ringed creatures can attack — click one.';
  if (playable) return 'Choose a card, then choose a glowing lane. Same-family chains cost less.';
  return 'Nothing left to play — end your turn (Space).';
}

function clearSelection() {
  ui.selectedUid = null;
  ui.legalTargets = [];
}

function selectCard(uid) {
  const card = state.hero.hand.find((c) => c.uid === uid);
  if (!card || ui.busy || state.turn !== 'hero' || state.phase !== 'play') return;
  if (!canPlay(state, 'hero', card)) {
    sfx.error();
    ui.prompt = card.def.kind === 'creature' && legalLanes(state, 'hero', card).length === 0
      ? 'All three of your lanes are full.'
      : `Not enough Ember for ${card.def.name} yet.`;
    refresh();
    return;
  }
  if (card.def.kind === 'spell' && card.def.target === 'none') {
    doPlay(uid, null);
    return;
  }
  if (ui.selectedUid === uid) {
    clearSelection();
    ui.prompt = defaultPrompt();
    refresh();
    return;
  }
  ui.selectedUid = uid;
  const lanes = legalLanes(state, 'hero', card);
  const who = card.def.kind === 'creature' || card.def.target === 'own-lane' ? 'hero' : 'foe';
  ui.legalTargets = lanes.map((lane) => ({ who, lane }));
  sfx.select();
  ui.prompt = card.def.id === 'ember-bolt'
    ? 'Ember Bolt: click a rival creature — or the Warden’s portrait to scorch it directly.'
    : `${card.def.name}: choose a glowing ${who === 'hero' ? 'lane of yours' : 'rival lane'} (Q/W/E). Esc cancels.`;
  refresh();
}

function doPlay(uid, lane) {
  const card = state.hero.hand.find((c) => c.uid === uid);
  const result = playCard(state, 'hero', uid, lane);
  clearSelection();
  if (!result.ok) {
    sfx.error();
    ui.prompt = 'That play is not legal right now.';
    refresh();
    return;
  }
  sfx.play(card.def.family);
  ui.prompt = defaultPrompt();
  refresh();
  drainEvents();
  if (state.winner) finishDuel();
}

function doAttack(lane) {
  if (ui.busy || state.turn !== 'hero' || state.phase !== 'play') return;
  const target = attackTarget(state, 'hero', lane);
  const result = attack(state, 'hero', lane);
  if (!result.ok) {
    sfx.error();
    ui.prompt = result.why === 'guard'
      ? 'A Guard creature blocks the way — it must be answered first.'
      : 'That creature cannot attack yet (it arrived this turn, or already struck).';
    refresh();
    return;
  }
  sfx.attack();
  ui.prompt = defaultPrompt();
  refresh();
  animateLane('hero', lane, 'lunge-up');
  if (target.kind === 'creature') animateLane('foe', target.lane, 'hit');
  drainEvents();
  if (state.winner) finishDuel();
}

const handlers = {
  onHandCard: selectCard,
  onLane(who, lane) {
    if (ui.selectedUid !== null) doPlay(ui.selectedUid, lane);
  },
  onAttack: doAttack,
  onHeroTarget() {
    if (ui.selectedUid !== null) doPlay(ui.selectedUid, -1);
  },
  get heroTargetable() {
    const card = state.hero.hand.find((c) => c.uid === ui.selectedUid);
    return Boolean(card && card.def.id === 'ember-bolt');
  },
};

async function foeTurn() {
  ui.busy = true;
  clearSelection();
  endTurn(state, 'hero');
  startTurn(state, 'foe');
  ui.prompt = defaultPrompt();
  refresh();
  drainEvents();
  await sleep(750);

  // Play cards greedily until nothing scores well enough to commit.
  for (let guard = 0; guard < 10 && !state.winner; guard++) {
    const plans = planFoePlays(state).filter((p) => p.score > 0.35);
    if (!plans.length) break;
    let pick = plans[0];
    if (state.rng() < state.diff.blunder && plans.length > 1) {
      pick = plans[Math.floor(state.rng() * Math.min(3, plans.length))];
    }
    const card = state.foe.hand.find((c) => c.uid === pick.cardUid);
    const result = playCard(state, 'foe', pick.cardUid, pick.lane);
    if (!result.ok) break;
    if (card) sfx.play(card.def.family);
    refresh();
    drainEvents();
    await sleep(780);
  }

  // Attack in order of value, re-judging after each swing.
  for (let guard = 0; guard < 4 && !state.winner; guard++) {
    const options = [0, 1, 2]
      .map((lane) => chooseAttack(state, lane))
      .filter((o) => o && o.value > 0)
      .sort((a, b) => b.value - a.value);
    if (!options.length) break;
    if (state.rng() < state.diff.blunder * 0.6) break;
    const lane = options[0].lane;
    const target = attackTarget(state, 'foe', lane);
    const result = attack(state, 'foe', lane);
    if (!result.ok) break;
    sfx.attack();
    refresh();
    animateLane('foe', lane, 'lunge-down');
    if (target.kind === 'creature') animateLane('hero', target.lane, 'hit');
    drainEvents();
    await sleep(720);
  }

  ui.busy = false;
  if (state.winner) {
    finishDuel();
    return;
  }
  endTurn(state, 'foe');
  startTurn(state, 'hero');
  sfx.turn();
  ui.prompt = defaultPrompt();
  refresh();
  drainEvents();
  if (state.winner) finishDuel();
}

function startDuel() {
  seed = shot ? seed : Math.floor(Math.random() * 1e9);
  state = newDuel({ seed, difficulty });
  state.phase = 'play';
  ui.helpOpen = false;
  ui.busy = false;
  clearSelection();
  prevHandUids = new Set();
  startTurn(state, 'hero');
  ui.prompt = 'Round 1 — you hold 2 Ember. Play a creature to a shrine lane, or end turn to grow.';
  sfx.turn();
  refresh();
  drainEvents();
}

function finishDuel() {
  ui.busy = false;
  clearSelection();
  if (state.winner === 'hero') sfx.win();
  else if (state.winner === 'foe') sfx.lose();
  ui.prompt = defaultPrompt();
  refresh();
}

// ---- overlays ------------------------------------------------------------

function fanCards() {
  const ids = ['lantern-fox', 'moon-jelly', 'bloom-stag', 'storm-dancer', 'ash-phoenix'];
  const fan = document.createElement('div');
  fan.className = 'fan';
  ids.forEach((id, i) => {
    const node = cardElement(state, 'hero', instantiate(id));
    node.style.setProperty('--tilt', `${(i - 2) * 7}deg`);
    node.style.transform = `rotate(${(i - 2) * 7}deg) scale(.8)`;
    fan.append(node);
  });
  return fan;
}

function difficultyRow() {
  const row = document.createElement('div');
  row.className = 'diff-row';
  for (const [key, diff] of Object.entries(DIFFICULTIES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `diff-btn${difficulty === key ? ' chosen' : ''}`;
    btn.innerHTML = `${diff.label}<small>${diff.blurb}</small>`;
    btn.addEventListener('click', () => {
      difficulty = key;
      sfx.select();
      refresh();
    });
    row.append(btn);
  }
  return row;
}

function panel(html) {
  const node = document.createElement('div');
  node.className = 'panel';
  node.innerHTML = html;
  return node;
}

function renderOverlay() {
  const overlay = els.overlay;
  if (ui.helpOpen) {
    const node = panel(`
      <div class="kicker">How to play</div>
      <h1 style="font-size:40px">Lantern Duels</h1>
      <div class="rules-grid">
        <div><b>Goal.</b> Bring the Warden from its life total to 0 before it does the same to you.</div>
        <div><b>Ember.</b> Each round your Ember grows by 1 (2, 3, 4 … up to 10) and refills. Cards cost Ember.</div>
        <div><b>Three shrine lanes.</b> One creature per lane per side. A creature on its family’s shrine hits for +1. Shrines rotate every round.</div>
        <div><b>Attacking.</b> Click a gold-ringed creature: it strikes straight across — the creature opposite, or the hero if that lane is empty. Guard creatures must be answered first.</div>
        <div><b>Families.</b> Ember ▲ burns Grove ◆, Grove drinks Tide ●, Tide douses Ember: a favoured attacker deals +1. Gale ✦ is wild and always Swift.</div>
        <div><b>Resonance.</b> Your 2nd card of a family in a turn costs 1 less; the 3rd also draws a card. Chain a suit!</div>
        <div><b>Keywords.</b> Swift attacks at once · Guard walls the hero · Drain heals you · Shield blocks one hit · Thorns bites back.</div>
        <div><b>Intent.</b> The Warden telegraphs Assault, Ward or Ritual each round — and always keeps its word. Play around it.</div>
        <div><b>Keys.</b> 1–8 select a card · Q/W/E choose a lane or attack · Space ends turn · H help · M mute.</div>
        <div><b>Fatigue.</b> An empty deck bites: each draw from nothing costs growing life. Finish the duel.</div>
      </div>`);
    const close = document.createElement('button');
    close.className = 'big-btn';
    close.textContent = 'Back to the duel';
    close.addEventListener('click', () => { ui.helpOpen = false; refresh(); });
    node.append(close);
    overlay.replaceChildren(node);
    overlay.hidden = false;
    return;
  }

  if (state.phase === 'title') {
    const node = panel(`
      <div class="kicker">A card duel in three shrine lanes</div>
      <h1>EMBERFALL</h1>
      <h2>L A N T E R N &nbsp; D U E L S</h2>`);
    node.append(fanCards());
    const blurb = document.createElement('p');
    blurb.innerHTML = 'You are the Lantern Keeper. Across the court, the Owl Warden reads its intent aloud — ' +
      '<b>Assault, Ward or Ritual</b> — and always keeps its word. Chain families for Resonance, ' +
      'hold the shrines, and gutter its lantern before yours goes dark.';
    node.append(blurb);
    node.append(difficultyRow());
    const start = document.createElement('button');
    start.className = 'big-btn';
    start.textContent = '🏮 Light the lanterns — duel!';
    start.addEventListener('click', startDuel);
    node.append(start);
    const hint = document.createElement('p');
    hint.style.cssText = 'font-size:13.5px;color:var(--dim)';
    hint.textContent = 'Mouse or keyboard: 1–8 select · Q/W/E lane · Space end turn · H rules';
    node.append(hint);
    overlay.replaceChildren(node);
    overlay.hidden = false;
    return;
  }

  if (state.phase === 'over' || state.winner) {
    const won = state.winner === 'hero';
    const drew = state.winner === 'draw';
    const stars = starRating(state);
    const node = panel(`
      <div class="kicker">${drew ? 'Both lanterns gutter together' : won ? 'The court is lit again' : 'The court goes dark'}</div>
      <h1 class="${won ? '' : 'loss'}">${drew ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT'}</h1>
      ${won ? `<div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` : ''}
      <p>${won
        ? `The Owl Warden bows and folds its wings. You kept <b>${Math.max(0, state.hero.hp)} life</b> through ${state.round} rounds of shrine-fire.`
        : drew
          ? 'Two heroes, no lanterns left. The shrines keep the score; honour is shared.'
          : `The Warden dims your lantern with <b>${Math.max(0, state.foe.hp)} life</b> to spare. Read its intent, chain a family, and duel again.`}</p>
      <div class="stat-row">
        <span><b>${state.stats.dealt}</b>damage dealt</span>
        <span><b>${state.stats.kills}</b>creatures felled</span>
        <span><b>${state.stats.chains}</b>resonance chains</span>
        <span><b>${state.round}</b>rounds</span>
      </div>`);
    node.append(difficultyRow());
    const again = document.createElement('button');
    again.className = 'big-btn';
    again.textContent = won ? '🏮 Duel the next Warden' : '🏮 Relight and retry';
    again.addEventListener('click', startDuel);
    node.append(again);
    overlay.replaceChildren(node);
    overlay.hidden = false;
    return;
  }

  overlay.hidden = true;
  overlay.replaceChildren();
}

// ---- wiring --------------------------------------------------------------

document.getElementById('end-turn').addEventListener('click', () => {
  if (state.phase === 'play' && state.turn === 'hero' && !ui.busy && !state.winner) foeTurn();
});
document.getElementById('help-btn').addEventListener('click', () => {
  ui.helpOpen = !ui.helpOpen;
  refresh();
});
document.getElementById('restart-btn').addEventListener('click', () => {
  if (state.phase !== 'title') startDuel();
});
const soundBtn = document.getElementById('sound-btn');
soundBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  soundBtn.innerHTML = isMuted() ? '♪ Sound off <kbd>M</kbd>' : '♪ Sound on <kbd>M</kbd>';
  if (!isMuted()) sfx.select();
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'h') { ui.helpOpen = !ui.helpOpen; refresh(); return; }
  if (key === 'm') { soundBtn.click(); return; }
  if (key === 'escape') {
    if (ui.helpOpen) ui.helpOpen = false;
    clearSelection();
    ui.prompt = defaultPrompt();
    refresh();
    return;
  }
  if (key === 'enter' && (state.phase === 'title' || state.winner)) { startDuel(); return; }
  if (state.phase !== 'play' || ui.busy || state.turn !== 'hero' || state.winner) return;
  if (key === ' ') {
    event.preventDefault();
    foeTurn();
    return;
  }
  if (/^[1-8]$/.test(key)) {
    const card = state.hero.hand[Number(key) - 1];
    if (card) selectCard(card.uid);
    return;
  }
  const lane = { q: 0, w: 1, e: 2 }[key];
  if (lane !== undefined) {
    if (ui.selectedUid !== null) {
      const target = ui.legalTargets.find((t) => t.lane === lane);
      if (target) doPlay(ui.selectedUid, lane);
      else { sfx.error(); ui.prompt = 'That lane is not a legal target for the selected card.'; refresh(); }
    } else {
      doAttack(lane);
    }
  }
});

// ---- boot ----------------------------------------------------------------

startSky();
if (shot) {
  document.body.classList.add('shot');
  applyShot(state, shot);
  if (shot === 'title') state.phase = 'title';
  ui.prompt = 'Assault telegraphed — trade now, or race?';
  refresh();
} else {
  refresh();
}
