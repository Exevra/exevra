---
title: When pytest skips an async test
description: Reproduce a passing pytest run with a skipped async test, then check it against a reviewed Exevra baseline.
---

An async test needs an appropriate pytest plugin. Older versions of pytest could skip an unhandled async test while the synchronous tests passed. Since pytest 8.4, an unhandled async test fails instead. Other skip conditions can still leave pytest passing with fewer tests executed.

The [pytest async example](https://github.com/Exevra/exevra/tree/main/examples/pytest-async) uses pytest 9 and `pytest-asyncio`. It deliberately skips an async test for one run with a test-specific environment variable.

## Try the example

Clone Exevra and run the example in a disposable directory. You need Python 3.10 or later, Bash, and Exevra 0.7.0 or later.

```sh
git clone https://github.com/Exevra/exevra.git
demo_dir=$(mktemp -d)
cp -R exevra/examples/pytest-async/. "$demo_dir/"
cd "$demo_dir"
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
```

With Exevra available as `exevra`, record a known-good run:

```sh
python3 -m pytest -q
exevra init --pytest
exevra check
```

Both tests should pass. Review the generated configuration and baseline before running the comparison. If you installed Exevra through npm, use `npx exevra` in place of `exevra`.

Simulate a skip for a single run:

```sh
EXEVRA_DEMO_SKIP_ASYNC=1 python3 -m pytest -q
EXEVRA_DEMO_SKIP_ASYNC=1 exevra check
```

Pytest reports one pass and one skip and exits successfully. Exevra blocks the check because the number of executions dropped. It also reports `TESTS_NEWLY_SKIPPED` as a warning under the default identity policy.

Run `exevra check` again without `EXEVRA_DEMO_SKIP_ASYNC` to restore the passing result. The variable affects only the command it precedes.

## What the check depends on

The baseline must capture the async test running successfully. If the test was already skipped when the baseline was recorded, Exevra cannot infer that it previously ran. Identity findings are warnings by default. Set `identity: enforce` for the relevant suite if newly skipped identities should block the check independently of count policies. See [identity drift](../../reference/identity-drift/) and [baselines](../baselines/).

This example simulates a skip; it does not remove a plugin, run the historical Clerk project, or reproduce its CI.
