import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The `Claude review` workflow gives the secrets of the repository to Claude
// while Claude reads the text of a pull request. A bot pull request carries
// text from upstream, such as release notes, so each path of the job skips it.
// Claude Code also removes the secrets from the environment of each command
// that it starts. An `issue_comment` run reads the workflow file from `main`,
// so no run of a pull request examines these rules before they merge.

const workflow = readFileSync(join(workspaceRoot, '.github/workflows/claude-review.yml'), 'utf8')

/** The branches of the `if` of the job, one for each event. */
const branches = (workflow.match(/^ {4}if: >-\n((?: {6}.*\n)+)/m)?.[1] ?? '').split('||')

describe('the Claude review workflow', () => {
	// An `issue_comment` event holds the pull request as `issue`.
	it.each([
		['pull_request', 'pull_request'],
		['issue_comment', 'issue'],
	])('skips a bot pull request on the %s path', (event, author) => {
		const branch = branches.find((text) => text.includes(`github.event_name == '${event}'`))

		expect(branch).toContain(`github.event.${author}.user.type != 'Bot'`)
	})

	it('scrubs the secrets from each command of Claude Code', () => {
		expect(workflow).toMatch(/^ {4}env:\n(?: {6}.*\n)*? {6}CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: '1'$/m)
	})
})
