import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

const script = join(workspaceRoot, '.claude/skills/review/scripts/description.mjs')
const body =
	'Keep the HTTP error.\n\n## Review\n\n- Fixed: None\n- Decided: None\n- Not verified: None'
const fix = 'Cancel the response body in `civic.ts`. Reach: Checked the race and runoff reads.'
const choice =
	'Return immediately, not after cancellation, because a slow cancel can delay the error.'

function check(input: string) {
	return spawnSync(process.execPath, [script], { input, encoding: 'utf8' })
}

describe('the pull request description', () => {
	it('accepts empty necessary parts without optional parts', () => {
		expect(check(body).status).toBe(0)
	})

	it('accepts the full form with CRLF and several fixes', () => {
		const full = body
			.replace(
				'Fixed: None',
				`Fixed:\n  - ${fix}\n  - Fix the test in \`race.test.ts\`. Reach: Both callers.\n- Rejected: Retry, because the request has a deadline.`,
			)
			.replace(
				'Decided: None',
				`Decided: ${choice}\n- Look again: Streams, because the browser can close them.`,
			)
			.replace('Not verified: None', 'Not verified: The live service, because it was offline.')
		expect(check(full.replaceAll('\n', '\r\n')).status).toBe(0)
	})

	it('accepts an operator as an alternative', () => {
		const input = body.replace(
			'Decided: None',
			'Decided: Use `+`, not `-`, because the control adds a row.',
		)

		expect(check(input).status).toBe(0)
	})

	it.each([
		['Fixed: None', `Fixed:\n  - ${fix}\n  -   in \`list.ts\`. Reach: Both views.`, 'Fixed'],
		[
			'Decided: None',
			`Decided:\n  - ${choice}\n  -   , not later, because the caller waits.`,
			'Decided',
		],
		[
			'Not verified: None',
			'Not verified:\n  - Login, because the server is down.\n  -   , because it is offline.',
			'Not verified',
		],
		['## Review', '## Notes', '## Review'],
		['Keep the HTTP error.', '', 'description'],
		['- Fixed: None', '', 'Fixed'],
		['- Decided: None', '', 'Decided'],
		['- Not verified: None', '', 'Not verified'],
		['- Fixed: None', '- Fixed: None\n- Fixed: None', 'Fixed'],
		['- Fixed: None', '- Rejected: None\n- Fixed: None', 'Fixed'],
		['Fixed: None', 'Fixed:', 'Fixed'],
		['Fixed: None', 'Fixed: Check the rows. Reach: Both views.', 'file'],
		['Fixed: None', 'Fixed: Check the rows in `list.ts`.', 'Reach'],
		['Fixed: None', 'Fixed: Check the rows in `list.ts`. Reach: .', 'Reach'],
		['Fixed: None', 'Fixed: <finding> in `<file>`. Reach: <places>.', 'Fixed'],
		['Decided: None', 'Decided: Return now because the caller waits.', 'not'],
		['Decided: None', 'Decided: Return now, not later.', 'because'],
		['Decided: None', 'Decided: Return now, not , because the caller waits.', 'not'],
		['Not verified: None', 'Not verified: Browser.', 'because'],
		[
			'- Not verified',
			'- Look again: <area or risk>, because the server can fail.\n- Not verified',
			'placeholder',
		],
		['- Decided', '- Rejected: None\n- Decided', 'Rejected'],
		['- Not verified', '- Look again: Streams.\n- Not verified', 'because'],
		['Fixed: None', `Fixed:\n  - ${fix}`, 'Fixed'],
		['Fixed: None', `Fixed: None\n  - ${fix}`, 'Fixed'],
		['Not verified: None', 'Not verified: None\n## Notes', 'line'],
	])('rejects a replacement of %s with %s', (from, to, hint) => {
		const result = check(body.replace(from, to))

		expect(result.status).toBe(1)

		expect(result.stderr).toContain(hint)
	})

	it('reports both incomplete second items with their line numbers', () => {
		const result = check(
			body
				.replace('Fixed: None', `Fixed:\n  - ${fix}\n  - Fix the test in \`race.test.ts\`.`)
				.replace('Decided: None', `Decided:\n  - ${choice}\n  - Keep the order.`),
		)

		expect(result.status).toBe(1)

		expect(result.stderr).toMatch(/line 7.*Fixed.*Reach/)

		expect(result.stderr).toMatch(/line 10.*Decided.*not/)
	})
})
