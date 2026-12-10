import { createBoard } from "./board.js";
import { advance, autoDirection, canTurn, createGame } from "./snake.js";

const board = document.querySelector("#board");
const renderer = createBoard(board);
const status = document.querySelector("#status");
const hint = document.querySelector("#hint");
const scoreValue = document.querySelector("#score");
const lengthValue = document.querySelector("#length");
const bestValue = document.querySelector("#best");
const restart = document.querySelector("#restart");
const pause = document.querySelector("#pause");
const directionButtons = [...document.querySelectorAll("[data-direction]")];
const themeSelect = document.querySelector("#theme");
const appearance = matchMedia("(prefers-color-scheme: dark)");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const keyDirections = new Map([
  ["arrowup", "up"], ["w", "up"],
  ["arrowdown", "down"], ["s", "down"],
  ["arrowleft", "left"], ["a", "left"],
  ["arrowright", "right"], ["d", "right"],
]);

const messages = {
  demo: "Press a direction or swipe to take over.",
  "demo-end": "Press Enter or a direction to play, or wait for the next demo.",
  ready: "Use arrow keys, WASD, or swipe to start. The edges wrap.",
  playing: "The edges wrap. Avoid your own body.",
  paused: "Press a direction or Resume to continue.",
  collision: "You hit your own body. Press Enter to try again.",
  filled: "You filled the entire board! Press Enter to play again.",
};
const titles = {
  "demo-end": "Demo finished",
  ready: "Ready",
  paused: "Paused",
  collision: "Game over",
  filled: "Board cleared",
};
const inputPhases = new Set(["demo", "demo-end", "ready", "playing", "paused"]);
const pausePhases = new Set(["demo", "ready", "playing", "paused"]);
const restartPhases = new Set(["demo-end", "collision", "filled"]);
const tickInterval = 125;
const themeKey = "contribution-snake-theme";
const bestKey = "contribution-snake-best";
const turns = [];

let map;
let game;
let phase;
let timer;
let feedbackTimer;
let feedbackButton;
let pausedPhase;
let gesture;
let score = 0;
let best = 0;

try {
  const saved = Number(localStorage.getItem(bestKey));
  if (Number.isSafeInteger(saved) && saved >= 0) best = saved;
  const savedTheme = localStorage.getItem(themeKey);
  themeSelect.value = savedTheme === "dark" || savedTheme === "light" ? savedTheme : "system";
} catch {
  // The game can run with storage disabled.
}

function updateBest() {
  if (score <= best) return;
  best = score;
  try {
    localStorage.setItem(bestKey, String(best));
  } catch {
    // Keep the best score in memory when storage is unavailable.
  }
}

function updateStatus() {
  const round = game.endless ? "Endless round" : "Contribution round";
  const title = phase === "demo" ? `Auto demo · ${round}` : titles[phase] ?? round;
  if (status.textContent !== title) status.textContent = title;
  const instructions = game.endless && phase === "playing"
    ? "The strip records one mark per pickup. The edges wrap."
    : messages[phase];
  if (hint.textContent !== instructions) hint.textContent = instructions;
}

function clearDirectionFeedback() {
  clearTimeout(feedbackTimer);
  feedbackButton?.classList.remove("direction-feedback");
  feedbackButton = undefined;
}

function showDirectionFeedback(direction, { hold = false } = {}) {
  const button = directionButtons.find(button => button.dataset.direction === direction);
  if (!button) return;

  clearTimeout(feedbackTimer);
  if (feedbackButton !== button) {
    feedbackButton?.classList.remove("direction-feedback");
    feedbackButton = button;
    button.classList.add("direction-feedback");
  }
  if (!hold) feedbackTimer = setTimeout(clearDirectionFeedback, 140);
}

function showPhase(nextPhase, { keepTick = false } = {}) {
  if (!keepTick) clearTimeout(timer);
  clearDirectionFeedback();
  phase = nextPhase;
  turns.length = 0;
  updateStatus();
  restart.disabled = false;
  pause.disabled = !pausePhases.has(phase);
  pause.textContent = phase === "paused" ? "Resume" : phase === "ready" ? "Start" : "Pause";
  for (const button of directionButtons) button.disabled = !inputPhases.has(phase);
}

function begin(demo) {
  game = createGame(map);
  score = 0;
  showPhase(demo ? "demo" : "ready");
  render();
  if (demo) queueTick();
}

function queueTick() {
  timer = setTimeout(tick, tickInterval);
}

function tick() {
  const isDemo = phase === "demo";
  const scoreBefore = game.score;
  const result = advance(game, isDemo ? autoDirection(game) : turns.shift());
  if (!isDemo) {
    score += game.score - scoreBefore;
    updateBest();
  }

  if (result === "moving") {
    if (isDemo) showDirectionFeedback(game.direction, { hold: true });
    updateStatus();
    queueTick();
  } else if (isDemo) {
    showPhase("demo-end");
    timer = setTimeout(() => begin(true), 1400);
  } else {
    showPhase(result);
  }
  render(result === "collision" ? 0 : 95);
}

function move(direction) {
  if (!inputPhases.has(phase)) return;
  if (phase === "demo-end") begin(false);
  if (phase !== "playing") {
    if (!canTurn(game, direction)) return;
    const takingOver = phase === "demo";
    showPhase("playing", { keepTick: takingOver });
    turns.push(direction);
    showDirectionFeedback(direction);
    if (!takingOver) tick();
    return;
  }

  const planned = turns.at(-1) ?? game.direction;
  if (!canTurn(game, direction, planned)) return;
  if (direction !== planned) {
    if (turns.length >= 2) return;
    turns.push(direction);
  }
  showDirectionFeedback(direction);
}

function togglePause() {
  if (!pausePhases.has(phase)) return;
  if (phase === "paused" || phase === "ready") {
    showPhase(phase === "ready" ? "playing" : pausedPhase);
    queueTick();
  } else {
    pausedPhase = phase;
    showPhase("paused");
    render();
  }
}

function render(animationMs = 0) {
  scoreValue.textContent = score;
  lengthValue.textContent = game.body.length;
  bestValue.textContent = best;
  renderer.show(game, reduceMotion.matches ? 0 : animationMs);
}

document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target === themeSelect) return;
  const key = event.key.toLowerCase();
  if (key === "enter" && restartPhases.has(phase)) {
    event.preventDefault();
    if (!event.repeat) begin(false);
    return;
  }
  if (!inputPhases.has(phase)) return;
  const direction = keyDirections.get(key);
  if (direction) {
    event.preventDefault();
    if (!event.repeat) move(direction);
  } else if (key === "p" || (key === " " && !event.target.closest("button, a"))) {
    event.preventDefault();
    if (!event.repeat) togglePause();
  }
});

board.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse" || !event.isPrimary || !inputPhases.has(phase)) return;
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
board.addEventListener("pointermove", event => {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
  gesture = undefined;
  if (Math.abs(dx) >= Math.abs(dy)) move(dx < 0 ? "left" : "right");
  else move(dy < 0 ? "up" : "down");
});
for (const event of ["pointerup", "pointercancel"]) {
  board.addEventListener(event, () => { gesture = undefined; });
}

for (const button of directionButtons) {
  button.addEventListener("click", () => move(button.dataset.direction));
}
restart.addEventListener("click", () => begin(false));
pause.addEventListener("click", togglePause);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (phase === "playing" || phase === "demo")) togglePause();
});
function updateTheme() {
  const selected = themeSelect.value;
  const systemTheme = appearance.matches ? "dark" : "light";
  document.documentElement.dataset.theme = selected === "system" ? systemTheme : selected;
  renderer.refresh();
}

themeSelect.addEventListener("change", () => {
  updateTheme();
  try {
    localStorage.setItem(themeKey, themeSelect.value);
  } catch {
    // The theme remains active for this visit when storage is unavailable.
  }
});
appearance.addEventListener("change", () => {
  if (themeSelect.value === "system") updateTheme();
});
updateTheme();
new ResizeObserver(renderer.refresh).observe(board.parentElement);

const calendarDates = document.querySelector("#calendar-dates");
try {
  const response = await fetch(new URL("./map.json", import.meta.url));
  if (!response.ok) throw new Error(`Calendar returned HTTP ${response.status}.`);
  const data = await response.json();
  if (!Number.isInteger(data.width) || data.width < 5 || data.width > 54 || !Array.isArray(data.cells) ||
      !data.cells.length || typeof data.updatedAt !== "string") {
    throw new Error("Calendar data is invalid.");
  }
  const dates = data.cells.map(cell => cell.date).sort();
  calendarDates.textContent = `Calendar ${dates[0]} to ${dates.at(-1)} · Updated ${data.updatedAt.slice(0, 10)}`;
  map = data;
} catch (error) {
  console.error(error);
  calendarDates.textContent = "The contribution calendar is unavailable. Random squares are ready to play.";
  map = { width: 53, cells: [] };
}
begin(!reduceMotion.matches);
