# A passing pytest run with a skipped async test

This small example uses pytest 9.0.3 and pytest-asyncio 1.3.0. An environment variable deliberately skips the async test for one run. The synchronous test still passes, so pytest exits successfully despite the skipped test.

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

Now simulate a skipped async test for one invocation:

```sh
EXEVRA_DEMO_SKIP_ASYNC=1 python3 -m pytest -q
EXEVRA_DEMO_SKIP_ASYNC=1 exevra check
```

Pytest reports one pass and one skip and exits successfully. Exevra compares the new JUnit report with the healthy baseline and blocks the run because the execution count dropped. It also reports `TESTS_NEWLY_SKIPPED` as an identity warning under the default policy.

Run `exevra check` again without `EXEVRA_DEMO_SKIP_ASYNC` to verify that both tests pass and the check recovers. This explicitly simulated skip does not remove a plugin, run the historical Clerk project, or reproduce its CI. In pytest 8.4 and later, unhandled async tests fail instead of being skipped when no plugin handles them.
