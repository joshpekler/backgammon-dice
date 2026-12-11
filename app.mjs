import { classifyRoll, createDice } from './dice.mjs';

const el = (id) => document.getElementById(id);
const KEY = 'backgammon-dice-machine.v1';
const MAX_SAVED = 1000;
const MAX_VISIBLE = 6;
const pips = [
  [],
  [4],
  [0, 8],
  [0, 4, 8],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
];
const dieElements = [el('die-first'), el('die-second')];
const pipElements = dieElements.map((die) => Array.from(die.querySelectorAll('.pip')));
const buttons = {
  turn: el('mode-turn'),
  opening: el('mode-opening'),
  roll: el('roll'),
  share: el('share'),
  export: el('export'),
  newGame: el('new-game'),
};
const stage = el('dice-stage');
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
let state = getSavedState();
let last = state.history.at(-1) ?? null;
let idle = !last || last.game !== state.game;
let working = false;
let saveIsAvailable = true;
let toastTimer;
let dice;

try {
  dice = createDice();
} catch (error) {
  el('announce').textContent = error.message;
}

function getSavedState() {
  const fresh = { mode: 'turn', game: 1, next: 1, history: [] };
  try {
    const value = JSON.parse(localStorage.getItem(KEY));
    if (!value || !['turn', 'opening'].includes(value.mode) || !Array.isArray(value.history)) return fresh;
    if (![value.game, value.next].every((n) => Number.isSafeInteger(n) && n >= 1)) return fresh;
    const history = value.history.filter((entry) =>
      Number.isSafeInteger(entry.number) && Number.isSafeInteger(entry.game)
      && Array.isArray(entry.pair) && entry.pair.length === 2
      && entry.pair.every((face) => Number.isInteger(face) && face >= 1 && face <= 6)
      && ['turn', 'opening'].includes(entry.mode) && !Number.isNaN(Date.parse(entry.at))
    ).slice(-MAX_SAVED);
    return { mode: value.mode, game: value.game, next: value.next, history };
  } catch {
    return fresh;
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    if (saveIsAvailable) toast('History is available until you close this tab.');
    saveIsAvailable = false;
  }
}

function announce(message) {
  el('announce').textContent = message;
}

function toast(message) {
  const item = el('toast');
  item.textContent = message;
  item.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => item.classList.remove('visible'), 3000);
}

function setFaces(pair) {
  pair.forEach((face, index) => {
    pipElements[index].forEach((pip, dot) => pip.classList.toggle('on', pips[face].includes(dot)));
    dieElements[index].dataset.face = String(face);
    dieElements[index].setAttribute('aria-label', 'Die ' + (index + 1) + ', ' + face);
  });
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}

function historyItem(entry) {
  const item = element('li', 'roll-history-item', '');
  item.append(element('span', 'history-number', String(entry.number).padStart(2, '0')));
  const pair = element('span', 'history-pair', '');
  pair.append(...entry.pair.map((face) => element('b', '', String(face))));
  item.append(pair);
  const result = classifyRoll(entry.pair, entry.mode);
  item.append(element('span', 'history-description', result.kind === 'turn' ? 'Turn roll' : result.label));
  const time = element('time', 'history-time', clock.format(new Date(entry.at)));
  time.dateTime = entry.at;
  item.append(time);
  return item;
}

function renderHistory() {
  const history = state.history.slice(-MAX_VISIBLE).reverse();
  el('history-list').replaceChildren(...history.map(historyItem));
  el('history-empty').hidden = history.length !== 0;
  buttons.export.disabled = state.history.length === 0;
  const count = el('history-count');
  if (count) count.textContent = state.history.length ? String(state.history.length) : '';
}

function render() {
  const result = !idle && last ? classifyRoll(last.pair, last.mode) : null;
  const openingDisplay = !idle && last ? last.mode === 'opening' : state.mode === 'opening';
  buttons.turn.setAttribute('aria-pressed', String(state.mode === 'turn'));
  buttons.opening.setAttribute('aria-pressed', String(state.mode === 'opening'));
  buttons.turn.disabled = working;
  buttons.opening.disabled = working;
  buttons.newGame.disabled = working;
  buttons.roll.disabled = working || !dice;
  el('seat-first').hidden = !openingDisplay;
  el('seat-second').hidden = !openingDisplay;
  el('seat-first').textContent = 'Player 1';
  el('seat-second').textContent = 'Player 2';
  stage.dataset.mode = openingDisplay ? 'opening' : 'turn';
  stage.dataset.ready = String(!idle);
  stage.dataset.kind = result?.kind ?? 'idle';
  if (result) {
    setFaces(last.pair);
    el('result').textContent = result.label;
    el('result-detail').textContent = result.detail;
  } else {
    setFaces([3, 5]);
    el('result').textContent = dice ? 'Ready to roll' : 'Dice unavailable';
    el('result-detail').textContent = !dice ? 'Open this page in a browser with secure randomness access.'
      : state.mode === 'opening' ? 'Each player rolls one die. High die opens.' : 'Roll two dice for your turn.';
  }
  el('roll-label').textContent = working ? 'Rolling…' : result?.kind === 'tie' ? 'Roll again'
    : state.mode === 'opening' ? 'Roll to open' : 'Roll dice';
  renderHistory();
}

async function roll() {
  if (working || !dice) return;

  let pair;
  try {
    pair = dice.roll();
  } catch (error) {
    toast(error.message || 'Randomness unavailable. No roll was recorded.');
    return;
  }
  working = true;
  const mode = state.mode;
  const result = classifyRoll(pair, mode);
  const entry = { number: state.next++, game: state.game, mode, pair, at: new Date().toISOString() };
  state.history = [...state.history, entry].slice(-MAX_SAVED);
  if (mode === 'opening' && result.kind !== 'tie') state.mode = 'turn';
  persist();
  buttons.roll.disabled = true;
  buttons.turn.disabled = true;
  buttons.opening.disabled = true;
  buttons.newGame.disabled = true;
  el('roll-label').textContent = 'Rolling…';
  stage.classList.add('rolling');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await new Promise((resolve) => setTimeout(resolve, 290));
  }
  stage.classList.remove('rolling');
  last = entry;
  idle = false;
  working = false;
  render();
  announce(`Rolled ${pair[0]} and ${pair[1]}. ${result.label} ${result.detail}`);
}

function changeMode(mode) {
  if (working || state.mode === mode && idle) return;
  state.mode = mode;
  idle = true;
  persist();
  render();
  announce(mode === 'opening' ? 'Opening roll selected.' : 'Turn roll selected.');
}

function downloadHistory() {
  const lines = ['roll,game,mode,die_1,die_2,outcome,time_utc'];
  for (const entry of state.history) {
    const { number, game, mode, pair, at } = entry;
    lines.push([number, game, mode, ...pair, classifyRoll(pair, mode).kind, new Date(at).toISOString()].join(','));
  }
  const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'backgammon-rolls.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Roll history downloaded.');
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(new URL('./', location.href).href);
    toast('Link copied.');
  } catch {
    toast('Copy this page’s address to share it.');
  }
}

buttons.turn.addEventListener('click', () => changeMode('turn'));
buttons.opening.addEventListener('click', () => changeMode('opening'));
buttons.roll.addEventListener('click', roll);
buttons.share.addEventListener('click', copyLink);
buttons.export.addEventListener('click', downloadHistory);
buttons.newGame.addEventListener('click', () => {
  if (working) return;
  if (state.history.at(-1)?.game === state.game) state.game += 1;
  state.mode = 'opening';
  idle = true;
  persist();
  render();
  announce('New game. Ready for the opening roll.');
});

document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey
      || event.target.closest?.('button, a, input, select, textarea, summary, [contenteditable]')) return;
  event.preventDefault();
  if (!event.repeat) roll();
});

render();
