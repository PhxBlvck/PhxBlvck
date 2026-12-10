import { advance, autoDirection, canTurn, createGame } from "./snake.js";

const board = document.querySelector("#board");
const context = board.getContext("2d");
const status = document.querySelector("#status");
const hint = document.querySelector("#hint");
const tally = document.querySelector("#tally");
const restart = document.querySelector("#restart");
const pause = document.querySelector("#pause");
const directionButtons = [...document.querySelectorAll("[data-direction]")];
const appearance = matchMedia("(prefers-color-scheme: dark)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const keyDirections = new Map([
  ["arrowup", "up"], ["w", "up"],
  ["arrowdown", "down"], ["s", "down"],
  ["arrowleft", "left"], ["a", "left"],
  ["arrowright", "right"], ["d", "right"],
]);

const copy = {
  demo: ["Auto demo", "Press a direction to take over where the demo is now."],
  "demo-end": ["Auto demo", "A new demo will start in a moment."],
  ready: ["Ready", "Use arrow keys, WASD, or the direction buttons."],
  playing: ["You’re playing", "Collect every green square. Avoid the edge and your tail."],
  paused: ["Paused", "Press a direction or Resume to continue."],
  cleared: ["Calendar cleared!", "Start a new game to play again."],
  collision: ["Game over", "Start a new game to try again."],
  empty: ["No contributions yet", "Check back after the next calendar update."],
};

let map;
let game;
let phase;
let pendingDirection;
let timer;
let pausedPhase;

function showPhase(nextPhase) {
  clearTimeout(timer);
  phase = nextPhase;
  pendingDirection = undefined;
  const [title, instructions] = copy[phase];
  status.textContent = title;
  hint.textContent = instructions;
  const canMove = ["demo", "ready", "playing", "paused"].includes(phase);
  restart.disabled = phase === "empty";
  pause.disabled = !canMove;
  pause.textContent = phase === "paused" ? "Resume" : phase === "ready" ? "Start" : "Pause";
  for (const button of directionButtons) button.disabled = !canMove;
}

function begin(demo) {
  game = createGame(map);
  showPhase(game.total === 0 ? "empty" : demo ? "demo" : "ready");
  render();
  if (phase === "demo") queueTick();
}

function queueTick() {
  timer = setTimeout(tick, phase === "demo" ? 120 : 210);
}

function tick() {
  const isDemo = phase === "demo";
  const direction = isDemo ? autoDirection(game) : pendingDirection;
  pendingDirection = undefined;
  const result = advance(game, direction);
  render();
  if (result === "moving") {
    queueTick();
  } else if (isDemo) {
    showPhase("demo-end");
    timer = setTimeout(() => begin(true), 1500);
  } else {
    showPhase(result);
  }
}

function move(direction) {
  if (["demo", "ready", "paused"].includes(phase)) {
    if (!canTurn(game, direction)) return;
    showPhase("playing");
    pendingDirection = direction;
    tick();
  } else if (phase === "playing" && canTurn(game, direction) && pendingDirection === undefined) {
    pendingDirection = direction;
  }
}

function render() {
  tally.textContent = `${game.total - game.food.size} / ${game.total}`;
  const width = board.clientWidth;
  if (!width) return;

  const { width: columns, height, grid, food, body, direction } = game;
  const visibleColumns = Math.min(columns, Math.max(7, Math.floor(width / 15)));
  const headColumn = body[0] % columns;
  const firstColumn = Math.min(columns - visibleColumns,
    Math.max(0, headColumn - Math.floor(visibleColumns / 2)));
  const cell = width / visibleColumns;
  const canvasHeight = cell * height;
  const scale = window.devicePixelRatio || 1;
  const backingWidth = Math.round(width * scale);
  const backingHeight = Math.round(canvasHeight * scale);
  if (board.width !== backingWidth || board.height !== backingHeight) {
    board.width = backingWidth;
    board.height = backingHeight;
    board.style.height = `${canvasHeight}px`;
  }

  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, canvasHeight);

  const theme = getComputedStyle(board);
  const color = name => theme.getPropertyValue(name).trim();
  const levels = Array.from({ length: 5 }, (_, level) => color(`--grid-${level}`));
  const gap = Math.max(2, cell * 0.19);
  const size = cell - gap;
  function square(index, fill, radius) {
    const col = index % columns - firstColumn;
    if (col < 0 || col >= visibleColumns) return;
    const x = col * cell + gap / 2;
    const y = Math.floor(index / columns) * cell + gap / 2;
    context.beginPath();
    context.roundRect(x, y, size, size, radius);
    context.fillStyle = fill;
    context.fill();
  }

  for (const index of grid.keys()) {
    square(index, levels[food.has(index) ? grid.get(index) : 0], size * 0.18);
  }
  for (const part of body.slice(1)) square(part, color("--snake"), size * 0.33);
  square(body[0], color("--snake-head"), size * 0.33);

  const horizontal = direction === "left" || direction === "right";
  const forward = direction === "left" || direction === "up" ? -1 : 1;
  const x = (headColumn - firstColumn + 0.5) * cell;
  const y = (Math.floor(body[0] / columns) + 0.5) * cell;
  context.fillStyle = color("--eyes");
  for (const side of [-1, 1]) {
    context.beginPath();
    context.arc(x + size * 0.18 * (horizontal ? forward : side),
      y + size * 0.18 * (horizontal ? side : forward), size * 0.078, 0, Math.PI * 2);
    context.fill();
  }
}

document.addEventListener("keydown", event => {
  const direction = keyDirections.get(event.key.toLowerCase());
  if (!direction || event.altKey || event.ctrlKey || event.metaKey ||
      !["demo", "ready", "playing", "paused"].includes(phase)) return;
  event.preventDefault();
  if (!event.repeat) move(direction);
});
for (const button of directionButtons) {
  button.addEventListener("click", () => move(button.dataset.direction));
}

restart.addEventListener("click", () => begin(false));
pause.addEventListener("click", () => {
  if (phase === "paused" || phase === "ready") {
    showPhase(phase === "ready" ? "playing" : pausedPhase);
    queueTick();
  } else {
    pausedPhase = phase;
    showPhase("paused");
  }
});

appearance.addEventListener("change", () => { if (game) render(); });
new ResizeObserver(() => { if (game) render(); }).observe(board.parentElement);

try {
  const response = await fetch(new URL("./map.json", import.meta.url));
  if (!response.ok) throw new Error(`Calendar returned HTTP ${response.status}.`);
  map = await response.json();
  if (!Number.isInteger(map.width) || map.width < 5 || map.width > 54 || !map.cells?.length) {
    throw new Error("Calendar data is invalid.");
  }
  const dates = map.cells.map(cell => cell.date).sort();
  document.querySelector("#calendar-dates").textContent =
    `Calendar ${dates[0]} to ${dates.at(-1)} · Updated ${map.updatedAt.slice(0, 10)}`;
  begin(!reduceMotion.matches);
} catch (error) {
  console.error(error);
  status.textContent = "Calendar unavailable";
  hint.textContent = "Refresh this page to try again.";
}
