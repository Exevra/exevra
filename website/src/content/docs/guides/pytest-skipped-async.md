---
title: When pytest skips an async test
description: Reproduce a passing pytest run with a skipped async test, then check it against a reviewed Exevra baseline.
---

An async test needs an appropriate pytest plugin. In pytest 8.3.3, if no plugin handles the test, pytest can skip it with warnings and still exit successfully. The synchronous tests can continue to pass.

The [pytest async example](https://github.com/Exevra/exevra/tree/main/examples/pytest-async) demonstrates this with a pinned pytest version and `pytest-asyncio`. It disables the plugin for one run to simulate an environment where the plugin is missing.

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

Disable the plugin for a single run:

```sh
PYTEST_ADDOPTS="-p no:asyncio" python3 -m pytest -q
PYTEST_ADDOPTS="-p no:asyncio" exevra check
```

Pytest reports one pass and one skip, emits warnings, and exits successfully. Exevra blocks the check because the number of executions dropped. It also reports `TESTS_NEWLY_SKIPPED` as a warning under the default identity policy.

Run `exevra check` again without `PYTEST_ADDOPTS` to restore the passing result. The option affects only the command it precedes.

## What the check depends on

The baseline must capture the async test running successfully. If the plugin was already missing when the baseline was recorded, Exevra cannot infer that the skipped test previously ran. Identity findings are warnings by default. Set `identity: enforce` for the relevant suite if newly skipped identities should block the check independently of count policies. See [identity drift](../../reference/identity-drift/) and [baselines](../baselines/).

This example simulates a missing plugin. It does not run the historical Clerk project or reproduce its CI.
