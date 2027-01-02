#!/bin/sh
# Fails when a domain package has less than the target statement coverage,
# counting what the feature tests exercise.
set -eu
cd "$(dirname "$0")/.."

target=80
packages="accounts aiscript aiusage aiwork assets audit deadlines demo dictation invitations kanban maestros meetings observability onboarding photos portfolio projects prompts rehearsal security systemmail workspaces"

profile=$(mktemp)
trap 'rm -f "$profile"' EXIT

coverpkg=""
for package in $packages; do
    coverpkg="${coverpkg:+$coverpkg,}app/$package"
done
go test -count=1 -coverpkg="$coverpkg" -coverprofile="$profile" ./... >/dev/null

# A block appears once per test binary, and counts if any of them ran it.
awk -v target="$target" -v packages="$packages" '
    NR > 1 {
        statements[$1] = $2
        if ($3 > 0) covered[$1] = 1
    }
    END {
        for (block in statements) {
            split(block, parts, "/")
            total[parts[2]] += statements[block]
            if (block in covered) ran[parts[2]] += statements[block]
        }
        count = split(packages, names, " ")
        for (i = 1; i <= count; i++) {
            name = names[i]
            percent = total[name] ? 100 * ran[name] / total[name] : 0
            printf "%-14s %5.1f%%\n", name, percent
            if (percent < target) failed = 1
        }
        if (failed) {
            printf "a domain package is below %d%%\n", target
            exit 1
        }
    }
' "$profile"
