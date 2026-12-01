import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from '../helpers/walk-source'

// Two gates hold the "never" rules of CLAUDE.md. The PreToolUse hook
// `.claude/hooks/guard-bash.sh` stops a Bash call of Claude Code, and the
// `no-em-dash` rule of commitlint stops a commit message or a pull request
// title. Each gate fails open: when a pattern stops matching, nothing reports
// it. These cases prove each block, and each permitted command that looks like
// a blocked one.

const hook = join(workspaceRoot, '.claude', 'hooks', 'guard-bash.sh')

const commitlint = join(workspaceRoot, 'node_modules', '.bin', 'commitlint')

/** The exit code of the hook for `command`, from the main session or from a subagent. */
function guard(command: string, agentId?: string): number | null {
	const input = JSON.stringify({ tool_input: { command }, ...(agentId && { agent_id: agentId }) })

	return spawnSync('bash', [hook], { input, encoding: 'utf8' }).status
}

const BLOCKED = [
	'git commit --no-verify -m x',
	'git commit -nm x',
	'git commit -n -m x',
	'cd a && git push --no-verify',
	'LEFTHOOK=0 git push',
	'export LEFTHOOK=false; git commit -m x',
	'git push -f origin b',
	'git push --force',
	'git push -uf origin b',
	'git push origin +b',
	'git -C /x push --force',
	'git commit -m "a\nb" && git push --force',
	'echo "x" ; git push -f',
	'pnpm biome check .',
	'npx biome check --write x.ts',
	'node_modules/.bin/biome check',
	'biome lint src',
	'pnpm knip',
	'pnpm run lint',
	'pnpm -F ui check-types',
	'pnpm --filter @x/ui run check-types',
	'turbo run check-types',
	'pnpm exec turbo run lint knip',
	'cd packages/ui && pnpm check-types 2>&1 | tail',
]

const ALLOWED = [
	'git push --force-with-lease origin b',
	'git push -u origin claude/x',
	'git push --follow-tags',
	'git push -n',
	'git commit --amend --no-edit',
	'git commit -m "never use --no-verify or git push --force"',
	"git commit -m 'LEFTHOOK=0 is banned'",
	'git commit -m "say \\"--no-verify\\" here"',
	"git commit -F - <<'EOF'\nfix: x\n\nDo not run git push --force or biome check.\nEOF",
	'git commit -m "$(cat <<\'EOF\'\nfix: y\n\nknip, --no-verify, pnpm lint\nEOF\n)"',
	'git commit -m "fix: x\n\nknip now reports the export."',
	'gh pr create --title "x" --body "Summary\n\n- blocks `git commit -n` and more"',
	'pnpm check',
	'pnpm -F ui test:related src/lint.ts',
	'grep -rn biome package.json | head',
	'cat knip.json',
	'git config --get core.hooksPath',
	'turbo run test',
	'pnpm add -D knip',
]

const SUBAGENT_BLOCKED = ['pnpm check', 'git commit -m x', 'cd x && git push -u origin b']

const SUBAGENT_ALLOWED = ['git status && git diff', 'pnpm -F ui test:related src/x.ts']

describe('guard-bash.sh', () => {
	it.each(BLOCKED)('blocks %j', (command) => {
		expect(guard(command)).toBe(2)
	})

	it.each(ALLOWED)('permits %j', (command) => {
		expect(guard(command)).toBe(0)
	})

	it.each(SUBAGENT_BLOCKED)('blocks %j from a subagent', (command) => {
		expect(guard(command, 'agent-1')).toBe(2)
	})

	it.each(SUBAGENT_ALLOWED)('permits %j from a subagent', (command) => {
		expect(guard(command, 'agent-1')).toBe(0)
	})
})

/** The exit code of commitlint for `message`, with the config of the repository. */
function lint(message: string): number | null {
	return spawnSync(commitlint, [], { cwd: workspaceRoot, input: `${message}\n`, encoding: 'utf8' })
		.status
}

describe('the no-em-dash rule of commitlint', () => {
	it.each([
		['the subject', 'fix(ui): a \u2014 b'],
		['the body', 'fix(ui): a\n\nThe body \u2014 here.'],
		['the footer', 'fix(ui): a\n\nBody.\n\nRefs: #1 \u2014 x'],
	])('rejects an em dash in %s', (_, message) => {
		expect(lint(message)).not.toBe(0)
	})

	it('accepts a hyphen and an en dash', () => {
		expect(lint('fix(ui): a - b\n\nPages 1\u20132.')).toBe(0)
	})
})
