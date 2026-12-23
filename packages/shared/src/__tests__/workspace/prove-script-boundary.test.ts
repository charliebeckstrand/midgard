import { execFileSync, spawnSync } from 'node:child_process'
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { workspaceRoot } from './roots'

// The `prove` skill undoes one hunk at a time and sorts each failure.
// A wrong line range undoes the wrong code, and a crash sorted as an assertion
// gives a false proof. These cases hold the pure parts of the script, and one
// case runs the script on a repository with a stub of vitest.

type Hunk = { oldStart: number; oldLen: number; newStart: number; newLen: number }

type Kill = { key: string; cls: string; line: string }

type Script = {
	parseHunks: (diff: string) => (Hunk & { path: string; kind: string; lines: string[] })[]
	revertHunk: (text: string, baseText: string, h: Hunk) => string
	failureClass: (message: string) => string
	hunkResult: (
		found: Kill[],
		again: Kill[] | null,
		fileCount: number,
	) => { result: string; tests: string[]; note: string }
	readReport: (
		report: unknown,
		pkgDir: string,
	) => Map<string, { status: string; message: string; cls: string | null }>
	unitDeadline: (started: number, clock: () => number) => { end: number; capped: boolean }
	vitestArgs: (cmd: string) => { env: Record<string, string>; args: string[] }
	applyMutant: (text: string, m: { id: string; find: string; replace: string }) => string
	planMutants: (
		list: unknown[],
		read: (path: string) => string | null,
	) => { id: string; newStart: number; result: string | null; note: string }[]
	directTests: (root: string, pkgDir: string, path: string) => string[]
	kills: (
		base: Map<string, { status: string }>,
		run: Map<string, { status: string; cls: string | null; message: string }>,
	) => { key: string; cls: string | null }[]
}

const PROVE = join(workspaceRoot, '.claude', 'skills', 'prove', 'scripts', 'prove.mjs')

const script: Script = await import(pathToFileURL(PROVE).href)

// A stub of the vitest bin. Its one test passes while `src/a.js` returns 2,
// and it writes the JSON report of vitest to the `--outputFile` path. The
// failure message of each failed run comes from `FAILS`, in turn. A `run`
// runs the test of each file that it names of `src/a.test.js` and, with
// `--config`, `src/browser/a.test.js`. `list` lists the files that it names
// under `src/browser/`, and fails when `node_modules/.list-fails` exists.
// Each call adds its arguments as one line to
// `node_modules/.calls`.
const stub = (fails: string[]) => `#!/usr/bin/env node
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require('node:fs')
appendFileSync('node_modules/.calls', process.argv.slice(2).join(' ') + '\\n')
if (process.argv[2] === 'list') {
  if (existsSync('node_modules/.list-fails')) process.exit(1)
  const json = process.argv.find((arg) => arg.startsWith('--json=')).slice(7)
  const listed = process.argv.filter((arg) => arg.startsWith('src/browser/'))
  writeFileSync(json, JSON.stringify(listed.map((file) => ({ file: process.cwd() + '/' + file, projectName: 'browser' }))))
  process.exit(0)
}
const out = process.argv.find((arg) => arg.startsWith('--outputFile=')).slice(13)
const ok = readFileSync('src/a.js', 'utf8').includes('return 2')
const FAILS = ${JSON.stringify(fails)}
const count = existsSync('node_modules/.fails') ? Number(readFileSync('node_modules/.fails', 'utf8')) : 0
if (!ok) writeFileSync('node_modules/.fails', String(count + 1))
const test = { fullName: 'a two', status: ok ? 'passed' : 'failed', failureMessages: ok ? [] : [FAILS[Math.min(count, FAILS.length - 1)]] }
const file = process.argv.includes('--config') ? 'src/browser/a.test.js' : 'src/a.test.js'
const named = process.argv.includes('related') || process.argv.includes(file)
writeFileSync(out, JSON.stringify({ testResults: named ? [{ name: process.cwd() + '/' + file, status: ok ? 'passed' : 'failed', message: '', assertionResults: [test] }] : [] }))
`

const ASSERTION = 'AssertionError: expected 1 to be 2'

/**
 * A repository whose working tree changes `a` from 1 to 2, with a comment, and
 * deletes `src/b.js` when `deletes` is true.
 */
function makeRepo({ fails = [ASSERTION], deletes = false } = {}): string {
	const dir = mkdtempSync(join(tmpdir(), 'prove-'))

	const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })

	mkdirSync(join(dir, 'src'))
	mkdirSync(join(dir, 'node_modules', '.bin'), { recursive: true })
	writeFileSync(join(dir, 'node_modules', '.bin', 'vitest'), stub(fails))
	chmodSync(join(dir, 'node_modules', '.bin', 'vitest'), 0o755)
	writeFileSync(join(dir, '.gitignore'), 'node_modules\n')
	writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'vitest run' } }))
	writeFileSync(join(dir, 'src', 'a.js'), '// a\nexport function a() {\n\treturn 1\n}\n')
	writeFileSync(join(dir, 'src', 'b.js'), 'export const b = 1\n')
	writeFileSync(join(dir, 'src', 'a.test.js'), "import { a } from './a.js'\n")
	writeFileSync(join(dir, 'src', 'c.js'), "export { a as c } from './a'\n")
	git('init', '-q', '-b', 'main')
	git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.')
	git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'base')
	writeFileSync(join(dir, 'src', 'a.js'), '// the a\nexport function a() {\n\treturn 2\n}\n')

	if (deletes) rmSync(join(dir, 'src', 'b.js'))

	return dir
}

const BASE = ['a', 'b', 'c', 'd', ''].join('\n')

describe('prove.mjs', () => {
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
			['src/gone.ts', 0, 0, 'deleted'],
		])
	})

	it('reads a removed `-- x` and an added `++ y` as changed lines, not as headers', () => {
		const diff = [
			'diff --git a/src/a.ts b/src/a.ts',
			'--- a/src/a.ts',
			'+++ b/src/a.ts',
			'@@ -2 +2 @@ fn',
			'--- x',
			'+++ y',
			'@@ -9 +9 @@ fn',
			'-\treturn 1',
			'+\treturn 2',
		].join('\n')

		expect(script.parseHunks(diff).map((h) => [h.path, h.newStart, h.lines])).toEqual([
			['src/a.ts', 2, ['-- x', '++ y']],
			['src/a.ts', 9, ['\treturn 1', '\treturn 2']],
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

		const second = [one]

		expect(script.hunkResult([one, two], second, 3)).toEqual({
			result: 'assertion',
			tests: ['a > one'],
			note: 'also flaky',
		})

		expect(script.hunkResult([two], second, 3).result).toBe('flaky')

		expect(script.hunkResult([], [], 3)).toEqual({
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

		expect(script.hunkResult([assertion, crash], [assertion], 3)).toEqual({
			result: 'crash',
			tests: ['b > three'],
			note: 'ReferenceError: x is not defined; also 1 assertion failures, not a proof',
		})
	})

	it('proves an assertion only when the second run fails it by an assertion', () => {
		const one = { key: 'a > one', cls: 'assertion', line: 'AssertionError: x' }

		const timeout = { key: 'a > one', cls: 'timeout', line: 'Error: Test timed out in 5000ms.' }

		const crash = { key: 'a > one', cls: 'crash', line: 'TypeError: x is not a function' }

		expect(script.hunkResult([one], [timeout], 3)).toEqual({
			result: 'timeout',
			tests: ['a > one'],
			note: '',
		})

		const other = { key: 'a > two', cls: 'timeout', line: 'Error: Test timed out in 5000ms.' }

		expect(script.hunkResult([one, other], [other], 3)).toEqual({
			result: 'timeout',
			tests: ['a > two'],
			note: '',
		})

		expect(script.hunkResult([one], [crash], 3)).toMatchObject({
			result: 'crash',
			tests: ['a > one'],
		})
	})

	it('gives a crash when another test crashes on the second run', () => {
		const one = { key: 'a > one', cls: 'assertion', line: 'AssertionError: x' }

		const crash = { key: 'a > two', cls: 'crash', line: 'ReferenceError: y is not defined' }

		expect(script.hunkResult([one], [one, crash], 3)).toEqual({
			result: 'crash',
			tests: ['a > two'],
			note: 'ReferenceError: y is not defined; also 1 assertion failures, not a proof',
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
			spawnSync('node', [PROVE, '--out', out, ...args], { cwd: dir, encoding: 'utf8' })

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

		expect(last.stdout).toMatch(/^## Proof: /m)

		expect(last.stdout).toContain('Tree: same as at the start.')

		expect(status()).toBe(before)

		expect(readFileSync(join(dir, 'src', 'a.js'), 'utf8')).toContain('return 2')
	})

	it('gives a crash when the second run fails the test by a crash', () => {
		const dir = makeRepo({ fails: [ASSERTION, 'TypeError: a is not a function'] })

		const out = join(dir, '..', `${dir.split('/').pop()}-out`)

		let last = spawnSync('node', [PROVE, '--out', out, '--base', 'HEAD'], {
			cwd: dir,
			encoding: 'utf8',
		})

		while (last.status === 3) {
			last = spawnSync('node', [PROVE, '--out', out], { cwd: dir, encoding: 'utf8' })
		}

		expect(last.status).toBe(0)

		expect(readFileSync(join(out, 'hunks.tsv'), 'utf8').split('\n')[2]).toBe(
			'h2\tsrc/a.js\t3\tcode\tcrash\tsrc/a.test.js > a two\tTypeError: a is not a function; also 1 assertion failures, not a proof',
		)
	})

	it('gives a code hunk of a deleted file n/a, and does not put the file back', () => {
		const dir = makeRepo({ deletes: true })

		const out = join(dir, '..', `${dir.split('/').pop()}-out`)

		const plan = spawnSync('node', [PROVE, '--out', out, '--base', 'HEAD'], {
			cwd: dir,
			encoding: 'utf8',
		})

		expect(plan.stdout).toContain('plan: 1 code hunks in 1 files, 1 skipped, 1 in deleted files.')

		let last = plan

		while (last.status === 3) {
			last = spawnSync('node', [PROVE, '--out', out], { cwd: dir, encoding: 'utf8' })
		}

		expect(last.status).toBe(0)

		expect(readFileSync(join(out, 'hunks.tsv'), 'utf8').split('\n')[3]).toBe(
			'h3\tsrc/b.js\t0\tdeleted\tn/a\t\tthe change deletes the file, and the script does not put a deleted file back; prove it by hand',
		)

		expect(existsSync(join(dir, 'src', 'b.js'))).toBe(false)
	})

	it('applies a seeded edit as text, so a `$` in it stays', () => {
		expect(script.applyMutant('a + b', { id: 'm1', find: '+', replace: "$&$'" })).toBe("a $&$' b")

		expect(() => script.applyMutant('a + b + c', { id: 'm1', find: '+', replace: '-' })).toThrow(
			'the find text of m1 does not occur one time',
		)
	})

	it('plans a seeded edit n/a unless its find text occurs one time', () => {
		const read = (path: string) => (path === 'a.js' ? 'one\ntwo two\nthree\n' : null)

		const rows = script.planMutants(
			[
				{ path: 'a.js', find: 'three', replace: '3' },
				{ path: 'a.js', find: 'two', replace: '2' },
				{ path: 'a.js', find: 'one', replace: 'one' },
				{ path: 'b.js', find: 'x', replace: 'y' },
				{ path: 'a.js', find: 'one' },
			],
			read,
		)

		expect(rows.map((r) => [r.id, r.newStart, r.result, r.note])).toEqual([
			['m1', 3, null, ''],
			['m2', 0, 'n/a', 'the find text occurs 2 times, not one time'],
			['m3', 0, 'n/a', 'the edit changes nothing'],
			['m4', 0, 'n/a', 'the file is not there'],
			['m5', 0, 'n/a', 'the edit needs a path, a find text, and a replace text'],
		])
	})

	describe('the direct test files', () => {
		/** The direct test files of `path` in a repository of one package with `files`. */
		function direct(files: Record<string, string>, path: string) {
			const dir = mkdtempSync(join(tmpdir(), 'prove-direct-'))

			const all = {
				'package.json': JSON.stringify({
					name: 'pkg',
					exports: { './*': './src/*/index.ts' },
					imports: { '#engine': './src/engine/index.ts' },
				}),
				...files,
			}

			for (const [file, text] of Object.entries(all)) {
				mkdirSync(dirname(join(dir, file)), { recursive: true })

				writeFileSync(join(dir, file), text)
			}

			execFileSync('git', ['init', '-q'], { cwd: dir })

			return script.directTests(dir, dir, path)
		}

		it.for([
			{ name: 'the path of an index file', from: '../src/engine/index.ts' },
			{ name: 'the folder of an index file', from: '../src/engine' },
			{ name: 'the name of the package', from: 'pkg/engine' },
			{ name: 'a `#` import of the package', from: '#engine' },
			{ name: 'an alias of tsconfig.json', from: '@/engine' },
		])('finds a test that imports $name', ({ from }) => {
			const files = {
				'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
				'src/engine/index.ts': 'export const a = 1\n',
				'tests/a.test.ts': `import { a } from '${from}'\n`,
			}

			expect(direct(files, 'src/engine/index.ts')).toEqual(['tests/a.test.ts'])
		})

		it('leaves out a test that imports another file with the same name', () => {
			const files = {
				'src/app/root.ts': 'export const a = 1\n',
				'src/map/root.ts': 'export const b = 1\n',
				'src/map/map.test.ts': "import { b } from './root'\n",
				'src/note.test.ts': "// import { a } from './app/root'\n",
			}

			expect(direct(files, 'src/app/root.ts')).toEqual([])
		})

		it('follows one consumer, and does not count a barrel as one', () => {
			const files = {
				'src/k.ts': 'export const k = 1\n',
				'src/a/a.ts': "import { k } from '../k.js'\nexport const a = k\n",
				'src/a/index.ts': "export {\n\ta,\n} from './a'\n",
				'src/a.test.ts': "import { a } from './a'\n",
				'src/b.ts': "import { a } from './a'\nexport const b = a\n",
				'src/b.test.ts': "import { b } from './b'\n",
			}

			expect(direct(files, 'src/k.ts')).toEqual(['src/a.test.ts'])
		})

		it('does not take a type re-export as a barrel of the file', () => {
			const files = {
				'src/k.ts': 'export type K = 1\n',
				'src/a.ts': "export type { K } from './k'\n",
				'src/b.ts': "import { a } from './a'\n",
				'src/b.test.ts': "import { b } from './b'\n",
			}

			expect(direct(files, 'src/k.ts')).toEqual([])
		})
	})

	it('runs seeded edits on the direct tests, and leaves the tree as it was', () => {
		const dir = makeRepo()

		const out = join(dir, '..', `${dir.split('/').pop()}-out`)

		const mutants = join(dir, '..', `${dir.split('/').pop()}-mutants.json`)

		writeFileSync(
			mutants,
			JSON.stringify([
				{ path: 'src/a.js', find: 'return 2', replace: 'return 3', bug: 'a gives 3' },
				{ path: 'src/a.js', find: '// the a', replace: '// a', bug: 'a comment' },
			]),
		)

		const run = (...args: string[]) =>
			spawnSync('node', [PROVE, '--out', out, ...args], { cwd: dir, encoding: 'utf8' })

		// A test of a consumer that git does not track yet.
		writeFileSync(join(dir, 'src', 'c.test.js'), "import { c } from './c.js'\n")

		const before = execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })

		for (const option of ['--base', '--paths']) {
			expect(run('--mutants', mutants, option, 'HEAD').stderr).toContain(
				'--mutants takes no --base and no --paths',
			)
		}

		const plan = run('--mutants', mutants)

		expect(plan.stdout).toContain('plan: 2 seeded edits in 1 files, 0 n/a.')

		expect(plan.stdout).toContain('more: 2 of 2 seeded edits left.')

		let last = run()

		while (last.status === 3) last = run()

		expect(last.status).toBe(0)

		expect(readFileSync(join(out, 'hunks.tsv'), 'utf8').split('\n').slice(1, 3)).toEqual([
			'm1\tsrc/a.js\t3\tmutant\tassertion\tsrc/a.test.js > a two\ta gives 3',
			'm2\tsrc/a.js\t1\tmutant\tsurvived\t\ta comment; 1 test files ran',
		])

		expect(last.stdout).toMatch(/^## Mutants: /m)

		expect(readFileSync(join(dir, 'node_modules', '.calls'), 'utf8').split('\n')[0]).toMatch(
			/^run --passWithNoTests src\/a\.test\.js src\/c\.test\.js /,
		)

		expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' })).toBe(
			before,
		)

		expect(readFileSync(join(dir, 'src', 'a.js'), 'utf8')).toContain('// the a')
	})

	it('runs the direct browser test files of a file with --browser direct', () => {
		const dir = makeRepo()

		const out = join(dir, '..', `${dir.split('/').pop()}-out`)

		const mutants = join(dir, '..', `${dir.split('/').pop()}-mutants.json`)

		writeFileSync(
			mutants,
			JSON.stringify([{ path: 'src/a.js', find: 'return 2', replace: 'return 3' }]),
		)

		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				scripts: { test: 'vitest run', 'test:browser': 'vitest run --config browser.config.ts' },
			}),
		)

		mkdirSync(join(dir, 'src', 'browser'))

		writeFileSync(join(dir, 'src', 'browser', 'a.test.js'), "import { a } from '../a.js'\n")

		const run = (...args: string[]) =>
			spawnSync('node', [PROVE, '--out', out, ...args], { cwd: dir, encoding: 'utf8' })

		expect(run('--browser', 'direct').stderr).toContain('--browser direct needs --mutants')

		let last = run('--mutants', mutants, '--browser', 'direct')

		while (last.status === 3) last = run()

		expect(last.status).toBe(0)

		expect(readFileSync(join(out, 'hunks.tsv'), 'utf8').split('\n')[1]).toBe(
			'm1\tsrc/a.js\t3\tmutant\tassertion\tsrc/a.test.js > a two ; src/browser/a.test.js > a two\t',
		)

		expect(last.stdout).toContain('Browser files: the direct browser test files of each file.')

		const calls = readFileSync(join(dir, 'node_modules', '.calls'), 'utf8').split('\n')

		expect(calls.filter((line) => line.startsWith('list '))).toEqual([
			expect.stringMatching(
				/^list --filesOnly --json=\S+ src\/a\.test\.js src\/browser\/a\.test\.js --config browser\.config\.ts$/,
			),
		])

		expect(calls.filter((line) => line.includes('--config'))).toContainEqual(
			expect.stringMatching(/^run --passWithNoTests src\/browser\/a\.test\.js --config /),
		)

		const failed = join(dir, '..', `${dir.split('/').pop()}-failed`)

		const again = (...args: string[]) =>
			spawnSync('node', [PROVE, '--out', failed, ...args], { cwd: dir, encoding: 'utf8' })

		writeFileSync(join(dir, 'node_modules', '.list-fails'), '')

		last = again('--mutants', mutants, '--browser', 'direct')

		while (last.status === 3) last = again()

		expect(readFileSync(join(failed, 'hunks.tsv'), 'utf8').split('\n')[1]).toBe(
			'm1\tsrc/a.js\t3\tmutant\tn/a\t\t`vitest list` of the direct browser test files failed',
		)
	})

	it('runs only the files of --tests, and no suite for a file with no direct test', () => {
		const dir = makeRepo()

		const out = (name: string) => join(dir, '..', `${dir.split('/').pop()}-${name}`)

		writeFileSync(
			out('mutants.json'),
			JSON.stringify([
				{ path: 'src/a.js', find: 'return 2', replace: 'return 3' },
				{ path: 'src/b.js', find: '= 1', replace: '= 2' },
			]),
		)

		const run = (dest: string, ...args: string[]) =>
			spawnSync('node', [PROVE, '--out', dest, ...args], { cwd: dir, encoding: 'utf8' })

		let last = run(out('out'), '--mutants', out('mutants.json'), '--tests', 'src/a.test.js')

		while (last.status === 3) last = run(out('out'))

		expect(last.status).toBe(0)

		expect(
			readFileSync(join(out('out'), 'hunks.tsv'), 'utf8')
				.split('\n')
				.slice(1, 3),
		).toEqual([
			'm1\tsrc/a.js\t3\tmutant\tassertion\tsrc/a.test.js > a two\t',
			'm2\tsrc/b.js\t1\tmutant\tsurvived\t\t1 test files ran',
		])

		last = run(out('none'), '--mutants', out('mutants.json'))

		while (last.status === 3) last = run(out('none'))

		expect(readFileSync(join(out('none'), 'hunks.tsv'), 'utf8').split('\n')[2]).toBe(
			'm2\tsrc/b.js\t1\tmutant\tn/a\t\tno direct test file; give --tests',
		)

		const calls = readFileSync(join(dir, 'node_modules', '.calls'), 'utf8').split('\n')

		expect(
			calls
				.filter((line) => line.startsWith('run '))
				.every((line) => line.includes(' src/a.test.js ')),
		).toBe(true)
	})

	it('names itself in an error, and ends a cleanup that has no plan', () => {
		const dir = makeRepo()

		const run = spawnSync('node', [PROVE, '--out', join(dir, '..', 'none'), '--cleanup'], {
			cwd: dir,
			encoding: 'utf8',
		})

		expect(run.status).toBe(1)

		expect(run.stderr).toMatch(/^prove: .*does not exist/)
	})
})
