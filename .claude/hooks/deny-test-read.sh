#!/bin/bash
set -euo pipefail

# The `seeder` agent writes seeded bugs blind: it must not read a test, so
# that no test shapes a bug. This hook stops each read of a test file.

input=$(cat)
file_path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')

case "$file_path" in
	*/__tests__/* | *.test.* | *.spec.*)
		printf 'seeder reads no test file: %s\n' "$file_path" >&2
		exit 2
		;;
esac
