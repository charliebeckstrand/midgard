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
//
// A section of CONVENTIONS can span more than one rule file, such as
// `03-components.md` and `03-components-ui.md`. Each such file runs its clauses
// in order, and the files of a section together run N.1, N.2, N.3 with no gap.

const TEST_FILE = /\.test(?:-d)?\.tsx?$/

const CONVENTIONS_FILE = /^\.claude\/rules\/conventions\/(\d+)-[^/]+\.md$/

const CLAUSE = /^(\d+)\.(\d+) /gm

/** The gaps and the repeats in the clause numbers of each CONVENTIONS section, over all its files. */
function sectionGaps(): string[] {
	const sections = new Map<number, number[]>()

	for (const file of RULE_DOCUMENTS) {
		const section = CONVENTIONS_FILE.exec(file)?.[1]

		if (section === undefined) continue

		const clauses = sections.get(Number(section)) ?? []

		for (const match of readFileSync(join(workspaceRoot, file), 'utf8').matchAll(CLAUSE)) {
			clauses.push(Number(match[2]))
		}

		sections.set(Number(section), clauses)
	}

	return [...sections].flatMap(([section, clauses]) =>
		clauses
			.sort((a, b) => a - b)
			.flatMap((clause, index) =>
				clause === index + 1
					? []
					: [`§${section}: clause ${section}.${index + 1} is missing or repeated`],
			)
			.slice(0, 1),
	)
}

const server = startTypeScript(join(workspaceRoot, 'packages', 'shared'))

afterAll(() => server.close())

describe('cadence boundary', () => {
	it('the rule documents keep the cadence (STE.md cadence rules 1, 3, 4, 7)', () => {
		const violations = RULE_DOCUMENTS.flatMap((file) =>
			cadenceBreaks(file, readFileSync(join(workspaceRoot, file), 'utf8'), {
				contiguous: !CONVENTIONS_FILE.test(file),
			}),
		)

		expect(violations, `cadence break in a rule document:\n${violations.join('\n')}`).toEqual([])
	})

	it('the files of each CONVENTIONS section number its clauses with no gap (STE.md cadence rule 3)', () => {
		const gaps = sectionGaps()

		expect(
			gaps,
			`a section of CONVENTIONS has a gap or a repeat in its clause numbers. Number the clauses of each section N.1, N.2, N.3 over all its files:\n${gaps.join('\n')}`,
		).toEqual([])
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
