#!/usr/bin/env bash
set -euo pipefail

here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
binary=${EXEVRA_BIN:-exevra}
revision=153a4334c5092d692ac6f9af2ab7b3e043833ef4
scope=${EXEVRA_JACKSON_SCOPE:-class}
case "$scope" in
  class) config=exevra.yml; baseline_executed=8; baseline_skipped=0; changed_summary='Tests run: 7, Failures: 0, Errors: 0, Skipped: 0' ;;
  avro) config=exevra-full.yml; baseline_executed=1451; baseline_skipped=50; changed_summary='Tests run: 1335, Failures: 0, Errors: 0, Skipped: 43' ;;
  *) printf 'EXEVRA_JACKSON_SCOPE must be class or avro.\n' >&2; exit 2 ;;
esac
for tool in git mvn java python3 "$binary"; do
  command -v "$tool" >/dev/null || { printf 'Missing required tool: %s\n' "$tool" >&2; exit 2; }
done
binary=$(command -v "$binary")
case "$binary" in /*) ;; *) binary="$(pwd)/$binary" ;; esac
work=$(mktemp -d "${TMPDIR:-/tmp}/exevra-jackson-avro.XXXXXXXX")
printf 'Working directory: %s\n' "$work"
git clone --quiet --no-checkout https://github.com/FasterXML/jackson-dataformats-binary.git "$work/jackson"
cd "$work/jackson"
git checkout --quiet --detach "$revision"
git apply "$here/enable-reporting.patch"
cp "$here/$config" .exevra.yml

run_check() {
  local phase=$1 expected=$2 code=0
  shift 2
  "$binary" "$@" >"$work/$phase.log" 2>&1 || code=$?
  if [[ $code -ne $expected ]] || ! grep -Fq 'BUILD SUCCESS' "$work/$phase.log"; then
    printf '%s: expected exit %s and BUILD SUCCESS; got exit %s\n' "$phase" "$expected" "$code" >&2
    tail -n 50 "$work/$phase.log" >&2
    exit 1
  fi
}

run_check record 0 record
python3 - "$baseline_executed" "$baseline_skipped" <<'PY'
import json
import sys
with open('exevra-baseline.json', encoding='utf-8') as file:
    suites = json.load(file)['suites']
assert sum(suite['executed'] for suite in suites) == int(sys.argv[1])
assert sum(suite['skipped'] for suite in suites) == int(sys.argv[2])
assert all(len(suite.get('testIds', [])) == suite['executed'] + suite['skipped'] for suite in suites)
PY
run_check healthy 0 check
grep -Fq 'EXEVRA PASSED' "$work/healthy.log"
printf 'Healthy: %s executed, %s skipped; Exevra passed.\n' "$baseline_executed" "$baseline_skipped"

git apply "$here/remove-combination.patch"
run_check missing 1 check
for text in "$changed_summary" 'EXEVRA BLOCKED' 'SUITE_DROP_EXCEEDED' 'TEST_IDENTITIES_CHANGED' 'Apache to Jackson with Apache schema'; do
  grep -Fq "$text" "$work/missing.log" || { printf 'Missing expected output: %s\n' "$text" >&2; exit 1; }
done
if [[ $scope == class ]]; then
  grep -Fq 'testFieldIgnored()' "$work/missing.log"
  printf 'Changed: Maven ran 7 combinations and passed; Exevra blocked:\n'
  grep -F 'Apache to Jackson with Apache schema' "$work/missing.log" | tail -n 1
else
  printf 'Changed: Maven ran 1,335 tests (43 skipped) and passed; Exevra blocked.\n'
  printf 'Suite drops: %s; identity findings: %s\n' \
    "$(grep -c '^\[SUITE_DROP_EXCEEDED\]' "$work/missing.log")" \
    "$(grep -c '^\[TEST_IDENTITIES_CHANGED\].*Remediation:' "$work/missing.log")"
fi

git apply -R "$here/remove-combination.patch"
run_check restored 0 check
grep -Fq 'EXEVRA PASSED' "$work/restored.log"
printf 'Restored: Exevra passed. Logs and disposable checkout: %s\n' "$work"
