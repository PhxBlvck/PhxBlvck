const moves = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const opposites = { up: "down", down: "up", left: "right", right: "left" };
const directions = Object.keys(moves);
const height = 7;

export function createGame(map) {
  const { width, cells } = map;
  const grid = new Map(cells.map(({ x, y, level }) => [y * width + x, level]));
  const food = new Set([...grid].filter(([, level]) => level > 0).map(([index]) => index));
  const firstColumn = Math.min(width - 1, ...[...food].map(index => index % width));
  const startColumn = Math.max(3, Math.min(width - 2, firstColumn - 1));
  const middleRow = Math.floor(height / 2);
  const body = Array.from({ length: 4 }, (_, offset) => middleRow * width + startColumn - offset);

  return { width, height, grid, food, total: food.size, body, direction: "right" };
}

function nextCell(game, index, direction) {
  const [dx, dy] = moves[direction];
  const x = index % game.width + dx;
  const y = Math.floor(index / game.width) + dy;
  if (x < 0 || x >= game.width || y < 0 || y >= game.height) return -1;
  return y * game.width + x;
}

export function canTurn(game, direction) {
  return Object.hasOwn(moves, direction) && opposites[game.direction] !== direction;
}

export function advance(game, requestedDirection) {
  const direction = canTurn(game, requestedDirection) ? requestedDirection : game.direction;
  const next = nextCell(game, game.body[0], direction);
  const occupied = game.body.slice(0, -1);
  if (next < 0 || occupied.includes(next)) return "collision";

  // The snake stays the same length so the entire calendar remains playable.
  game.body = [next, ...occupied];
  game.direction = direction;
  game.food.delete(next);
  return game.food.size ? "moving" : "cleared";
}

export function autoDirection(game) {
  const openingMoves = [game.direction, ...directions.filter(
    direction => direction !== game.direction && canTurn(game, direction),
  )];
  const blocked = new Set(game.body.slice(0, -1));
  const head = game.body[0];
  const seen = new Set([head]);
  const queue = [[head, null]];

  for (let offset = 0; offset < queue.length; offset += 1) {
    const [position, firstMove] = queue[offset];
    if (game.food.has(position) && firstMove) return firstMove;

    for (const direction of firstMove ? directions : openingMoves) {
      const next = nextCell(game, position, direction);
      if (next < 0 || blocked.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push([next, firstMove ?? direction]);
    }
  }

  return queue[1]?.[1] ?? game.direction;
}
