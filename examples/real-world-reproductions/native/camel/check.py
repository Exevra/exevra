"""Replay real Camel Surefire reports through Exevra. See the accompanying README."""

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parents[1] / "historical"))
from reproduce import compare

binary = str(Path(sys.argv[1]).resolve()) if len(sys.argv) > 1 else "exevra"
output = Path(tempfile.mkdtemp(prefix="camel-exevra-"))
print(output, flush=True)
baseline = here / "mllp-2020-baseline.xml"

for name, affected in (
    ("migration", "mllp-2020-after-migration.xml"),
    ("pre-fix", "mllp-2026-affected.xml"),
):
    work = output / name
    # compare invokes the shared replay helper, which expects sys.argv[1] for the binary.
    compare(work, baseline, here / affected)
    result = json.loads((work / "regression.json").read_text())
    findings = {item["code"]: item for item in result["findings"]}
    assert result["outcome"] == "blocked"
    assert findings["SUITE_DROP_EXCEEDED"]["baseExecuted"] == 15
    assert findings["SUITE_DROP_EXCEEDED"]["headExecuted"] == 8
    assert findings["TEST_IDENTITIES_CHANGED"]["missingTestCount"] == 7

# Reuse the reviewed 2020 baseline to check the 2026 corrected source.
work = output / "migration"
shutil.copyfile(here / "mllp-2026-fixed.xml", work / "input.xml")
fixed = subprocess.run([binary, "check", "--format", "json"], cwd=work, capture_output=True, text=True)
(work / "fixed.json").write_text(fixed.stdout)
assert fixed.returncode == 0, fixed.stdout + fixed.stderr
assert json.loads(fixed.stdout)["outcome"] == "passed"
print("2026 fix: passed against the 2020 baseline", flush=True)
