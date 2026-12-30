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
// `components/shared.md` and `components/ui.md`. Each such file runs its
// clauses in order, and the files of a section together run N.1, N.2, N.3 with
// no gap. The heading of each file gives its section.

const TEST_FILE = /\.test(?:-d)?\.tsx?$/

const CONVENTIONS_FILE = /^\.claude\/rules\/conventions\/.+\.md$/

const SECTION = /^## (\d+)\. /m

const CLAUSE = /^(\d+)\.(\d+) /gm

const FENCED = /^\s*```[\s\S]*?^\s*```/gm

/** The clause numbers of each CONVENTIONS section, over all its files, outside code fences. */
function readSectionClauses(): Map<number, number[]> {
	const sections = new Map<number, number[]>()

	for (const file of RULE_DOCUMENTS) {
		if (!CONVENTIONS_FILE.test(file)) continue

		const prose = readFileSync(join(workspaceRoot, file), 'utf8').replace(FENCED, '')

		const heading = SECTION.exec(prose)?.[1]

		if (heading === undefined) continue

		const section = Number(heading)

		const clauses = sections.get(section) ?? []

		for (const match of prose.matchAll(CLAUSE)) {
			if (Number(match[1]) === section) clauses.push(Number(match[2]))
		}

		sections.set(section, clauses)
	}

	return sections
}

/** The first gap or repeat in the clause numbers of each section. */
function findSectionGaps(sections: ReadonlyMap<number, readonly number[]>): string[] {
	return [...sections].flatMap(([section, clauses]) => {
		const index = [...clauses].sort((a, b) => a - b).findIndex((clause, at) => clause !== at + 1)

		return index === -1
			? []
			: [`§${section}: clause ${section}.${index + 1} is missing or repeated`]
	})
}

// Each package has its own case and parse. The assertion reader still sees
// each test file, but one case no longer walks the whole workspace AST.
const testFiles = CONSUMER_ROOTS.flatMap((root) =>
	packageFiles(root, (file) => TEST_FILE.test(file)),
)

const packageTests = new Map<string, string[]>()

for (const file of testFiles) {
	const name = workspaceKey(file).split('/').slice(0, 2).join('/')

	const files = packageTests.get(name) ?? []

	files.push(file)

	packageTests.set(name, files)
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
		const gaps = findSectionGaps(readSectionClauses())

		expect(
			gaps,
			`a section of CONVENTIONS has a gap or a repeat in its clause numbers. Number the clauses of each section N.1, N.2, N.3 over all its files:\n${gaps.join('\n')}`,
		).toEqual([])
	})

	it('reports a gap and a repeat in the clause numbers of a section', () => {
		const sections = new Map([
			[3, [1, 2, 3]],
			[4, [1, 2, 4]],
			[5, [2, 1, 2]],
		])

		expect(findSectionGaps(sections)).toEqual([
			'§4: clause 4.3 is missing or repeated',
			'§5: clause 5.3 is missing or repeated',
		])
	})

	it('finds the test files of the consumers', () => {
		expect(testFiles.length).toBeGreaterThan(10)
	})

	it.each([...packageTests])(
		'%s puts a blank line between two assertions (STE.md cadence rule 1)',
		(_package, files) => {
			const violations = [...server.parse(files)].flatMap(([file, source]) =>
				assertionBreaks(workspaceKey(file), source),
			)

			expect(violations, `cadence break in a test file:\n${violations.join('\n')}`).toEqual([])
		},
	)
})
