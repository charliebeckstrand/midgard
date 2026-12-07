import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { workspaceRoot } from './roots'

// The `corroborate` skill undoes one hunk at a time and sorts each failure.
// A wrong line range undoes the wrong code, and a crash sorted as an assertion
// gives a false proof. These cases hold the pure parts of the script.

type Hunk = { oldStart: number; oldLen: number; newStart: number; newLen: number }

type Script = {
	parseHunks: (diff: string) => (Hunk & { path: string; kind: string })[]
	revertHunk: (text: string, baseText: string, h: Hunk) => string
	failureClass: (message: string) => string
	hunkResult: (
		found: { key: string; cls: string; line: string }[],
		second: Map<string, { status: string }> | null,
		fileCount: number,
	) => { result: string; tests: string[]; note: string }
	readReport: (
		report: unknown,
		pkgDir: string,
	) => Map<string, { status: string; message: string; cls: string | null }>
	vitestArgs: (cmd: string) => { env: Record<string, string>; args: string[] }
	kills: (
		base: Map<string, { status: string }>,
		run: Map<string, { status: string; cls: string | null; message: string }>,
	) => { key: string; cls: string | null }[]
}

const script: Script = await import(
	pathToFileURL(join(workspaceRoot, '.claude', 'skills', 'corroborate', 'scripts', 'prove.mjs'))
		.href
)

const BASE = ['a', 'b', 'c', 'd', ''].join('\n')

describe('corroborate prove.mjs', () => {
	it('reads each zero-context hunk with its kind', () => {
		const diff = [
			'diff --git a/src/a.ts b/src/a.ts',
			'--- a/src/a.ts',
			'+++ b/src/a.ts',
			'@@ -1,0 +2 @@ import x',
			"+import { y } from './y'",
			'@@ -8,2 +9,3 @@ fn',
			'-\t * old',
			'+\t * new',
			'+\t * more',
			'@@ -20 +22 @@ fn',
			'-\treturn 1',
			'+\treturn 2',
			'diff --git a/docs/a.md b/docs/a.md',
			'--- a/docs/a.md',
			'+++ b/docs/a.md',
			'@@ -3 +3 @@',
			'-old',
			'+new',
			'diff --git a/src/a.css b/src/a.css',
			'--- a/src/a.css',
			'+++ b/src/a.css',
			'@@ -4 +4 @@',
			'-* { margin: 0 }',
			'+* { margin: 1px }',
			'diff --git a/src/gone.ts b/src/gone.ts',
			'--- a/src/gone.ts',
			'+++ /dev/null',
			'@@ -1 +0,0 @@',
			'-x',
		].join('\n')

		expect(script.parseHunks(diff).map((h) => [h.path, h.newStart, h.newLen, h.kind])).toEqual([
			['src/a.ts', 2, 1, 'code'],
			['src/a.ts', 9, 3, 'comment'],
			['src/a.ts', 22, 1, 'code'],
			['docs/a.md', 3, 1, 'doc'],
			['src/a.css', 4, 1, 'code'],
		])
	})

	it.for([
		{ name: 'a replaced line', change: 'a\nB\nc\nd\n', h: [2, 1, 2, 1] },
		{ name: 'an added line', change: 'a\nb\nnew\nc\nd\n', h: [2, 0, 3, 1] },
		{ name: 'a removed line', change: 'a\nc\nd\n', h: [2, 1, 1, 0] },
		{ name: 'an added first line', change: 'new\na\nb\nc\nd\n', h: [0, 0, 1, 1] },
	])('puts the base back for $name', ({ change, h }) => {
		const [oldStart, oldLen, newStart, newLen] = h

		expect(script.revertHunk(change, BASE, { oldStart, oldLen, newStart, newLen })).toBe(BASE)
	})

	it('undoes only the hunk that it gets', () => {
		const change = 'A\nb\nC\nd\n'

		expect(
			script.revertHunk(change, BASE, { oldStart: 3, oldLen: 1, newStart: 3, newLen: 1 }),
		).toBe('A\nb\nc\nd\n')
	})

	it.for([
		{ name: 'a missing name', message: 'ReferenceError: takesText is not defined', cls: 'crash' },
		{
			name: 'a missing export',
			message: 'TypeError: (0 , x.takesText) is not a function',
			cls: 'crash',
		},
		{ name: 'a timeout', message: 'Error: Test timed out in 5000ms.', cls: 'timeout' },
		{ name: 'a failed expect', message: 'AssertionError: expected 1 to be 2', cls: 'assertion' },
		{
			name: 'a query',
			message: 'TestingLibraryElementError: Unable to find role',
			cls: 'assertion',
		},
		{
			name: 'a property read',
			message: "TypeError: Cannot read properties of null (reading 'x')",
			cls: 'crash',
		},
		{ name: 'a range error', message: 'RangeError: Invalid time value', cls: 'crash' },
	])('sorts $name as $cls', ({ message, cls }) => {
		expect(script.failureClass(`\n${message}\n    at x (a.ts:1:1)`)).toBe(cls)
	})

	it('counts only the tests that passed on the change', () => {
		const run = new Map([
			['a > one', { status: 'failed', cls: 'assertion', message: 'AssertionError: x' }],
			['a > two', { status: 'failed', cls: 'assertion', message: 'AssertionError: y' }],
			['a > three', { status: 'passed', cls: null, message: '' }],
		])

		expect(script.kills(new Map([['a > two', { status: 'failed' }]]), run)).toEqual([
			expect.objectContaining({ key: 'a > one', cls: 'assertion' }),
		])
	})

	it('proves a hunk only by an assertion that fails two times', () => {
		const one = { key: 'a > one', cls: 'assertion', line: 'AssertionError: x' }

		const two = { key: 'a > two', cls: 'assertion', line: 'AssertionError: y' }

		const second = new Map([
			['a > one', { status: 'failed' }],
			['a > two', { status: 'passed' }],
		])

		expect(script.hunkResult([one, two], second, 3)).toEqual({
			result: 'assertion',
			tests: ['a > one'],
			note: 'also flaky',
		})

		expect(script.hunkResult([two], second, 3).result).toBe('flaky')

		expect(script.hunkResult([], new Map(), 3)).toEqual({
			result: 'survived',
			tests: [],
			note: '3 test files ran',
		})
	})

	it('gives n/a, not flaky, when the second run wrote no report', () => {
		const one = { key: 'a > one', cls: 'assertion', line: 'AssertionError: x' }

		expect(script.hunkResult([one], null, 3)).toMatchObject({ result: 'n/a', tests: ['a > one'] })
	})

	it('gives a crash when one test crashes, also beside assertion failures', () => {
		const crash = { key: 'b > three', cls: 'crash', line: 'ReferenceError: x is not defined' }

		const assertion = { key: 'a > one', cls: 'assertion', line: 'AssertionError: console output' }

		expect(
			script.hunkResult([assertion, crash], new Map([['a > one', { status: 'failed' }]]), 3),
		).toEqual({
			result: 'crash',
			tests: ['b > three'],
			note: 'ReferenceError: x is not defined; also 1 assertion failures, not a proof',
		})
	})

	it('reads a file that does not load as a crash', () => {
		const report = {
			testResults: [
				{
					name: '/pkg/src/a.test.ts',
					status: 'failed',
					message: 'Error: Failed to load url ./b',
					assertionResults: [],
				},
				{
					name: '/pkg/src/c.test.ts',
					status: 'failed',
					message: '',
					assertionResults: [
						{ fullName: 'c one', status: 'failed', failureMessages: ['AssertionError: x'] },
						{ fullName: 'c two', status: 'passed', failureMessages: [] },
					],
				},
			],
		}

		const tests = script.readReport(report, '/pkg')

		expect([...tests].map(([key, t]) => [key, t.status, t.cls])).toEqual([
			['src/a.test.ts > (load)', 'failed', 'crash'],
			['src/c.test.ts > c one', 'failed', 'assertion'],
			['src/c.test.ts > c two', 'passed', null],
		])
	})

	it('takes the environment and the projects from a test script', () => {
		expect(
			script.vitestArgs('LANG=en-US vitest run --project unit --project docs --reporter dot'),
		).toEqual({ env: { LANG: 'en-US' }, args: ['--project', 'unit', '--project', 'docs'] })
	})
})
