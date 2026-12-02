#!/usr/bin/env bash
# Runs the test suites, the same way locally and in CI:
#   --lint       static checks: typecheck (every package) and eslint
#   --unit       the shared domain's and the server's tests (Vitest projects
#                domain and server)
#   --web        the web app's tests (Vitest project web)
#   --e2e        the browser suite: Playwright (`pnpm smoke`, config in
#                smoke-tests/), skipped while smoke-tests/ doesn't exist
#   --coverage   the unit and web tests in one run with coverage, failing
#                below the thresholds in vitest.config.ts (implies --unit
#                --web; report in coverage/)
#   --all        every suite above but --coverage
#   --ci         what CI runs: every suite, unit and web with coverage,
#                failing end-to-end tests retried twice
#   --mutation   mutation testing (StrykerJS, stryker.config.mjs) of the
#                shared domain and the server's domain layer, failing below
#                its break threshold; incremental, so only mutants in code or
#                tests changed since the last run (reports/, gitignored) rerun
#                (report in reports/mutation/). Slow: not part of --all/--ci
#
# Usage: scripts/run-tests.sh <suite flag>...
#
# At least one suite flag is required; they combine (e.g. `--lint --unit`).
# Tools (node, pnpm) must be installed and are checked before anything runs;
# what the repo can produce itself (node_modules, the Playwright browser) is
# installed when missing or stale, so a fresh worktree runs as is. It first
# prints what will run and how. Each phase's output goes to a log, not the
# terminal: a progress line while it runs, its time and tests after, and when
# it fails just the failing tests (the logs are kept, their directory printed).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ALL_SUITES=(lint unit web e2e)

usage() {
  sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'
}

CI_MODE=false
COVERAGE=false
MUTATION=false
REQUESTED=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --lint | --unit | --web | --e2e) REQUESTED+=("${1#--}") ;;
    --coverage)
      COVERAGE=true
      REQUESTED+=(unit web)
      ;;
    --all) REQUESTED+=("${ALL_SUITES[@]}") ;;
    --mutation) MUTATION=true ;;
    --ci)
      CI_MODE=true
      COVERAGE=true
      REQUESTED+=("${ALL_SUITES[@]}")
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "unknown argument: $1 (see --help)" >&2
      exit 1
      ;;
  esac
  shift
done

if [[ ${#REQUESTED[@]} -eq 0 && "$MUTATION" == false ]]; then
  echo "no suite selected: pass --all, --ci, --coverage, --mutation or one or" >&2
  echo "more of --lint, --unit, --web, --e2e (see --help)" >&2
  exit 1
fi

# Only --ci sets CI, whatever the caller's shell has (Playwright and Vitest
# change their behaviour under it).
if [[ "$CI_MODE" == true ]]; then
  export CI=true
else
  unset CI
fi
# React only ships `act` in its development build.
unset NODE_ENV

step() {
  echo
  echo "==> $*"
}

LOG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/chessbook-tests.XXXXXX")"
SCRIPT_START=$(date +%s)
INTERACTIVE=false
if [[ -t 1 ]]; then
  INTERACTIVE=true
fi

SUITE=""
PHASE_NAME=""
PHASE_KIND=""
PHASE_LOG=""
PHASE_START=0
TICKER_PID=""
SHIM_DIR=""

# `run_phase <name> <kind> <command>...`: runs the command with its output in
# the phase's log. The kind (vitest, playwright, plain) says how to show its
# progress and pick out its tests. A failing command exits the script, whose
# EXIT trap reports the phase still open as the failed one.
run_phase() {
  PHASE_NAME="$1"
  PHASE_KIND="$2"
  shift 2
  PHASE_LOG="$LOG_DIR/$(tr -cs 'A-Za-z0-9' '-' <<<"$SUITE $PHASE_NAME" | sed 's/-$//').log"
  PHASE_START=$(date +%s)
  if [[ "$INTERACTIVE" == true ]]; then
    ticker &
    TICKER_PID=$!
  else
    echo "  … $PHASE_NAME"
  fi
  "$@" >"$PHASE_LOG" 2>&1
  stop_ticker
  phase_line "✓" "$(phase_tests)"
  PHASE_NAME=""
}

phase_fail_open() {
  if [[ -z "$PHASE_NAME" ]]; then
    return
  fi
  stop_ticker
  phase_line "✗" "FAILED"
  print_failures
  echo "    full output: $PHASE_LOG"
  PHASE_NAME=""
}

phase_line() {
  local mark="$1" detail="$2"
  if [[ "$INTERACTIVE" == true ]]; then
    case "$mark" in
      ✓) mark=$'\033[32m✓\033[0m' ;;
      ✗) mark=$'\033[31m✗\033[0m' ;;
    esac
  fi
  printf '  %s %-24s %7s  %s\n' "$mark" "$PHASE_NAME" "$(duration $(($(date +%s) - PHASE_START)))" "$detail"
}

ticker() {
  set +e
  local frames=(⠋ ⠙ ⠹ ⠸ ⠼ ⠴ ⠦ ⠧ ⠇ ⠏) i=0
  while true; do
    printf '\r\033[K  %s %-24s %7s  %s' "${frames[i++ % 10]}" "$PHASE_NAME" \
      "$(duration $(($(date +%s) - PHASE_START)))" "$(phase_progress)"
    sleep 0.5
  done
}

stop_ticker() {
  if [[ -n "$TICKER_PID" ]]; then
    kill "$TICKER_PID" 2>/dev/null || true
    wait "$TICKER_PID" 2>/dev/null || true
    TICKER_PID=""
    printf '\r\033[K'
  fi
}

strip_colors() {
  sed $'s/\x1b\\[[0-9;]*[A-Za-z]//g' "$@"
}

phase_progress() {
  case "$PHASE_KIND" in
    vitest)
      strip_colors "$PHASE_LOG" | awk '/^ *[✓❯×↓] .*\([0-9]+ tests?/ {
          match($0, /\([0-9]+ tests?/); n += substr($0, RSTART + 1, RLENGTH - 1) + 0
        }
        END { if (n) printf "%d tests", n }'
      ;;
    playwright)
      strip_colors "$PHASE_LOG" | awk '
        /Running [0-9]+ tests? using/ { total += $2 }
        /^ +[✓✘-] +[0-9]+ / { done++ }
        END { if (total) printf "%d/%d tests", done, total }'
      ;;
    stryker)
      strip_colors "$PHASE_LOG" | sed -nE 's/.*Mutation testing +([0-9]+%).* ([0-9]+\/[0-9]+) tested \(([0-9]+) survived.*/\2 mutants (\1), \3 survived/p' | tail -1
      ;;
  esac
}

phase_tests() {
  case "$PHASE_KIND" in
    vitest) count_vitest ;;
    playwright) count_playwright ;;
    stryker) mutation_score ;;
  esac
}

# "462 passed", from Vitest's closing "Tests  462 passed (462)", plus the
# line coverage when the run measured it.
count_vitest() {
  local tests lines
  tests=$(strip_colors "$PHASE_LOG" | sed -nE 's/^ *Tests +(.*) \([0-9]+\) *$/\1/p' | tail -1)
  lines=$(strip_colors "$PHASE_LOG" | sed -nE 's/^Lines +: ([0-9.]+%).*/\1/p' | tail -1)
  echo "$tests${lines:+, $lines lines covered}"
}

# Playwright's closing counts ("6 passed (40s)", "1 flaky", ...) added up.
count_playwright() {
  strip_colors "$PHASE_LOG" | awk '/^ +[0-9]+ (passed|failed|flaky|skipped|did not run)/ {
      n = $1; $1 = ""; sub(/^ /, ""); sub(/ \(.*\)$/, ""); count[$0] += n
      if (!($0 in seen)) { seen[$0] = 1; order[++kinds] = $0 }
    }
    END { for (i = 1; i <= kinds; i++) printf "%s%d %s", (i > 1 ? ", " : ""), count[order[i]], order[i] }'
}

# "mutation score 71.23% (break 70)", from Stryker's closing line.
mutation_score() {
  strip_colors "$PHASE_LOG" | sed -nE 's/.*Final mutation score of ([0-9.]+) .*threshold ([0-9.]+).*/mutation score \1% (break \2)/p' | tail -1
}

# The failed phase's failing tests, each with its error's first line; when
# none can be picked out (typecheck, lint, coverage thresholds...), the log's
# tail.
print_failures() {
  local failures=""
  case "$PHASE_KIND" in
    vitest)
      failures=$(strip_colors "$PHASE_LOG" | awk '
        /^ *FAIL / { sub(/^ *FAIL +/, ""); print "    ✗ " $0; want = 1; next }
        want && NF && !/⎯/ { sub(/^ +/, ""); print "        " $0; want = 0 }
        /ERROR: Coverage for/ { sub(/^ +/, ""); print "    ✗ " $0 }')
      ;;
    playwright)
      failures=$(strip_colors "$PHASE_LOG" | awk '
        /^ +[0-9]+\) \[/ { sub(/^ +[0-9]+\) /, ""); sub(/ *─+ *$/, ""); print "    ✗ " $0; want = 1; next }
        want && /Error/ { sub(/^ +/, ""); print "        " $0; want = 0 }')
      ;;
    stryker) failures=$(mutation_failures) ;;
  esac
  if [[ -n "$failures" ]]; then
    echo "$failures"
  else
    strip_colors "$PHASE_LOG" | tail -40 | sed 's/^/    /'
  fi
}

# Below the break threshold: the score, the surviving and uncovered mutants
# per file (worst first) and where the report is; otherwise (Stryker itself
# failed) nothing, so the log's tail is shown.
mutation_failures() {
  local score
  score=$(strip_colors "$PHASE_LOG" | sed -nE 's/.*Final mutation score (of )?([0-9.]+) under breaking threshold ([0-9.]+).*/mutation score \2% is below the break threshold \3%/p' | tail -1)
  if [[ -z "$score" ]]; then
    return
  fi
  echo "    ✗ $score; surviving + uncovered mutants per file:"
  strip_colors "$PHASE_LOG" | awk '
      /^\[(Survived|NoCoverage)\] / { want = 1; next }
      want { sub(/:[0-9]+:[0-9]+$/, ""); n[$0]++; want = 0 }
      END { for (f in n) printf "%6d  %s\n", n[f], f }' | sort -rn | head -20 | sed 's/^/    /'
  echo "    report: $REPO_ROOT/reports/mutation/index.html"
}

duration() {
  local seconds="$1"
  if ((seconds < 60)); then
    echo "${seconds}s"
  else
    printf '%dm%02ds\n' $((seconds / 60)) $((seconds % 60))
  fi
}

finish() {
  local exit_code=$?
  phase_fail_open
  if [[ -n "$SHIM_DIR" ]]; then
    rm -rf "$SHIM_DIR"
  fi
  local total
  total=$(duration $(($(date +%s) - SCRIPT_START)))
  if [[ $exit_code -eq 0 ]]; then
    rm -rf "$LOG_DIR"
    step "all selected suites passed ($total)"
  elif [[ -z "$(ls -A "$LOG_DIR")" ]]; then
    rm -rf "$LOG_DIR"
  else
    step "failed (exit $exit_code, $total); logs in $LOG_DIR"
  fi
  exit $exit_code
}
trap finish EXIT

selected() {
  [[ " ${REQUESTED[*]} " == *" $1 "* ]]
}

# Without pnpm on PATH, corepack's (it comes with node) stands in, through a
# shim on PATH so the package scripts calling pnpm find it too.
check_dependencies() {
  local missing=()
  if ! command -v node >/dev/null; then
    missing+=("node not found on PATH")
  fi
  if ! command -v pnpm >/dev/null; then
    if command -v corepack >/dev/null; then
      SHIM_DIR="$(mktemp -d "${TMPDIR:-/tmp}/chessbook-pnpm.XXXXXX")"
      printf '#!/bin/sh\nexec corepack pnpm "$@"\n' >"$SHIM_DIR/pnpm"
      chmod +x "$SHIM_DIR/pnpm"
      export PATH="$SHIM_DIR:$PATH"
    else
      missing+=("pnpm not found on PATH, nor corepack to run it")
    fi
  fi
  if [[ ${#missing[@]} -gt 0 ]]; then
    step "missing dependencies"
    printf '  ✗ %s\n' "${missing[@]}"
    exit 1
  fi
}

# node_modules needs (re)installing when missing or older than the lockfile
# (pnpm writes node_modules/.pnpm/lock.yaml on every install).
node_modules_stale() {
  local installed="$REPO_ROOT/node_modules/.pnpm/lock.yaml"
  [[ ! -f "$installed" || "$REPO_ROOT/pnpm-lock.yaml" -nt "$installed" ]]
}

E2E_SKIPPED_BECAUSE=""
if [[ ! -d "$REPO_ROOT/smoke-tests" ]]; then
  E2E_SKIPPED_BECAUSE="no smoke-tests/"
fi

prepare() {
  local install=false browsers=false
  if node_modules_stale; then
    install=true
  fi
  if selected e2e && [[ -z "$E2E_SKIPPED_BECAUSE" ]]; then
    browsers=true
  fi
  if [[ "$install" == false && "$browsers" == false ]]; then
    return
  fi
  step "setup"
  SUITE="setup"
  if [[ "$install" == true ]]; then
    run_phase "dependencies" plain pnpm install --frozen-lockfile
  fi
  if [[ "$browsers" == true ]]; then
    # A no-op when chromium is already installed (shared by every checkout);
    # CI also installs its system libraries.
    local deps=()
    if [[ "$CI_MODE" == true ]]; then
      deps=(--with-deps)
    fi
    run_phase "Playwright chromium" plain pnpm exec playwright install ${deps[@]+"${deps[@]}"} chromium
  fi
  SUITE=""
}

print_plan() {
  local run=() skipped=() suite
  for suite in "${ALL_SUITES[@]}"; do
    if selected "$suite"; then run+=("$suite"); else skipped+=("$suite"); fi
  done
  step "plan"
  printf '  %-10s %s\n' "suites" "${run[*]}${skipped[*]:+ (skipped: ${skipped[*]})}"
  if [[ "$COVERAGE" == true ]]; then
    printf '  %-10s %s\n' "coverage" "on: unit and web in one run, thresholds enforced"
  else
    printf '  %-10s %s\n' "coverage" "off (--coverage)"
  fi
  if [[ "$CI_MODE" == true ]]; then
    printf '  %-10s %s\n' "CI mode" "on: failing e2e tests retried twice"
  else
    printf '  %-10s %s\n' "CI mode" "off (--ci: every suite, coverage, e2e retries)"
  fi
  if [[ "$MUTATION" == true ]]; then
    printf '  %-10s %s\n' "mutation" "on: shared + server domain, incremental, break threshold enforced"
  else
    printf '  %-10s %s\n' "mutation" "off (--mutation)"
  fi
  if selected e2e && [[ -n "$E2E_SKIPPED_BECAUSE" ]]; then
    printf '  %-10s %s\n' "e2e" "skipped: $E2E_SKIPPED_BECAUSE"
  fi
}

# Vitest's default reporter lists each test file as it finishes (the one it
# picks under an agent or CI only the failing ones), which the progress line
# counts.
vitest_run() {
  pnpm exec vitest run --reporter=default "$@"
}

run_lint() {
  step "lint"
  run_phase "typecheck" plain pnpm typecheck
  run_phase "eslint" plain pnpm lint
}

run_unit() {
  step "unit tests"
  run_phase "domain + server" vitest vitest_run --project domain --project server
}

run_web() {
  step "web tests"
  run_phase "web" vitest vitest_run --project web
}

# Thresholds are checked over every project together, so unit and web share
# one run.
run_coverage() {
  step "unit + web tests with coverage"
  run_phase "domain + server + web" vitest vitest_run --coverage
}

run_mutation() {
  step "mutation testing"
  run_phase "domain + server domain" stryker pnpm exec stryker run
}

run_e2e() {
  step "end-to-end"
  if [[ -n "$E2E_SKIPPED_BECAUSE" ]]; then
    echo "  - skipped: $E2E_SKIPPED_BECAUSE"
    return
  fi
  local retries=()
  if [[ "$CI_MODE" == true ]]; then
    retries=(--retries=2)
  fi
  run_phase "smoke" playwright pnpm smoke ${retries[@]+"${retries[@]}"}
}

cd "$REPO_ROOT"
check_dependencies
print_plan
prepare
for suite in "${ALL_SUITES[@]}"; do
  if ! selected "$suite"; then
    continue
  fi
  SUITE="$suite"
  case "$suite" in
    lint) run_lint ;;
    unit) if [[ "$COVERAGE" == true ]]; then run_coverage; else run_unit; fi ;;
    web) if [[ "$COVERAGE" == false ]]; then run_web; fi ;;
    e2e) run_e2e ;;
  esac
done
if [[ "$MUTATION" == true ]]; then
  SUITE="mutation"
  run_mutation
fi
