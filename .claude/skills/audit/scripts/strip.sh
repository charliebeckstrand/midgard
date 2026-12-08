#!/usr/bin/env bash
# Strips the evidence from the claims of each sweep, for a blind judge call.
#
# Usage: strip.sh <work folder> <scope id> [<scope id> ...]
#
# Reads `<work>/sweep/<id>.json` and writes `<work>/blind/<id>.json`. The
# `blind` folder holds only stripped claims, so a judge that gets its path
# cannot list a sweep file there. Then the script checks that no field outside
# the evidence holds a line reference, and fails on each claim that does.
# The `review` skill also runs it on the Important findings of a round.
set -euo pipefail

if [ "$#" -lt 2 ]; then
	echo 'Usage: strip.sh <work folder> <scope id> [<scope id> ...], such as strip.sh "$WORK" B01 B02.' >&2
	exit 2
fi

work=$1
shift
mkdir -p "$work/blind"
failed=0

for id in "$@"; do
	sweep="$work/sweep/$id.json"
	if [ ! -f "$sweep" ]; then
		echo "strip: $sweep does not exist. Run the sweep of $id first, with this output path." >&2
		failed=1
		continue
	fi

	jq '{scope, claims: [.claims[] | del(.evidence)]}' "$sweep" >"$work/blind/$id.json"

	leaks=$(jq -r '.claims[] | del(.evidence) | select(tostring | test("[A-Za-z_][A-Za-z0-9_./-]*:[0-9]|\\b[Ll]ines? [0-9]|\\bL[0-9]+\\b|\\.[a-z]+ \\([0-9]+\\)")) | .id' "$sweep")
	if [ -n "$leaks" ]; then
		for claim in $leaks; do
			echo "strip: claim $claim of $sweep holds a line reference outside its evidence. Move the reference into its evidence, and run strip.sh again." >&2
		done
		rm "$work/blind/$id.json"
		failed=1
	fi
done

exit "$failed"
