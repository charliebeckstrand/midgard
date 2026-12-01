import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { assertionBreaks, cadenceBreaks } from 'ui/scripts/source/cadence'
import { startTypeScript } from 'ui/scripts/source/ts-server'
import { packageFiles } from 'ui/scripts/source/walk'
import { afterAll, describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, RULE_DOCUMENTS, workspaceKey, workspaceRoot } from './roots'

// The cadence readers of ui measure the rules of STE.md that a reader can
// count (`scripts/source/cadence.ts` in ui gives them). CLAUDE.md once asked for
// a check by hand before each commit, but no tool made the check, and Biome
// does not read Markdown. This test reads the rule documents, and the test
// files of the apps, of `auth`, and of `shared`. A break fails the run.

const TEST_FILE = /\.test(?:-d)?\.tsx?$/

const server = startTypeScript(join(workspaceRoot, 'packages', 'shared'))

afterAll(() => server.close())

describe('cadence boundary', () => {
	it('the rule documents keep the cadence (STE.md cadence rules 1, 3, 4, 7)', () => {
		const violations = RULE_DOCUMENTS.flatMap((file) =>
			cadenceBreaks(file, readFileSync(join(workspaceRoot, file), 'utf8')),
		)

		expect(violations, `cadence break in a rule document:\n${violations.join('\n')}`).toEqual([])
	})

	it('each test file puts a blank line between two assertions (STE.md cadence rule 1)', () => {
		const files = CONSUMER_ROOTS.flatMap((root) =>
			packageFiles(root, (file) => TEST_FILE.test(file)),
		)

		expect(files.length).toBeGreaterThan(10)

		const violations = [...server.parse(files)].flatMap(([file, source]) =>
			assertionBreaks(workspaceKey(file), source),
		)

		expect(violations, `cadence break in a test file:\n${violations.join('\n')}`).toEqual([])
	})
})
