import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// Renovate proposes only versions that are `minimumReleaseAge` old in
// `renovate.json`, and pnpm resolves only versions that are `minimumReleaseAge`
// old in `pnpm-workspace.yaml`. The two values are one supply-chain policy, so
// they must be equal. When the age of Renovate is shorter, Renovate can propose
// a version that pnpm refuses, and the install of its branch stops.
//
// A lock file refresh has no release timestamps, and Renovate holds an update
// with no timestamp. Thus `renovate.json` turns the age of Renovate off for
// lock file maintenance, and the age of pnpm is the only check there. With the
// age of Renovate, the `renovate/stability-days` check stayed pending, and the
// branch did not merge.

/** The minutes in one unit of a Renovate duration. */
const unitMinutes: Record<string, number> = { minute: 1, hour: 60, day: 1440, week: 10_080 }

/** The parsed `renovate.json`. */
function renovateConfig(): {
	minimumReleaseAge?: unknown
	lockFileMaintenance?: { minimumReleaseAge?: unknown }
} {
	return JSON.parse(readFileSync(join(workspaceRoot, 'renovate.json'), 'utf8'))
}

/** The `minimumReleaseAge` of `renovate.json`, in minutes. */
function renovateAge(): number {
	const config = renovateConfig()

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

	it('is off for lock file maintenance in renovate.json', () => {
		expect(
			renovateConfig().lockFileMaintenance?.minimumReleaseAge,
			'set lockFileMaintenance.minimumReleaseAge to null in renovate.json',
		).toBeNull()
	})
})
