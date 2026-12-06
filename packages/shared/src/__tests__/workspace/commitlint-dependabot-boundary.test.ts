import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The `PR title` workflow runs commitlint on the title of each pull request.
// For one update, the title of a Dependabot group pull request names the
// action, the two versions, the group, and the count of directories. That title
// can be longer than `header-max-length`, and no setting in
// `.github/dependabot.yml` makes it shorter. Thus `commitlint.config.mjs`
// ignores a Dependabot group header. A conventional header keeps all the
// rules.

/** The commitlint command of the root package. */
const commitlint = join(workspaceRoot, 'node_modules', '@commitlint', 'cli', 'cli.js')

/** Runs commitlint from the repository root on `header`, and gives its exit status. */
function lint(header: string): number | null {
	return spawnSync(process.execPath, [commitlint], {
		cwd: workspaceRoot,
		encoding: 'utf8',
		input: `${header}\n`,
	}).status
}

/** The headers that Dependabot writes for the `github-actions` group. */
const dependabotHeaders = [
	// The header of #4682, at 112 characters.
	'chore: bump anthropics/claude-code-action from 1.0.283 to 1.0.290 in the github-actions group across 1 directory',
	'chore: bump the github-actions group across 2 directories with 5 updates',
]

describe('commitlint and Dependabot group headers', () => {
	it.each(dependabotHeaders)('passes %s', (header) => {
		expect(lint(header)).toBe(0)
	})

	it('keeps the length limit on a conventional header', () => {
		expect(lint(`chore: ${'a'.repeat(100)}`)).not.toBe(0)
	})

	it('keeps the rules on a header that only starts like Dependabot', () => {
		expect(
			lint(
				'chore: bump anthropics/claude-code-action from 1.0.283 to 1.0.290 in the github-actions group across 1 directory and more',
			),
		).not.toBe(0)
	})
})
