// The Python code that runs the agent's tests INSIDE Pyodide (Python compiled to WebAssembly).
// It loads the solution once, then runs every test in its own copy of the namespace,
// so one test cannot break another. It returns JSON: { results: [...], output, loadError? }.
export const PYTHON_TEST_RUNNER = `
import json, sys, io

def _cocode_run(code, tests_json):
    tests = json.loads(tests_json)
    results = []
    base = {"__name__": "__cocode__"}
    out = io.StringIO()
    old_stdout = sys.stdout
    sys.stdout = out
    try:
        try:
            exec(compile(code, "solution.py", "exec"), base)
        except Exception as e:
            return json.dumps({"loadError": f"{type(e).__name__}: {e}", "results": [], "output": out.getvalue()[-2000:]})
        for t in tests:
            ns = dict(base)
            try:
                exec(compile(t["code"], t["name"], "exec"), ns)
                results.append({"name": t["name"], "passed": True})
            except AssertionError as e:
                msg = str(e)
                results.append({"name": t["name"], "passed": False, "error": "AssertionError" + (": " + msg if msg else "")})
            except Exception as e:
                results.append({"name": t["name"], "passed": False, "error": f"{type(e).__name__}: {e}"})
    finally:
        sys.stdout = old_stdout
    return json.dumps({"results": results, "output": out.getvalue()[-2000:]})
`;
