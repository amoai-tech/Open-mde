#!/usr/bin/env bash
# Exercise the exact checked-in workflow script with local command stubs.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

git() {
    case "$1" in
        fetch)
            echo fetch >> "$RUNNER_TEMP/calls"
            if [[ "$MODE" == fetch-always ]]; then return 1; fi
            if [[ "$MODE" == fetch-once ]] && [[ "$(grep -c '^fetch$' "$RUNNER_TEMP/calls")" == 1 ]]; then return 1; fi
            ;;
        rev-parse)
            if [[ "$2" == --show-toplevel ]]; then pwd -P
            elif [[ "$MODE" == local-moving ]]; then
                echo local >> "$RUNNER_TEMP/calls"
                if (( $(grep -c '^local$' "$RUNNER_TEMP/calls") % 2 == 0 )); then echo changed; else echo stable; fi
            else echo stable; fi
            ;;
        ls-remote)
            echo remote >> "$RUNNER_TEMP/calls"
            if [[ "$MODE" == remote-always ]]; then return 1; fi
            if [[ "$MODE" == remote-once ]] && [[ "$(grep -c '^remote$' "$RUNNER_TEMP/calls")" == 1 ]]; then return 1; fi
            if [[ "$MODE" == moving ]]; then echo changed; else echo stable; fi
            ;;
        *) return 99 ;;
    esac
}
node() {
    if [[ "$MODE" == invalid ]]; then return 1; fi
    local root
    root=$(pwd -P)
    case "$1" in
        "$root/tools/tasks-md/node_modules/@tasks-md/cli/dist/cli.js")
            case "$2" in
                render|doctor) [[ "$#" == 2 ]] || return 98 ;;
                list) [[ "$#" == 3 && "$3" == --json ]] || return 98; echo '[]' ;;
                *) return 98 ;;
            esac
            ;;
        "$root/tools/tasks-md/node_modules/@tasks-md/lint/dist/cli.js")
            [[ "$#" == 2 && "$2" == "$RUNNER_TEMP/TASKS.md" ]] || return 98
            ;;
        *) return 98 ;;
    esac
}

python3() {
    [[ "$#" == 3 && "$1" == scripts/mde-progress.py && "$2" == --queue-json && "$3" == "$RUNNER_TEMP/queue.json" ]] || return 98
    if [[ "$MODE" == invalid-projection ]]; then return 1; fi
    echo report
}

check_case() (
    mode=$1
    expected=$2
    attempts=$3
    temp=$(mktemp -d /tmp/mde-snapshot-test.XXXXXX)
    trap 'rm -rf -- "$temp"' EXIT
    export MODE="$mode" RUNNER_TEMP="$temp" GITHUB_STEP_SUMMARY="$temp/summary"
    # A separate Bash invocation preserves errexit (unlike testing a sourced
    # script directly inside an if condition). Only static local code is run.
    export -f git node python3
    status=0
    /bin/bash scripts/mde-tasks-snapshot.sh > "$temp/output" 2>&1 || status=$?
    if [[ "$expected" == success ]]; then
        [[ "$status" == 0 && -f "$GITHUB_STEP_SUMMARY" ]]
        grep -q report "$GITHUB_STEP_SUMMARY"
    else
        [[ "$status" != 0 && ! -e "$GITHUB_STEP_SUMMARY" ]]
    fi
    [[ "$(grep -c '^fetch$' "$temp/calls")" == "$attempts" ]]
    printf 'PASS: %s\n' "$mode"
)

check_case fetch-once success 2
check_case remote-once success 2
check_case fetch-always failure 3
check_case remote-always failure 3
check_case moving failure 3
check_case local-moving failure 3
check_case invalid failure 1
check_case invalid-projection failure 1

check_missing_environment() (
    temp=$(mktemp -d /tmp/mde-snapshot-test.XXXXXX)
    trap 'rm -rf -- "$temp"' EXIT
    export -f git node python3
    unset RUNNER_TEMP GITHUB_STEP_SUMMARY
    status=0
    /bin/bash scripts/mde-tasks-snapshot.sh > "$temp/output" 2>&1 || status=$?
    [[ "$status" == 2 ]]
    grep -q 'RUNNER_TEMP must point' "$temp/output"
    status=0
    RUNNER_TEMP="$temp" /bin/bash scripts/mde-tasks-snapshot.sh > "$temp/output" 2>&1 || status=$?
    [[ "$status" == 2 && ! -e "$temp/calls" ]]
    grep -q 'GITHUB_STEP_SUMMARY must name' "$temp/output"
    printf 'PASS: missing environment fails before fetching\n'
)
check_missing_environment
