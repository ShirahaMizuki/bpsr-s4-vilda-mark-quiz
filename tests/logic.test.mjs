import {
  BLACK,
  WHITE,
  canPairSolve,
  classifyValidPair,
  findValidPairings,
  generateQuestion,
  generateValidPair,
  isSolved,
  swap,
} from '../js/logic.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertDeepEqual(actual, expected, message) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${message}\n  expected: ${e}\n  actual:   ${a}`);
  }
}

export function runAllTests() {
  const results = [];

  // Test 1: Spec concrete example [W(赤), B, W] x [B, W, B(赤)]
  {
    const selfPlayer = { marks: [WHITE, BLACK, WHITE], redIndex: 0 };
    const partnerPlayer = { marks: [BLACK, WHITE, BLACK], redIndex: 2 };
    const [nextSelf, nextPartner] = swap(selfPlayer, partnerPlayer);

    assertDeepEqual(
      nextSelf,
      { marks: [WHITE, WHITE, BLACK], redIndex: 0 },
      'Spec example nextSelf mismatch'
    );
    assertDeepEqual(
      nextPartner,
      { marks: [WHITE, BLACK, BLACK], redIndex: 2 },
      'Spec example nextPartner mismatch'
    );
    assert(
      canPairSolve(selfPlayer, partnerPlayer) === false,
      'Spec example should not solve both players'
    );
    results.push('PASS: Test 1 - Spec concrete example swap');
  }

  // Test 2: Type A valid pair solves both and preserves redIndex
  {
    for (let i = 0; i < 20; i += 1) {
      const [p1, p2] = generateValidPair('typeA');
      assert(!isSolved(p1) && !isSolved(p2), 'Type A players must start unsolved');
      assert(p1.redIndex === p2.redIndex, 'Type A must have same redIndex');
      assert(classifyValidPair(p1, p2) === 'typeA', 'Type A classification mismatch');
      const [n1, n2] = swap(p1, p2);
      assert(n1.redIndex === p1.redIndex && n2.redIndex === p2.redIndex, 'redIndex must not move');
      assert(isSolved(n1) && isSolved(n2), 'Type A swap must solve both');
    }
    results.push('PASS: Test 2 - Type A pair generation & swap');
  }

  // Test 3: Type B valid pair solves both and preserves redIndex
  {
    for (let i = 0; i < 20; i += 1) {
      const [p1, p2] = generateValidPair('typeB');
      assert(!isSolved(p1) && !isSolved(p2), 'Type B players must start unsolved');
      assert(p1.redIndex !== p2.redIndex, 'Type B must have different redIndex');
      assert(classifyValidPair(p1, p2) === 'typeB', 'Type B classification mismatch');
      const [n1, n2] = swap(p1, p2);
      assert(n1.redIndex === p1.redIndex && n2.redIndex === p2.redIndex, 'redIndex must not move');
      assert(isSolved(n1) && isSolved(n2), 'Type B swap must solve both');
    }
    results.push('PASS: Test 3 - Type B pair generation & swap');
  }

  // Test 4: 500 generated questions all satisfy uniqueness & unsolved invariants
  {
    let seenTypeA = false;
    let seenTypeB = false;

    for (let i = 0; i < 500; i += 1) {
      const { players, solutionPairing, pairTypes } = generateQuestion();
      assert(players.length === 4, 'Question must have 4 players');
      assert(players.every((p) => !isSolved(p)), 'No player may start solved');

      const validPairings = findValidPairings(players);
      assert(validPairings.length === 1, `Expected unique solution, got ${validPairings.length}`);

      const [[a, b], [c, d]] = solutionPairing;
      assert(canPairSolve(players[a], players[b]), 'Solution pair 1 must solve');
      assert(canPairSolve(players[c], players[d]), 'Solution pair 2 must solve');

      if (pairTypes.includes('typeA')) seenTypeA = true;
      if (pairTypes.includes('typeB')) seenTypeB = true;
    }

    assert(seenTypeA && seenTypeB, 'Both Type A and Type B should appear across 500 questions');
    results.push('PASS: Test 4 - 500 questions unique-solution & invariant check');
  }

  results.push('ALL TESTS PASSED');
  return results;
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('logic.test.mjs')) {
  const out = runAllTests();
  console.log(out.join('\n'));
}
