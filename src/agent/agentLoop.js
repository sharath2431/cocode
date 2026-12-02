// The AGENT LOOP. An "agent" is a program where the AI does not just answer once:
// it ACTS (proposes a fix), OBSERVES the result (we run tests), and IMPROVES (tries again
// with the test errors) until the goal is reached or it runs out of attempts.
//
//   attempt 1: AI proposes fix + tests -> run tests on ORIGINAL code -> run tests on FIXED code
//   all fixed tests pass?  yes -> done ✅
//                          no  -> attempt 2 with the failures as feedback ... (max 3)
//
// askStep and runTests are passed in ("dependency injection"), so this logic can be tested
// with fakes, without the AI and without Pyodide.

export const MAX_ATTEMPTS = 3;

const isAllPassed = (run) => !run.loadError && !run.timedOut && run.results.length > 0 && run.results.every((r) => r.passed);

export async function runAgent({ language, code, model, askStep, runTests, onStep = () => {}, signal, maxAttempts = MAX_ATTEMPTS }) {
  const attempts = [];
  let previous;

  for (let n = 1; n <= maxAttempts; n++) {
    if (signal?.aborted) return { status: 'stopped', attempts };

    // ACT: ask the AI for a fix and tests (one automatic retry if the JSON was invalid).
    onStep({ key: `ask-${n}`, status: 'running', title: n === 1 ? 'Finding the bug and writing a fix + tests' : `Attempt ${n}: improving the fix using the test errors` });
    let proposal;
    try {
      proposal = await askStep({ language, code, model, previous }).catch((e) => {
        if (/valid JSON/i.test(e.message)) return askStep({ language, code, model, previous });
        throw e;
      });
    } catch (e) {
      onStep({ key: `ask-${n}`, status: 'error', detail: e.message });
      return { status: 'error', error: e.message, attempts };
    }
    onStep({ key: `ask-${n}`, status: 'done', detail: proposal.bug_summary });

    // OBSERVE (1): the tests should FAIL on the original code — that proves the bug is real.
    onStep({ key: `orig-${n}`, status: 'running', title: `Running ${proposal.tests.length} tests on the ORIGINAL code` });
    const originalRun = await runTests({ language, code, tests: proposal.tests });
    const origFailed = originalRun.loadError ? proposal.tests.length : originalRun.results.filter((r) => !r.passed).length;
    onStep({
      key: `orig-${n}`,
      status: origFailed > 0 ? 'done' : 'warning',
      detail: origFailed > 0 ? `${origFailed} test(s) failed, so the bug is confirmed` : 'All tests passed on the original code, so these tests did not show the bug',
    });

    // OBSERVE (2): the tests should PASS on the fixed code.
    onStep({ key: `fixed-${n}`, status: 'running', title: 'Running the same tests on the FIXED code' });
    const fixedRun = await runTests({ language, code: proposal.fixed_code, tests: proposal.tests });
    const passed = isAllPassed(fixedRun);
    const fixedPassed = fixedRun.results.filter((r) => r.passed).length;
    onStep({
      key: `fixed-${n}`,
      status: passed ? 'done' : 'error',
      detail: fixedRun.loadError ? `The fixed code does not run: ${fixedRun.loadError}` : `${fixedPassed} of ${proposal.tests.length} tests passed`,
    });

    attempts.push({ proposal, originalRun, fixedRun });
    if (passed) return { status: 'fixed', attempts };

    // IMPROVE: give the failures back to the AI in the next round.
    previous = { fixed_code: proposal.fixed_code, results: fixedRun.results, loadError: fixedRun.loadError };
  }
  return { status: 'not_fixed', attempts };
}
