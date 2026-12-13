# A passing pytest run with a skipped async test

This small example uses pytest 8.3.3 and pytest-asyncio 0.24.0. It simulates a missing async plugin by disabling it for a single run. The synchronous test keeps passing while pytest skips the async test and exits successfully, with warnings.

You need Python 3.10 or later, Bash, and Exevra 0.7.0 or later. Run this in a disposable copy of the example directory, since initialization writes a configuration and baseline.

```sh
demo_dir=$(mktemp -d)
cp -R examples/pytest-async/. "$demo_dir/"
cd "$demo_dir"
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
```

Run the tests and record a baseline while both pass:

```sh
python3 -m pytest -q
exevra init --pytest
exevra check
```

Review the two passing tests and the generated `.exevra.yml` and `.exevra/baseline.json`. To use an npm installation, replace `exevra` with `npx exevra`.

Now disable the plugin for one invocation:

```sh
PYTEST_ADDOPTS="-p no:asyncio" python3 -m pytest -q
PYTEST_ADDOPTS="-p no:asyncio" exevra check
```

Pytest reports one pass and one skip, prints warnings, and exits successfully. Exevra compares the new JUnit report with the healthy baseline and blocks the run because the execution count dropped. It also reports `TESTS_NEWLY_SKIPPED` as an identity warning under the default policy.

Run `exevra check` again without `PYTEST_ADDOPTS` to verify that both tests pass and the check recovers. This example simulates plugin removal. It does not run the historical Clerk project or reproduce its CI.
