import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The `Claude review` and `Seed` workflows give the secrets of the repository
// to Claude while Claude reads the text of a pull request. A bot pull request
// carries text from upstream, such as release notes, so each path of each job
// skips it. An `issue_comment` run reads the workflow file from `main`, so no
// run of a pull request examines the skip on that path before it merges.

/** The branches of the `if` of the job of `file`, one for each event. */
function branches(file: string): string[] {
	const workflow = readFileSync(join(workspaceRoot, '.github/workflows', file), 'utf8')

	return (workflow.match(/^ {4}if: >-\n((?: {6}.*\n)+)/m)?.[1] ?? '').split('||')
}

describe.each(['claude-review.yml', 'seed.yml'])('the job of %s', (file) => {
	// An `issue_comment` event holds the pull request as `issue`.
	it.each([
		['pull_request', 'pull_request'],
		['issue_comment', 'issue'],
	])('skips a bot pull request on the %s path', (event, author) => {
		const branch = branches(file).find((text) => text.includes(`github.event_name == '${event}'`))

		expect(branch).toContain(`github.event.${author}.user.type != 'Bot'`)
	})
})
