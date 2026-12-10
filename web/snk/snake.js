const moves = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const opposites = { up: "down", down: "up", left: "right", right: "left" };
const directions = Object.keys(moves);
const height = 7;
const startingLength = 4;
const randomFoodCount = 3;

export const endlessStripSize = 24;

export function wrap(value, size) {
  return ((value % size) + size) % size;
}

export function createGame(map, random = Math.random) {
  const { width, cells } = map;
  const grid = new Set(cells.map(({ x, y }) => y * width + x));
  const food = new Map(cells.filter(({ level }) => level > 0)
    .map(({ x, y, level }) => [y * width + x, level]));
  const firstFoodColumn = Math.min(width, ...Array.from(food.keys(), index => index % width));
  const startingColumn = Math.max(startingLength - 1, Math.min(width - 2, firstFoodColumn - 1));
  const middleRow = Math.floor(height / 2);
  const head = middleRow * width + startingColumn;
  const body = Array.from({ length: startingLength }, (_, offset) => head - offset);
  const game = {
    width, height, grid, food, body, random,
    direction: "right",
    calendarTotal: food.size,
    calendarCollected: [],
    endlessStrip: [],
    nextStripIndex: 0,
    endless: food.size === 0,
    growth: 0,
    score: 0,
  };
  if (game.endless) refillFood(game);
  return game;
}

function refillFood(game) {
  if (game.food.size >= randomFoodCount) return;

  const occupied = new Set(game.body);
  const free = [];
  for (let index = 0; index < game.width * game.height; index += 1) {
    if (!occupied.has(index) && !game.food.has(index)) free.push(index);
  }

  while (free.length && game.food.size < randomFoodCount) {
    const choice = Math.floor(game.random() * free.length);
    const [index] = free.splice(choice, 1);
    const level = 1 + Math.floor(game.random() * 4);
    game.food.set(index, level);
  }
}

function nextCell(game, index, direction) {
  const [dx, dy] = moves[direction];
  const x = wrap(index % game.width + dx, game.width);
  const y = wrap(Math.floor(index / game.width) + dy, game.height);
  return y * game.width + x;
}

export function canTurn(game, direction, currentDirection = game.direction) {
  return Object.hasOwn(moves, direction) && opposites[currentDirection] !== direction;
}

function isBlocked(game, index) {
  const grows = game.growth > 0 || game.food.has(index);
  const end = game.body.length - (grows ? 0 : 1);
  const segment = game.body.indexOf(index);
  return segment >= 0 && segment < end;
}

function moveBody(game, direction) {
  const next = nextCell(game, game.body[0], direction);
  if (isBlocked(game, next)) return -1;

  const level = game.food.get(next) ?? 0;
  game.body.unshift(next);
  game.direction = direction;
  game.growth += level;
  if (game.growth > 0) game.growth -= 1;
  else game.body.pop();
  return level;
}

export function advance(game, requestedDirection) {
  const direction = canTurn(game, requestedDirection) ? requestedDirection : game.direction;
  const level = moveBody(game, direction);
  if (level < 0) return "collision";

  if (level) {
    game.score += level;
    game.food.delete(game.body[0]);
    if (game.endless) {
      game.endlessStrip[game.nextStripIndex] = level;
      game.nextStripIndex = (game.nextStripIndex + 1) % endlessStripSize;
    } else {
      game.calendarCollected.push(level);
      game.endless = game.food.size === 0;
    }
    if (game.endless) refillFood(game);
  }

  return game.body.length === game.width * game.height ? "filled" : "moving";
}

function routeTo(parents, position) {
  const route = [];
  for (let step = parents.get(position); step; step = parents.get(step.previous)) {
    route.push(step.direction);
  }
  return route.reverse();
}

function foodRoutes(game, exits) {
  const head = game.body[0];
  const blocked = new Set(game.growth > 0 ? game.body : game.body.slice(0, -1));
  const parents = new Map([[head, null]]);
  const queue = [];
  const routes = [];

  for (const direction of exits) {
    const next = nextCell(game, head, direction);
    parents.set(next, { previous: head, direction });
    queue.push(next);
  }

  for (let offset = 0; offset < queue.length && routes.length < 8; offset += 1) {
    const position = queue[offset];
    if (game.food.has(position)) {
      routes.push(routeTo(parents, position));
      continue;
    }
    for (const direction of directions) {
      const next = nextCell(game, position, direction);
      if (blocked.has(next) || parents.has(next)) continue;
      parents.set(next, { previous: position, direction });
      queue.push(next);
    }
  }

  return routes;
}

function project(game, route) {
  // A candidate ends at its first food, so it never needs to spawn food in the simulation.
  const trial = { ...game, body: [...game.body] };
  for (const direction of route) {
    if (moveBody(trial, direction) < 0) return null;
  }
  return trial;
}

function exitSpace(game) {
  const head = game.body[0];
  const tail = game.body.at(-1);
  const blocked = new Set(game.body.slice(0, -1));
  const queue = [head];
  const seen = new Set(queue);

  for (let offset = 0; offset < queue.length; offset += 1) {
    for (const direction of directions) {
      const next = nextCell(game, queue[offset], direction);
      if (blocked.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }

  return { space: queue.length - 1, tailReachable: seen.has(tail) };
}

function distanceToFood(game) {
  const head = game.body[0];
  const x = head % game.width;
  const y = Math.floor(head / game.width);
  let distance = game.width + game.height;
  for (const index of game.food.keys()) {
    const dx = Math.abs(index % game.width - x);
    const dy = Math.abs(Math.floor(index / game.width) - y);
    distance = Math.min(distance, Math.min(dx, game.width - dx) + Math.min(dy, game.height - dy));
  }
  return distance;
}

export function autoDirection(game) {
  const area = game.width * game.height;
  const exits = [game.direction, ...directions.filter(
    direction => direction !== game.direction && canTurn(game, direction),
  )].filter(direction => !isBlocked(game, nextCell(game, game.body[0], direction)));

  for (const route of foodRoutes(game, exits)) {
    const trial = project(game, route);
    if (!trial) continue;
    const free = area - trial.body.length;
    if (!free) return route[0];
    const { space, tailReachable } = exitSpace(trial);
    if (space >= Math.min(free + 1, trial.growth + 2) && (tailReachable || space >= free * 0.65)) {
      return route[0];
    }
  }

  // With no safe route to food, prioritize room to move and a path back to the tail.
  let choice = game.direction;
  let bestRank = -1;
  let bestDistance = Infinity;
  for (const direction of exits) {
    const trial = project(game, [direction]);
    const { space, tailReachable } = exitSpace(trial);
    const rank = space + (tailReachable ? area : 0);
    const distance = distanceToFood(trial);
    if (rank > bestRank || (rank === bestRank && distance < bestDistance)) {
      choice = direction;
      bestRank = rank;
      bestDistance = distance;
    }
  }
  return choice;
}
