import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from '../helpers/walk-source'

// Renovate proposes only versions that are `minimumReleaseAge` old in
// `renovate.json`, and pnpm resolves only versions that are `minimumReleaseAge`
// old in `pnpm-workspace.yaml`. When the two values are not equal, each lock
// file maintenance branch holds versions that one tool accepts and the other
// refuses. The `renovate/stability-days` check then stays pending, and Renovate
// rebases the branch and runs CI again on each push to main (#4596). Thus the
// two values must be equal.

/** The minutes in one unit of a Renovate duration. */
const unitMinutes: Record<string, number> = { minute: 1, hour: 60, day: 1440, week: 10_080 }

/** The `minimumReleaseAge` of `renovate.json`, in minutes. */
function renovateAge(): number {
	const config = JSON.parse(readFileSync(join(workspaceRoot, 'renovate.json'), 'utf8'))

	const [, count, unit = ''] =
		/^(\d+) (minute|hour|day|week)s?$/.exec(String(config.minimumReleaseAge)) ?? []

	const minutes = unitMinutes[unit]

	if (!count || minutes === undefined) {
		throw new Error(
			`renovate.json: write minimumReleaseAge as "<count> <unit>", such as "3 days", not ${JSON.stringify(config.minimumReleaseAge)}`,
		)
	}

	return Number(count) * minutes
}

/** The `minimumReleaseAge` of `pnpm-workspace.yaml`, in minutes. */
function pnpmAge(): number {
	const workspace = readFileSync(join(workspaceRoot, 'pnpm-workspace.yaml'), 'utf8')

	const match = /^minimumReleaseAge:\s*(\d+)\s*$/m.exec(workspace)

	if (!match) throw new Error('pnpm-workspace.yaml: set minimumReleaseAge to a count of minutes')

	return Number(match[1])
}

describe('the release age of new versions', () => {
	it('is the same in renovate.json and pnpm-workspace.yaml', () => {
		expect(
			pnpmAge(),
			'set minimumReleaseAge to the same age in pnpm-workspace.yaml (minutes) and renovate.json',
		).toBe(renovateAge())
	})
})
