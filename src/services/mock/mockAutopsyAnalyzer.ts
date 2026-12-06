import type { AutopsyAnalyzeInput } from '../interfaces';
import type {
  CodeAutopsyReport,
  CodeErrorCategory,
  CodeTestCase,
  ExecutionTraceStep,
  ThreeWayEvaluation,
  VerificationStatus,
} from '../../types';

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

function runDeterministicJsTests(
  code: string,
  fnName: string,
  tests: NonNullable<AutopsyAnalyzeInput['problem']['jsTests']>
): {
  results: CodeTestCase[];
  runtimeOrSyntaxError?: { category: 'syntax' | 'runtime'; message: string };
} {
  try {
    const factory = new Function(
      `"use strict";\n${code}\nif (typeof ${fnName} !== "function") { throw new Error("Function '${fnName}' not found."); }\nreturn ${fnName};`
    );
    const fn = factory() as (...args: unknown[]) => unknown;
    const results: CodeTestCase[] = tests.map((t) => {
      try {
        const clonedArgs = t.args.map((a) => structuredClone(a));
        const actual = fn(...clonedArgs);
        const passed = deepEqual(actual, t.expected);
        return {
          id: t.id,
          name: t.name,
          inputDisplay: JSON.stringify(t.args),
          expectedDisplay: JSON.stringify(t.expected),
          actualDisplay: JSON.stringify(actual),
          passed,
          isEdgeCase: t.isEdgeCase,
        };
      } catch (err) {
        return {
          id: t.id,
          name: t.name,
          inputDisplay: JSON.stringify(t.args),
          expectedDisplay: JSON.stringify(t.expected),
          actualDisplay: `RuntimeError: ${err instanceof Error ? err.message : String(err)}`,
          passed: false,
          isEdgeCase: t.isEdgeCase,
        };
      }
    });
    return { results };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isSyntax = err instanceof SyntaxError || msg.toLowerCase().includes('unexpected');
    return {
      results: tests.map((t) => ({
        id: t.id,
        name: t.name,
        inputDisplay: JSON.stringify(t.args),
        expectedDisplay: JSON.stringify(t.expected),
        actualDisplay: msg,
        passed: false,
        isEdgeCase: t.isEdgeCase,
      })),
      runtimeOrSyntaxError: {
        category: isSyntax ? 'syntax' : 'runtime',
        message: msg,
      },
    };
  }
}

export function analyzeMockCodeAutopsy(input: AutopsyAnalyzeInput): CodeAutopsyReport {
  const { problem, language, code } = input;
  const lower = code.toLowerCase();

  let testResults: CodeTestCase[] = [];
  let verificationStatus: VerificationStatus = 'unverified_guidance';
  let verificationSourceNote =
    'Static AST/pattern diagnosis (connect Backend Code Sandbox for native C/C++/Python/Java execution).';
  let errorCategory: CodeErrorCategory = 'none';
  let verdict: ThreeWayEvaluation = 'optimal';
  let whyCodeFailed = 'All core and boundary tests passed with optimal asymptotic complexity.';
  let whatBrainMisunderstood = 'No active conceptual misconception detected — your mental model aligns with the loop/recursion invariant.';
  let howToThink = 'Keep verifying boundary conditions (`n=0`, `n=1`, duplicates) before locking in your implementation.';

  // Real JS sandbox execution when problem has jsTests and language === 'javascript'
  if (language === 'javascript' && problem.jsFunctionName && problem.jsTests) {
    const exec = runDeterministicJsTests(code, problem.jsFunctionName, problem.jsTests);
    testResults = exec.results;
    verificationStatus = 'verified_execution';
    verificationSourceNote = `Verified deterministically in Browser JS Sandbox (${exec.results.filter((r) => r.passed).length}/${exec.results.length} tests passed).`;

    if (exec.runtimeOrSyntaxError) {
      errorCategory = exec.runtimeOrSyntaxError.category;
      verdict = 'incorrect';
      whyCodeFailed = `${exec.runtimeOrSyntaxError.category.toUpperCase()} Error: ${exec.runtimeOrSyntaxError.message}`;
      whatBrainMisunderstood = 'Syntax or missing symbol prevented execution before algorithmic logic could run.';
      howToThink = `Ensure function \`${problem.jsFunctionName}\` is cleanly declared with matching braces and returns a value on every path.`;
    } else {
      const failed = exec.results.filter((r) => !r.passed);
      if (failed.length > 0) {
        verdict = 'incorrect';
        errorCategory = problem.id === 'prob-bsearch' ? 'algorithmic' : 'conceptual';
        whyCodeFailed = `${failed.length} test case(s) failed — notably "${failed[0].name}" (expected ${failed[0].expectedDisplay}, got ${failed[0].actualDisplay}).`;
      }
    }
  } else {
    // Non-JS languages: honest static diagnostic + simulated tests clearly labeled as unverified
    const hasBoundaryBug = problem.id === 'prob-bsearch' && (lower.includes('low < high') || lower.includes('low<high'));
    const hasRecBug = problem.id === 'prob-recursion-sum' && !lower.includes('return arr[index] +') && !lower.includes('return arr[index]+');
    const isBruteTwoSum = problem.id === 'prob-twosum' && (code.match(/for\s*\(/g)?.length ?? 0) >= 2;

    const baseTests = problem.jsTests || [];
    testResults = baseTests.map((t) => {
      const failEdge = hasBoundaryBug && (t.id === 't2' || t.id === 't3');
      const failRec = hasRecBug && t.id !== 'r2';
      return {
        id: t.id,
        name: t.name,
        inputDisplay: JSON.stringify(t.args),
        expectedDisplay: JSON.stringify(t.expected),
        actualDisplay: failEdge ? '-1 (simulated)' : failRec ? 'wrong stack return (simulated)' : `${JSON.stringify(t.expected)} (static check)`,
        passed: !(failEdge || failRec),
        isEdgeCase: t.isEdgeCase,
      };
    });

    if (hasBoundaryBug || hasRecBug) {
      verdict = 'incorrect';
      errorCategory = hasBoundaryBug ? 'algorithmic' : 'conceptual';
    } else if (isBruteTwoSum) {
      verdict = 'valid_suboptimal';
    }
  }

  // Specific rich misconception diagnosis
  if (problem.id === 'prob-bsearch' && (lower.includes('low < high') || lower.includes('low<high'))) {
    verdict = 'incorrect';
    errorCategory = 'algorithmic';
    whyCodeFailed =
      whyCodeFailed ||
      'When `low` and `high` converge to the same index (`low == high`), `while (low < high)` terminates immediately and skips inspecting that final element.';
    whatBrainMisunderstood =
      'Confusing exclusive upper-bound intervals `[low, high)` (where `low < high` is valid with `high = mid`) with inclusive intervals `[low, high]` (where `high = n - 1` requires `low <= high`).';
    howToThink =
      'Pick ONE interval convention and stick to it everywhere: for inclusive `[low, high]`, `high = n - 1`, loop `while (low <= high)`, and shrink via `low = mid + 1` / `high = mid - 1`. Also compute `mid = low + Math.floor((high - low) / 2)` to prevent overflow.';
  } else if (problem.id === 'prob-twosum' && (code.match(/for\s*\(/g)?.length ?? 0) >= 2) {
    verdict = 'valid_suboptimal';
    errorCategory = 'none';
    whyCodeFailed = 'Your code DID NOT fail correctness — all functional test cases pass! However, nested loops take O(n²) time.';
    whatBrainMisunderstood =
      'Treating pair-lookup as a 2D search problem instead of asking: "For the current number `x`, have I ALREADY seen `target - x` in O(1)?"';
    howToThink =
      'Trade O(n) extra space (Hash Map / Set) to turn the inner O(n) scan into an O(1) lookup, dropping total time from O(n²) to O(n).';
  } else if (problem.id === 'prob-recursion-sum' && !lower.includes('return arr[index] +') && !lower.includes('return arr[index]+')) {
    verdict = 'incorrect';
    errorCategory = 'conceptual';
    whyCodeFailed =
      'Your function calls `recSum(arr, index + 1)` cleanly, reaches the base case, and then DISCARDS the returned value before returning `arr[index]` alone.';
    whatBrainMisunderstood =
      'Assuming a recursive call mutates or passes values upward automatically, rather than realizing each stack frame must explicitly combine/return the sub-problem result.';
    howToThink =
      'Read recursion like a contract: assume `recSum(arr, index + 1)` faithfully returns the sum of the rest of the array. Your job in the current frame is simply `return arr[index] + thatResult`.';
  }

  const executionTrace: ExecutionTraceStep[] =
    problem.id === 'prob-bsearch'
      ? [
          { step: 1, variables: { low: 0, high: 0, mid: '-' }, note: 'Single-element input [7], target = 7' },
          {
            step: 2,
            variables: {
              condition: lower.includes('low <= high') || lower.includes('low<=high') ? '0 <= 0 (true)' : '0 < 0 (false!)',
              mid: lower.includes('low <= high') || lower.includes('low<=high') ? 0 : 'skipped',
            },
            note:
              lower.includes('low <= high') || lower.includes('low<=high')
                ? 'Loop enters, checks nums[0] === 7, returns 0.'
                : 'Loop exits prematurely and returns -1!',
          },
        ]
      : problem.id === 'prob-twosum'
      ? [
          { step: 1, variables: { i: 0, 'nums[i]': 2, need: 7 }, note: 'Check seen.has(7) -> false; store 2 -> 0' },
          { step: 2, variables: { i: 1, 'nums[i]': 7, need: 2 }, note: 'Check seen.has(2) -> true (idx 0); return [0, 1]' },
        ]
      : [
          { step: 1, variables: { index: 0, 'arr[0]': 4 }, note: 'Push frame index=0, wait for recSum(arr, 1)' },
          { step: 2, variables: { index: 1, 'arr[1]': 5 }, note: 'Push frame index=1, wait for recSum(arr, 2)' },
          { step: 3, variables: { index: 3, returnVal: 0 }, note: 'Base case hit -> unwinds upward' },
        ];

  return {
    id: `rep-${Date.now()}`,
    problemId: problem.id,
    language,
    verdict,
    errorCategory,
    verificationStatus,
    verificationSourceNote,
    whyCodeFailed,
    whatBrainMisunderstood,
    howToThink,
    debuggingHints: [
      'Trace the smallest boundary input (length 0 or 1) step-by-step instead of guessing from a big array.',
      'Write the invariant comment above your `while` / recursive return line and check every branch against it.',
    ],
    executionTrace,
    edgeCases: testResults.filter((t) => t.isEdgeCase),
    testResults,
    timeComplexity:
      problem.id === 'prob-bsearch'
        ? 'O(log n)'
        : problem.id === 'prob-twosum'
        ? verdict === 'valid_suboptimal'
          ? 'O(n²) — Optimizable to O(n)'
          : 'O(n)'
        : 'O(n)',
    spaceComplexity:
      problem.id === 'prob-bsearch'
        ? 'O(1)'
        : problem.id === 'prob-twosum'
        ? verdict === 'valid_suboptimal'
          ? 'O(1)'
          : 'O(n)'
        : 'O(n) call stack',
    alternativeApproaches:
      problem.id === 'prob-twosum'
        ? [
            {
              name: 'Hash Map One-Pass',
              timeComplexity: 'O(n)',
              spaceComplexity: 'O(n)',
              verdict: 'optimal',
              summary: 'Lookup `target - nums[i]` in O(1) average time.',
            },
            {
              name: 'Sort + Two Pointers',
              timeComplexity: 'O(n log n)',
              spaceComplexity: 'O(1) or O(n) for indices',
              verdict: 'valid_suboptimal',
              summary: 'Ideal when input is already sorted or memory is tight.',
            },
            {
              name: 'Nested Loops Brute Force',
              timeComplexity: 'O(n²)',
              spaceComplexity: 'O(1)',
              verdict: 'valid_suboptimal',
              summary: 'Correct output, but exceeds time limits for n > 10⁴.',
            },
          ]
        : [
            {
              name: 'Iterative Loop Invariant',
              timeComplexity: problem.id === 'prob-bsearch' ? 'O(log n)' : 'O(n)',
              spaceComplexity: 'O(1)',
              verdict: 'optimal',
              summary: 'Zero call-stack overhead; safest for production systems.',
            },
            {
              name: 'Recursive Divide / Unwind',
              timeComplexity: problem.id === 'prob-bsearch' ? 'O(log n)' : 'O(n)',
              spaceComplexity: problem.id === 'prob-bsearch' ? 'O(log n)' : 'O(n)',
              verdict: 'valid_suboptimal',
              summary: 'Clean mathematically, uses extra stack frames.',
            },
          ],
    transferPrompt: problem.transferChallenge.prompt,
  };
}
