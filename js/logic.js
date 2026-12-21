export const WHITE = 'W';
export const BLACK = 'B';

export const ALL_PAIRINGS = [
  [[0, 1], [2, 3]],
  [[0, 2], [1, 3]],
  [[0, 3], [1, 2]],
];

/**
 * Returns the opposite mark color.
 * @param {'W'|'B'} color
 * @returns {'W'|'B'}
 */
export function oppositeColor(color) {
  return color === WHITE ? BLACK : WHITE;
}

/**
 * Returns the target color (the color of the fixed red-ring mark) for a player.
 * @param {{ marks: ('W'|'B')[], redIndex: number }} player
 * @returns {'W'|'B'}
 */
export function targetColor(player) {
  return player.marks[player.redIndex];
}

/**
 * Returns true if all 3 marks of the player match their target color.
 * @param {{ marks: ('W'|'B')[], redIndex: number }} player
 * @returns {boolean}
 */
export function isSolved(player) {
  const target = targetColor(player);
  return player.marks.every((m) => m === target);
}

/**
 * Simulates a void-scar mark swap between two players.
 * The fixed mark at redIndex stays on each player; the other two positions
 * are overwritten by the partner's pre-swap color at the same index.
 * @param {{ marks: ('W'|'B')[], redIndex: number }} a
 * @param {{ marks: ('W'|'B')[], redIndex: number }} b
 * @returns {[{ marks: ('W'|'B')[], redIndex: number }, { marks: ('W'|'B')[], redIndex: number }]}
 */
export function swap(a, b) {
  const nextA = {
    marks: [0, 1, 2].map((i) => (i === a.redIndex ? a.marks[i] : b.marks[i])),
    redIndex: a.redIndex,
  };
  const nextB = {
    marks: [0, 1, 2].map((i) => (i === b.redIndex ? b.marks[i] : a.marks[i])),
    redIndex: b.redIndex,
  };
  return [nextA, nextB];
}

/**
 * Returns true if swapping a and b solves both players in a single swap.
 * @param {{ marks: ('W'|'B')[], redIndex: number }} a
 * @param {{ marks: ('W'|'B')[], redIndex: number }} b
 * @returns {boolean}
 */
export function canPairSolve(a, b) {
  const [nextA, nextB] = swap(a, b);
  return isSolved(nextA) && isSolved(nextB);
}

/**
 * Classifies a valid pair as 'typeA' (opposite target colors, same redIndex)
 * or 'typeB' (same target color, different redIndex). Returns null if invalid.
 * @param {{ marks: ('W'|'B')[], redIndex: number }} a
 * @param {{ marks: ('W'|'B')[], redIndex: number }} b
 * @returns {'typeA'|'typeB'|null}
 */
export function classifyValidPair(a, b) {
  if (!canPairSolve(a, b)) return null;
  return a.redIndex === b.redIndex ? 'typeA' : 'typeB';
}

/**
 * Returns all pairings from ALL_PAIRINGS where both pairs solve simultaneously.
 * @param {Array<{ marks: ('W'|'B')[], redIndex: number }>} players
 * @returns {Array<[[number, number], [number, number]]>}
 */
export function findValidPairings(players) {
  return ALL_PAIRINGS.filter(([p1, p2]) =>
    canPairSolve(players[p1[0]], players[p1[1]]) &&
    canPairSolve(players[p2[0]], players[p2[1]])
  );
}

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function randomColor() {
  return Math.random() < 0.5 ? WHITE : BLACK;
}

/**
 * Generates a single valid pair of unsolved players of the requested type.
 * @param {'typeA'|'typeB'} type
 * @returns {[{ marks: ('W'|'B')[], redIndex: number }, { marks: ('W'|'B')[], redIndex: number }]}
 */
export function generateValidPair(type) {
  if (type === 'typeA') {
    const r = randomInt(3);
    const colorA = randomColor();
    const colorB = oppositeColor(colorA);
    const p1 = {
      marks: [0, 1, 2].map((i) => (i === r ? colorA : colorB)),
      redIndex: r,
    };
    const p2 = {
      marks: [0, 1, 2].map((i) => (i === r ? colorB : colorA)),
      redIndex: r,
    };
    return [p1, p2];
  }

  // typeB: same target color, different redIndex
  const color = randomColor();
  const opp = oppositeColor(color);
  const rA = randomInt(3);
  const rB = (rA + 1 + randomInt(2)) % 3;
  const p1 = {
    marks: [0, 1, 2].map((i) => (i === rB ? opp : color)),
    redIndex: rA,
  };
  const p2 = {
    marks: [0, 1, 2].map((i) => (i === rA ? opp : color)),
    redIndex: rB,
  };
  return [p1, p2];
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a 4-player question guaranteed to have:
 * - all 4 players initially unsolved
 * - strictly 1 valid pairing out of ALL_PAIRINGS
 * @returns {{
 *   players: Array<{ marks: ('W'|'B')[], redIndex: number }>,
 *   solutionPairing: [[number, number], [number, number]],
 *   pairTypes: ['typeA'|'typeB', 'typeA'|'typeB']
 * }}
 */
export function generateQuestion() {
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const t1 = Math.random() < 0.5 ? 'typeA' : 'typeB';
    const t2 = Math.random() < 0.5 ? 'typeA' : 'typeB';
    const [a1, a2] = generateValidPair(t1);
    const [b1, b2] = generateValidPair(t2);
    const players = shuffleInPlace([a1, a2, b1, b2]);

    if (players.some((p) => isSolved(p))) {
      continue;
    }

    const validPairings = findValidPairings(players);
    if (validPairings.length !== 1) {
      continue;
    }

    const solutionPairing = validPairings[0];
    const pairTypes = [
      classifyValidPair(players[solutionPairing[0][0]], players[solutionPairing[0][1]]),
      classifyValidPair(players[solutionPairing[1][0]], players[solutionPairing[1][1]]),
    ];

    return { players, solutionPairing, pairTypes };
  }

  throw new Error('Failed to generate a unique-solution question within 1000 attempts.');
}

/**
 * Normalizes a pairing into a canonical string for order-independent comparison.
 * @param {[[number, number], [number, number]]} pairing
 * @returns {string}
 */
export function normalizePairing(pairing) {
  return pairing
    .map(([x, y]) => (x < y ? `${x}-${y}` : `${y}-${x}`))
    .sort()
    .join('|');
}

/**
 * Returns the partner index for playerIndex in a pairing.
 * @param {[[number, number], [number, number]]} pairing
 * @param {number} playerIndex
 * @returns {number}
 */
export function getPartnerIndex(pairing, playerIndex) {
  for (const [x, y] of pairing) {
    if (x === playerIndex) return y;
    if (y === playerIndex) return x;
  }
  return -1;
}
