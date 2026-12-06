#!/usr/bin/env bash
# Lists each open audit record once, with the newest branch that holds it.
#
# Usage: digest.sh <record folder> [<record folder> ...]
#
# The records live on unmerged branches, and old branches keep stale copies.
# A record is a `*-AUDIT.md` file, which also matches the older
# `*-BUG-AUDIT.md` name. The script skips a record that `main` held and then
# deleted, and a record with no `◯ OPEN` row. Each line of the output is the
# date of the newest commit, the path, and the branch. Read a record with
# `git show <branch>:<path>`.
set -euo pipefail

if [ "$#" -eq 0 ]; then
	echo 'Usage: digest.sh <record folder> [<record folder> ...], such as packages/ui/docs/audits.' >&2
	exit 2
fi

git fetch -q --prune origin '+refs/heads/*:refs/remotes/origin/*'

for b in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin/); do
	for f in $(git ls-tree -r --name-only "$b" -- "$@" | grep -E -- '-AUDIT\.md$' || true); do
		[ -n "$(git log -1 --diff-filter=D --format=%h origin/main -- "$f")" ] && continue
		# grep -c reads the whole blob, so git show never dies of SIGPIPE under pipefail.
		if git show "$b:$f" | grep -c '| ◯ OPEN' >/dev/null; then
			echo "$(git log -1 --format='%ct %cI' "$b" -- "$f") $f $b"
		fi
	done
done | sort -rn | awk '!seen[$3]++ { print $2, $3, $4 }'
