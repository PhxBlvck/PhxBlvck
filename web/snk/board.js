import { endlessStripSize, wrap } from "./snake.js";

// Coordinates and colors follow the SVG used on the profile.
const cell = 16;
const dot = 12;
const side = 16;
const gridTop = 32;
const stripTop = 176;
const viewHeight = 192;
const minScale = 0.85;
const segments = [
  { size: 14.4, radius: 4.5 },
  { size: 12.3, radius: 4.1 },
  { size: 10.8, radius: 3.6 },
  { size: 9.9, radius: 3.3 },
];

function shortestStep(from, to, size) {
  return wrap(to - from + size / 2, size) - size / 2;
}

export function createBoard(canvas) {
  const context = canvas.getContext("2d");
  let game;
  let palette;
  let from;
  let to;
  let startedAt;
  let duration = 0;
  let frame;

  function positionsAt(time) {
    const progress = duration ? Math.max(0, Math.min((time - startedAt) / duration, 1)) : 1;
    return to.map(([x, y], i) => [
      from[i][0] + (x - from[i][0]) * progress,
      from[i][1] + (y - from[i][1]) * progress,
    ]);
  }

  function roundedSquare(x, y, size, radius) {
    context.beginPath();
    context.roundRect(x, y, size, size, radius);
    context.fill();
  }

  function drawEyes(centerX, centerY) {
    const { direction } = game;
    const horizontal = direction === "left" || direction === "right";
    const forward = direction === "left" || direction === "up" ? -3 : 3;
    context.fillStyle = palette.eyes;
    context.beginPath();
    for (const offset of [-2.8, 2.8]) {
      const x = centerX + (horizontal ? forward : offset);
      const y = centerY + (horizontal ? offset : forward);
      context.moveTo(x + 1.35, y);
      context.arc(x, y, 1.35, 0, Math.PI * 2);
    }
    context.fill();
  }

  function drawSnake(body, origin) {
    for (let i = body.length - 1; i >= 0; i -= 1) {
      const [animatedX, animatedY] = body[i];
      const x = wrap(animatedX, game.width);
      const y = wrap(animatedY, game.height);
      const { size, radius } = segments[Math.min(i, segments.length - 1)];
      const inset = (cell - size) / 2;
      // While a segment crosses an edge, draw the part on each side.
      const copiesX = x > game.width - 1 ? [x, x - game.width] : [x];
      const copiesY = y > game.height - 1 ? [y, y - game.height] : [y];
      for (const col of copiesX) {
        for (const row of copiesY) {
          const left = origin + col * cell;
          const top = gridTop + row * cell;
          context.fillStyle = palette.snake;
          roundedSquare(left + inset, top + inset, size, radius);
          if (i === 0) drawEyes(left + cell / 2, top + cell / 2);
        }
      }
    }
  }

  function drawOffscreenFood(firstColumn, visibleColumns, headColumn) {
    if (visibleColumns === game.width) return;
    const directions = new Set();
    for (const index of game.food.keys()) {
      const col = index % game.width;
      if (col < Math.floor(firstColumn) || col >= Math.ceil(firstColumn + visibleColumns)) {
        directions.add(Math.sign(shortestStep(headColumn, col, game.width)));
      }
    }
    const centerY = gridTop + game.height * cell / 2;
    context.strokeStyle = palette.marker;
    for (const direction of directions) {
      const x = direction < 0 ? side / 2 : visibleColumns * cell + side * 1.5;
      context.beginPath();
      context.moveTo(x - direction * 2, centerY - 4);
      context.lineTo(x + direction * 2, centerY);
      context.lineTo(x - direction * 2, centerY + 4);
      context.stroke();
    }
  }

  function drawStrip(width, pixelScale) {
    const levels = game.endless ? game.endlessStrip : game.calendarCollected;
    const slots = game.endless ? endlessStripSize : game.calendarTotal;
    if (!slots) return;
    const slotWidth = width / slots;
    const boundary = index => Math.round((side + index * slotWidth) * pixelScale) / pixelScale;

    if (game.endless) {
      context.fillStyle = palette.levels[0];
      context.fillRect(boundary(0), stripTop, boundary(slots) - boundary(0), dot);
    }

    let first = 0;
    for (const [i, level] of levels.entries()) {
      if (levels[i + 1] === level) continue;
      const left = boundary(first);
      context.fillStyle = palette.levels[level];
      context.fillRect(left, stripTop, boundary(i + 1) - left, dot);
      first = i + 1;
    }
  }

  function paint(time) {
    cancelAnimationFrame(frame);
    const width = canvas.clientWidth;
    if (!width) return;

    const { width: columns, height, grid, food, endless } = game;
    const visibleColumns = Math.min(columns, Math.max(7, Math.floor((width / minScale - 2 * side) / cell)));
    const visibleWidth = visibleColumns * cell;
    const scale = width / (visibleWidth + 2 * side);
    const body = positionsAt(time);
    const headColumn = wrap(body[0][0] + 0.5, columns) - 0.5;
    const firstColumn = Math.min(columns - visibleColumns, Math.max(0, headColumn - (visibleColumns - 1) / 2));
    const density = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(viewHeight * scale * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      canvas.style.height = `${viewHeight * scale}px`;
    }

    context.setTransform(scale * density, 0, 0, scale * density, 0, 0);
    context.clearRect(0, 0, visibleWidth + 2 * side, viewHeight);

    context.save();
    context.beginPath();
    context.rect(side - 1, gridTop, visibleWidth + 2, height * cell);
    context.clip();

    const origin = side - firstColumn * cell;
    const endColumn = Math.ceil(firstColumn + visibleColumns);
    context.strokeStyle = palette.border;
    for (let y = 0; y < height; y += 1) {
      for (let x = Math.floor(firstColumn); x < endColumn; x += 1) {
        const index = y * columns + x;
        if (!endless && !grid.has(index)) continue;
        context.fillStyle = palette.levels[food.get(index) ?? 0];
        roundedSquare(origin + x * cell + 2, gridTop + y * cell + 2, dot, 2);
        context.stroke();
      }
    }

    drawSnake(body, origin);
    context.restore();
    drawOffscreenFood(firstColumn, visibleColumns, headColumn);

    drawStrip(visibleWidth, scale * density);

    if (time < startedAt + duration) frame = requestAnimationFrame(paint);
  }

  function readPalette() {
    const style = getComputedStyle(canvas);
    const color = name => style.getPropertyValue(name).trim();
    return {
      levels: Array.from({ length: 5 }, (_, level) => color(`--grid-${level}`)),
      border: color("--grid-border"),
      snake: color("--snake"),
      eyes: color("--snake-eyes"),
      marker: color("--muted"),
    };
  }

  return {
    show(nextGame, animationMs = 0) {
      const now = performance.now();
      const body = nextGame.body.map(index => [index % nextGame.width, Math.floor(index / nextGame.width)]);
      const previous = animationMs && to ? positionsAt(now) : body;
      from = body.map((_, i) => previous[i] ?? previous.at(-1));
      to = body.map(([x, y], i) => [
        from[i][0] + shortestStep(from[i][0], x, nextGame.width),
        from[i][1] + shortestStep(from[i][1], y, nextGame.height),
      ]);
      game = nextGame;
      startedAt = now;
      duration = animationMs;
      palette ??= readPalette();
      paint(now);
    },
    refresh() {
      if (!game) return;
      palette = readPalette();
      paint(performance.now());
    },
  };
}
