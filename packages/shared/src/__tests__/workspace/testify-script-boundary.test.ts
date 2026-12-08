import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { workspaceRoot } from './roots'

// The `testify` skill undoes one hunk at a time and sorts each failure.
// A wrong line range undoes the wrong code, and a crash sorted as an assertion
// gives a false proof. These cases hold the pure parts of the script, and one
// case runs the script on a repository with a stub of vitest.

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
	unitDeadline: (started: number, clock: () => number) => { end: number; capped: boolean }
	vitestArgs: (cmd: string) => { env: Record<string, string>; args: string[] }
	kills: (
		base: Map<string, { status: string }>,
		run: Map<string, { status: string; cls: string | null; message: string }>,
	) => { key: string; cls: string | null }[]
}

const TESTIFY = join(workspaceRoot, '.claude', 'skills', 'testify', 'scripts', 'testify.mjs')

const script: Script = await import(pathToFileURL(TESTIFY).href)

// A stub of the vitest bin. Its one test passes while `src/a.js` returns 2,
// and it writes the JSON report of vitest to the `--outputFile` path.
const STUB = `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs')
const out = process.argv.find((arg) => arg.startsWith('--outputFile=')).slice(13)
const ok = readFileSync('src/a.js', 'utf8').includes('return 2')
const test = { fullName: 'a two', status: ok ? 'passed' : 'failed', failureMessages: ok ? [] : ['AssertionError: expected 1 to be 2'] }
writeFileSync(out, JSON.stringify({ testResults: [{ name: process.cwd() + '/src/a.test.js', status: ok ? 'passed' : 'failed', message: '', assertionResults: [test] }] }))
`

/** A repository whose working tree changes `a` from 1 to 2, with a comment. */
function makeRepo(): string {
	const dir = mkdtempSync(join(tmpdir(), 'prove-'))

	const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })

	mkdirSync(join(dir, 'src'))
	mkdirSync(join(dir, 'node_modules', '.bin'), { recursive: true })
	writeFileSync(join(dir, 'node_modules', '.bin', 'vitest'), STUB)
	chmodSync(join(dir, 'node_modules', '.bin', 'vitest'), 0o755)
	writeFileSync(join(dir, '.gitignore'), 'node_modules\n')
	writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'vitest run' } }))
	writeFileSync(join(dir, 'src', 'a.js'), '// a\nexport function a() {\n\treturn 1\n}\n')
	git('init', '-q', '-b', 'main')
	git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.')
	git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'base')
	writeFileSync(join(dir, 'src', 'a.js'), '// the a\nexport function a() {\n\treturn 2\n}\n')

	return dir
}

const BASE = ['a', 'b', 'c', 'd', ''].join('\n')

describe('testify.mjs', () => {
	// A git hook exports `GIT_DIR`, `GIT_INDEX_FILE`, and other variables that point git at the
	// repository of the hook. With them, git in the temporary folder works on that repository:
	// `git commit` there writes to it. `git rev-parse --local-env-vars` gives these variables, and
	// each case removes them, for its own git and for the script that it runs.
	const repositoryVars = execFileSync('git', ['rev-parse', '--local-env-vars'], {
		encoding: 'utf8',
	})
		.split('\n')
		.filter(Boolean)

	beforeEach(() => {
		for (const name of repositoryVars) vi.stubEnv(name, undefined)
	})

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

	it.for<{ name: string; change: string; h: [number, number, number, number] }>([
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

	it('gives a unit its own limit, and the rest of the call only when that is less', () => {
		// A clock that moves 1 ms on each read, so that a second read would differ.
		const ticking = (start: number) => {
			let now = start

			return () => now++
		}

		expect(script.unitDeadline(1000, ticking(1000))).toEqual({ end: 541_000, capped: false })

		expect(script.unitDeadline(0, ticking(400_000))).toEqual({ end: 570_000, capped: true })

		expect(script.unitDeadline(0, ticking(30_000))).toEqual({ end: 570_000, capped: false })
	})

	it('takes the environment and the projects from a test script', () => {
		expect(
			script.vitestArgs('LANG=en-US vitest run --project unit --project docs --reporter dot'),
		).toEqual({ env: { LANG: 'en-US' }, args: ['--project', 'unit', '--project', 'docs'] })
	})

	it('plans in its first call, proves the hunk, and leaves the tree as it was', () => {
		const dir = makeRepo()

		const out = join(dir, '..', `${dir.split('/').pop()}-out`)

		const run = (...args: string[]) =>
			spawnSync('node', [TESTIFY, '--out', out, ...args], { cwd: dir, encoding: 'utf8' })

		const status = () =>
			execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })

		const before = status()

		const plan = run('--base', 'HEAD')

		expect(plan.status).toBe(3)

		expect(plan.stdout).toContain('plan: 1 code hunks in 1 files, 1 skipped.')

		let last = run()

		while (last.status === 3) last = run()

		expect(last.status).toBe(0)

		expect(readFileSync(join(out, 'hunks.tsv'), 'utf8').split('\n').slice(1, 3)).toEqual([
			'h1\tsrc/a.js\t1\tcomment\tskipped\t\t',
			'h2\tsrc/a.js\t3\tcode\tassertion\tsrc/a.test.js > a two\t',
		])

		expect(last.stdout).toMatch(/^## Witness: /m)

		expect(last.stdout).toContain('Tree: same as at the start.')

		expect(status()).toBe(before)

		expect(readFileSync(join(dir, 'src', 'a.js'), 'utf8')).toContain('return 2')
	})

	it('names itself in an error, and ends a cleanup that has no plan', () => {
		const dir = makeRepo()

		const run = spawnSync('node', [TESTIFY, '--out', join(dir, '..', 'none'), '--cleanup'], {
			cwd: dir,
			encoding: 'utf8',
		})

		expect(run.status).toBe(1)

		expect(run.stderr).toMatch(/^testify: .*does not exist/)
	})
})
