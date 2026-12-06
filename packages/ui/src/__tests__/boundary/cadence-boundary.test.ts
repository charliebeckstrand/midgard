import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { assertionBreaks, cadenceBreaks } from '../../../scripts/source/cadence'
import { startTypeScript } from '../../../scripts/source/ts-server'
import { uiRoot } from '../helpers/walk-source'

// The cadence readers measure the rules of STE.md that a reader can count. In
// ui, two `expect` statements in a row with no blank line between them fail the
// run (STE.md cadence rule 1).

const OUTSIDE = new Set(['node_modules', 'dist', 'coverage'])

const TEST_FILE = /\.test(?:-d)?\.tsx?$/

/** Every test file under `dir`, with no entry of {@link OUTSIDE}. */
function testFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		if (entry.name.startsWith('.') || OUTSIDE.has(entry.name)) return []

		const path = join(dir, entry.name)

		if (entry.isDirectory()) return testFiles(path)

		return entry.isFile() && TEST_FILE.test(entry.name) ? [path] : []
	})
}

describe('cadence boundary', () => {
	const server = startTypeScript(uiRoot)

	afterAll(() => server.close())

	// The scan runs at collection, under no budget (vitest.config.ts, `nodeScan`).
	const violations = [...server.parse(testFiles(uiRoot))].flatMap(([file, source]) =>
		assertionBreaks(relative(uiRoot, file).split(sep).join('/'), source),
	)

	it('each test file puts a blank line between two assertions (STE.md cadence rule 1)', () => {
		expect(violations, `cadence break in a test file:\n${violations.join('\n')}`).toEqual([])
	})
})

// The report is only as good as its reader, so each check has a probe.
describe('cadence reader', () => {
	const probe = (source: string) => cadenceBreaks('probe.md', source)

	it('passes a document that keeps the cadence', () => {
		expect(probe('# T\n\n## 1. A\n\n1.1 One.\n\n1.2 Two:\n\n## 2. B\n\n2.1 Three.\n')).toEqual([])
	})

	it('reports a gap in the clause numbers and in the section numbers', () => {
		expect(probe('## 1. A\n\n1.1 One.\n\n1.3 Three.\n\n## 3. C\n')).toEqual([
			'probe.md:5 rule 3: clause 1.3 follows 1.1',
			'probe.md:7 rule 3: section 3 follows section 1',
		])
	})

	it('reads a part of a section for order only, when the clauses need not be contiguous', () => {
		const part = '## 3. A\n\n3.3 Three.\n\n3.6 Six.\n\n3.5 Five.\n'

		expect(cadenceBreaks('probe.md', part, { contiguous: false })).toEqual([
			'probe.md:7 rule 3: clause 3.5 follows 3.6',
		])

		expect(probe(part)).toEqual([
			'probe.md:3 rule 3: clause 3.3 follows 3.0',
			'probe.md:5 rule 3: clause 3.6 follows 3.3',
			'probe.md:7 rule 3: clause 3.5 follows 3.6',
		])
	})

	it('reports a clause with no blank line before it, and a clause with no full stop', () => {
		expect(probe('## 1. A\n\n1.1 One.\n1.2 Two\n')).toEqual([
			'probe.md:4 rule 1: no blank line before clause 1.2',
			'probe.md:4 rule 4: clause 1.2 ends without sentence punctuation',
		])
	})

	it('reads the whole paragraph of a clause for its last word', () => {
		expect(probe('## 1. A\n\n1.1 One\nwraps here.\n')).toEqual([])
	})

	it('reads no clause inside a code fence', () => {
		expect(probe('## 1. A\n\n```md\n1.1 One\n1.2 Two\n```\n')).toEqual([])
	})

	it('reports stacked blank lines, trailing whitespace, and the end of the file', () => {
		expect(probe('# T \n\n\nText.')).toEqual([
			'probe.md:4 rule 7: the file must end with exactly one newline',
			'probe.md:1 rule 7: trailing whitespace',
			'probe.md:3 rule 1: two blank lines in a row',
		])
	})

	describe('between assertions', () => {
		const server = startTypeScript(uiRoot)

		afterAll(() => server.close())

		const assertions = (text: string) =>
			assertionBreaks('probe.test.ts', server.parseText('probe.test.ts', text))

		it('passes assertions that a blank line separates', () => {
			expect(assertions('expect(a).toBe(1)\n\nawait expect(b).resolves.toBe(2)\n')).toEqual([])
		})

		it('reports two assertions in a row, in each spelling', () => {
			expect(
				assertions(
					"it('a', async () => {\n\texpect(a).toBe(1)\n\tawait expect.soft(b).resolves.toBe(2)\n\texpectTypeOf(c).toBeString()\n})\n",
				),
			).toEqual([
				'probe.test.ts:3 rule 1: no blank line between two assertions',
				'probe.test.ts:4 rule 1: no blank line between two assertions',
			])
		})

		it('reads the end of an assertion that spans lines, and a comment before the next', () => {
			expect(assertions('expect(\n\ta,\n).toBe(1)\n// Why.\nexpect(b).toBe(2)\n')).toEqual([
				'probe.test.ts:5 rule 1: no blank line between two assertions',
			])
		})

		it('reads the lists of statements in a case clause, and in a callback inside a call', () => {
			expect(
				assertions(
					'switch (a) {\n\tcase 1:\n\t\texpect(a).toBe(1)\n\t\texpect(b).toBe(2)\n}\nrun(() => {\n\texpect(c).toBe(3)\n\texpect(d).toBe(4)\n})\n',
				),
			).toEqual([
				'probe.test.ts:4 rule 1: no blank line between two assertions',
				'probe.test.ts:8 rule 1: no blank line between two assertions',
			])
		})

		it('passes two assertions on one line, and an assertion after another statement', () => {
			expect(
				assertions('expect(a).toBe(1); expect(b).toBe(2)\nrender()\nexpect(c).toBe(3)\n'),
			).toEqual([])
		})
	})
})
