#!/bin/bash
# A PreToolUse hook on Bash. It blocks each command that a "never" rule of
# CLAUDE.md forbids. Exit code 2 stops the call, and Claude receives the rule
# and the fix on stderr.
#
# macOS runs this script with bash 3.2, where `set -u` fails on an empty array.
set -eo pipefail

input=$(cat)
command=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')
# Claude Code sets agent_id only when a subagent makes the call.
agent_id=$(printf '%s' "$input" | jq -r '.agent_id // empty')

[ -z "$command" ] && exit 0

block() {
	printf 'Blocked by %s\n' "$1" >&2
	exit 2
}

# Remove the text that a command gives as data: each heredoc body, and each
# quoted string. Thus a commit message that names a flag does not match.
code=$(printf '%s\n' "$command" | awk -v q="'" '
	BEGIN { start = "<<-?[[:space:]]*[\"" q "]?" }
	heredoc { if ($0 ~ "^[[:space:]]*" term "[[:space:]]*$") heredoc = 0; next }
	{
		print
		if (match($0, start "[A-Za-z_][A-Za-z0-9_]*")) {
			term = substr($0, RSTART, RLENGTH)
			sub(start, "", term)
			heredoc = 1
		}
	}' | sed -E "s/'[^']*'//g; s/\"([^\"\\\\]|\\\\.)*\"//g")

hooks_rule='CLAUDE.md §4.3: never bypass the hooks. If the pre-push gate is slow, run `git push` with a ten-minute timeout.'

# An exported variable turns off the hooks for each later segment, so this
# pattern applies to the full command.
if [[ $code =~ (^|[^[:alnum:]_])LEFTHOOK=(0|false)([^[:alnum:]_]|$) ]]; then
	block "$hooks_rule"
fi

# Each command that a list, a pipe, or a substitution holds is one segment.
segments=$(printf '%s\n' "$code" | awk '{ gsub(/&&|\|\||[;|&()`]|\$\(/, "\n"); print }')

while IFS= read -r segment; do
	read -ra words <<<"$segment"

	# Skip the variable assignments before the command.
	i=0
	while [ "$i" -lt "${#words[@]}" ] && [[ ${words[$i]} =~ ^[A-Za-z_][A-Za-z0-9_]*= ]]; do
		i=$((i + 1))
	done

	[ "$i" -lt "${#words[@]}" ] || continue

	tool=${words[$i]##*/}
	args=("${words[@]:$((i + 1))}")

	case "$tool" in
	git)
		# Skip the global options before the subcommand.
		j=0
		while [ "$j" -lt "${#args[@]}" ] && [[ ${args[$j]} == -* ]]; do
			case "${args[$j]}" in
			-C | -c | --git-dir | --work-tree | --namespace) j=$((j + 2)) ;;
			*) j=$((j + 1)) ;;
			esac
		done

		subcommand=${args[$j]:-}
		rest=("${args[@]:$((j + 1))}")

		for arg in "${rest[@]}"; do
			[ "$arg" = --no-verify ] && block "$hooks_rule"
		done

		case "$subcommand" in
		commit)
			for arg in "${rest[@]}"; do
				[[ $arg =~ ^-[[:alpha:]]*n ]] && block "$hooks_rule"
			done
			;;
		push)
			for arg in "${rest[@]}"; do
				if [ "$arg" = --force ] || [[ $arg =~ ^-[[:alpha:]]*f ]] || [[ $arg == +* ]]; then
					block 'CLAUDE.md §4.4: never force-push a shared branch. Merge the base branch in. `--force-with-lease` is permitted when the branch holds only your own work.'
				fi
			done
			;;
		esac

		if [ -n "$agent_id" ] && { [ "$subcommand" = commit ] || [ "$subcommand" = push ]; }; then
			block 'CLAUDE.md §3.6: a subagent does not commit or push, because the hooks run the gate, and two gates at once run out of memory. Report the change to the main session.'
		fi
		;;
	biome | knip)
		block 'CLAUDE.md §3.8: do not run Biome, check-types, or Knip alone. `pnpm check` runs them, and a hook runs Biome on each file that you edit.'
		;;
	pnpm | npx | yarn | turbo)
		# Find the script or the binary that the runner starts. `turbo run`
		# takes more than one task, so after turbo, each word is a name.
		names=()
		runner=$tool
		j=0
		while [ "$j" -lt "${#args[@]}" ]; do
			arg=${args[$j]}

			case "$arg" in
			-F | --filter | -C | --dir) j=$((j + 1)) ;;
			-*) ;;
			run | exec | dlx) ;;
			*)
				names+=("$arg")
				[ "$arg" = turbo ] && runner=turbo
				[ "$runner" = turbo ] || break
				;;
			esac

			j=$((j + 1))
		done

		for name in "${names[@]}"; do
			case "$name" in
			biome | knip | lint | lint:fix | check-types)
				block 'CLAUDE.md §3.8: do not run Biome, check-types, or Knip alone. `pnpm check` runs them, and a hook runs Biome on each file that you edit.'
				;;
			check)
				[ -n "$agent_id" ] && [ "$runner" = pnpm ] &&
					block 'CLAUDE.md §3.6: a subagent does not run `pnpm check`, because two gates at once run out of memory. Report the change to the main session.'
				;;
			esac
		done
		;;
	esac
done <<<"$segments"

exit 0
