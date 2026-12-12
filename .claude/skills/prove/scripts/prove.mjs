#!/usr/bin/env node
/**
 * Finds the tests that fail without each source hunk of a change.
 *
 * Usage, from the root of the repository:
 *
 *   node .claude/skills/prove/scripts/prove.mjs --out <dir> [--base <ref>]
 *     [--change <ref>] [--paths <a,b>] [--browser <a,b>] [--budget <seconds>]
 *   node .claude/skills/prove/scripts/prove.mjs --out <dir> --cleanup
 *
 * The first call writes the plan to `<out>/state.json`, and ends. A later call
 * with the same `--out` continues the plan, and the other options have no
 * effect. A call does units of work: one baseline, one run of a hunk, or one
 * second run, each at most `UNIT_LIMIT`. It starts no unit that can pass the
 * budget (480 s when you give none) after the first, and it exits with code 3
 * while work stays. Exit code 0 means that the plan is
 * done, and the call prints the table. Exit code 1 means an error. The script
 * restores each file before it exits, also on an error.
 *
 * For each hunk of `git diff -U0`, the script puts the lines of the base back
 * in one file, runs the tests, and restores the file. A test that fails then,
 * and passed on the change, kills the hunk. The kind of the first error line
 * sorts each kill: `crash` for a JavaScript error of the runtime, such as a
 * `TypeError` or a module that is not there, `timeout` for a test that ran out of time,
 * and `assertion` for each other failure. A runtime error can come from a half
 * change that no longer fits the code around it, so it proves nothing. A hunk
 * with one crash is `crash`, also when other tests fail by an assertion. Only
 * an `assertion` kill that fails by an assertion again on a second run proves
 * the hunk. A crash on the second run, in a test that passed in the baseline,
 * makes the hunk `crash`, and a timeout there counts as a timeout. A hunk of
 * comments or of Markdown is `skipped`. A code hunk of a deleted file is
 * `n/a`, because the script does not put a deleted file back.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const EXCLUDE = [
	':(exclude,glob)**/__tests__/**',
	':(exclude,glob)**/__benchmarks__/**',
	':(exclude,glob)**/*.test.*',
	':(exclude,glob)**/*.bench.*',
]

const DOC = /\.(?:md|mdx|txt)$/

const COMMENT = /^\s*(?:\/\/|\/\*|\*|\*\/|$)/

const SCRIPT = /\.(?:[cm]?[jt]sx?)$/

const CRASH = [
	/^(?:ReferenceError|SyntaxError|TypeError|RangeError)\b/,
	/does not provide an export named|Failed to (?:load|resolve) (?:url|import)|Cannot find module/,
]

const TIMEOUT = /\b(?:Test|Hook) timed out\b/

/**
 * Parses the output of `git diff -U0 --no-renames` into hunks. A hunk of a
 * deleted file keeps the old path, and a code hunk there has the kind
 * `deleted`. A `---` or `+++` line is a header only before the first `@@` of
 * its file, so a removed `-- x` or an added `++ x` stays a changed line.
 *
 * @param {string} diff - The diff text.
 * @returns {{ path: string, oldStart: number, oldLen: number, newStart: number, newLen: number, kind: string, lines: string[] }[]}
 */
export function parseHunks(diff) {
	const hunks = []

	const deleted = new Set()

	let path = null

	let header = false

	let gone = false

	let hunk = null

	for (const line of diff.split('\n')) {
		if (line.startsWith('diff --git ')) {
			path = null

			header = true

			gone = false

			hunk = null
		} else if (header && line.startsWith('--- ')) {
			if (line !== '--- /dev/null') path = line.slice(6)
		} else if (header && line.startsWith('+++ ')) {
			gone = line === '+++ /dev/null'

			if (!gone) path = line.slice(6)
		} else if (line.startsWith('@@ ') && path) {
			header = false

			const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)

			if (!m) continue

			hunk = {
				path,
				oldStart: Number(m[1]),
				oldLen: m[2] === undefined ? 1 : Number(m[2]),
				newStart: Number(m[3]),
				newLen: m[4] === undefined ? 1 : Number(m[4]),
				kind: 'code',
				lines: [],
			}

			hunks.push(hunk)

			if (gone) deleted.add(hunk)
		} else if (hunk && (line.startsWith('+') || line.startsWith('-'))) {
			hunk.lines.push(line.slice(1))
		}
	}

	for (const h of hunks) {
		h.kind = kindOf(h.path, h.lines)

		if (deleted.has(h) && h.kind === 'code') h.kind = 'deleted'
	}

	return hunks
}

/**
 * The kind of a hunk: `doc` for a Markdown or text file, `comment` when each
 * changed line of a script file is a comment or blank, and `code` in each
 * other case. A stylesheet has no line comment, and a `*` there is a selector.
 *
 * @param {string} path - The path of the file.
 * @param {string[]} lines - The changed lines, without the `+` or `-`.
 */
export function kindOf(path, lines) {
	if (DOC.test(path)) return 'doc'

	return SCRIPT.test(path) && lines.every((line) => COMMENT.test(line)) ? 'comment' : 'code'
}

/**
 * Puts the base lines of one zero-context hunk back in the text of the change.
 *
 * @param {string} text - The file on the change.
 * @param {string} baseText - The file on the base, or `''` for a new file.
 * @param {{ oldStart: number, oldLen: number, newStart: number, newLen: number }} h - The hunk.
 * @returns {string} The file with only this hunk undone.
 */
export function revertHunk(text, baseText, h) {
	const lines = text.split('\n')

	const base = baseText.split('\n')

	const at = h.newLen === 0 ? h.newStart : h.newStart - 1

	const from = h.oldLen === 0 ? 0 : h.oldStart - 1

	lines.splice(at, h.newLen, ...base.slice(from, from + h.oldLen))

	return lines.join('\n')
}

/**
 * Sorts one failure by the first line of its message.
 *
 * @param {string} message - The failure message.
 * @returns {'crash' | 'timeout' | 'assertion'}
 */
export function failureClass(message) {
	const first = message.split('\n').find((line) => line.trim() !== '') ?? ''

	if (CRASH.some((re) => re.test(first))) return 'crash'

	if (TIMEOUT.test(first)) return 'timeout'

	return 'assertion'
}

/**
 * Reads a Vitest JSON report into a map from `file > test` to a status, and
 * the first error line of each failure. A file that did not load gives one
 * entry with the name `(load)`.
 *
 * @param {object} report - The parsed report.
 * @param {string} pkgDir - The folder that the names are relative to.
 */
export function readReport(report, pkgDir) {
	const tests = new Map()

	for (const file of report.testResults ?? []) {
		const name = relative(pkgDir, file.name)

		const failed = (file.assertionResults ?? []).filter((a) => a.status === 'failed')

		if (file.status === 'failed' && failed.length === 0) {
			const message = file.message || 'The file failed with no failed test.'

			tests.set(`${name} > (load)`, { status: 'failed', message, cls: 'crash' })
		}

		for (const a of file.assertionResults ?? []) {
			const message = (a.failureMessages ?? []).join('\n')

			tests.set(`${name} > ${a.fullName}`, {
				status: a.status,
				message,
				cls: a.status === 'failed' ? failureClass(message) : null,
			})
		}
	}

	return tests
}

/** The tests that fail in `run` and passed, or did not run, in `base`. */
export function kills(base, run) {
	const out = []

	for (const [key, t] of run) {
		if (t.status !== 'failed') continue

		if (base.get(key)?.status === 'failed') continue

		out.push({ key, cls: t.cls, line: firstLine(t.message) })
	}

	return out
}

function firstLine(message) {
	return (message.split('\n').find((line) => line.trim() !== '') ?? '').slice(0, 160)
}

function git(cwd, args, options = {}) {
	const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, ...options })

	if (r.status !== 0 && !options.allowFail) {
		throw new Error(`git ${args.join(' ')}: ${r.stderr.trim()}`)
	}

	return r.status === 0 ? r.stdout : null
}

function parseArgs(argv) {
	const args = {}

	for (let i = 0; i < argv.length; i++) {
		const key = argv[i]

		if (key === '--cleanup') args.cleanup = true
		else if (key.startsWith('--')) args[key.slice(2)] = argv[++i]
	}

	return args
}

/**
 * The folder of the package of `file`, and the Vitest arguments of its
 * `test` script (or of `test:browser` for a browser file).
 */
function packageOf(root, file, script) {
	let dir = dirname(resolve(root, file))

	while (dir.startsWith(root)) {
		const json = join(dir, 'package.json')

		if (existsSync(json)) {
			const cmd = JSON.parse(readFileSync(json, 'utf8')).scripts?.[script]

			if (cmd?.includes('vitest')) return { dir, ...vitestArgs(cmd) }
		}

		if (dir === root) break

		dir = dirname(dir)
	}

	return null
}

/** The environment and the `--project` and `--config` options of a script. */
export function vitestArgs(cmd) {
	const first = cmd.split('&&')[0]

	const tokens = first.trim().split(/\s+/)

	const env = {}

	const args = []

	for (let i = 0; i < tokens.length; i++) {
		const m = /^([A-Z_]+)=(.*)$/.exec(tokens[i])

		if (m) env[m[1]] = m[2]
		else if (tokens[i] === '--project' || tokens[i] === '--config') args.push(tokens[i], tokens[++i])
	}

	return { env, args }
}

/**
 * The most time that one unit of work takes: a baseline, a run of a hunk, or
 * a second run. It stays under the 600 s limit of a Bash call of an agent, so
 * that no limit stops the script while a file holds the base lines.
 */
const UNIT_LIMIT = 540_000

/** The most time that one call takes, under the same 600 s limit. */
const CALL_LIMIT = 570_000

let unitEnd = Number.POSITIVE_INFINITY

/** Whether the limit of the call, not of the unit, sets `unitEnd`. */
let callCapped = false

/**
 * The end of a unit that starts now, in a call that started at `started`,
 * and whether the limit of the call sets it. One read of the clock gives both,
 * so a unit that ends at its own limit is never taken as cut by the call.
 *
 * @param {number} started - The start of the call, in ms.
 * @param {() => number} clock - The clock to read.
 * @returns {{ end: number, capped: boolean }}
 */
export function unitDeadline(started, clock = Date.now) {
	const now = clock()

	const end = Math.min(now + UNIT_LIMIT, started + CALL_LIMIT)

	return { end, capped: end < now + UNIT_LIMIT }
}

/** Stops a unit that the limit of the call cuts short, so that the next call runs it again. */
class Interrupt extends Error {}

function vitest(state, pkg, files, mode, label) {
	const out = join(state.out, 'runs', `${label}.json`)

	rmSync(out, { force: true })

	const log = openSync(join(state.out, 'runs', `${label}.log`), 'w')

	const cli =
		mode === 'related'
			? ['related', '--run', '--passWithNoTests', ...files]
			: ['run', '--passWithNoTests', ...files]

	const started = Date.now()

	// The bin of the package, not `pnpm exec`: a timeout then stops vitest itself.
	const bin = join(pkg.dir, 'node_modules', '.bin', 'vitest')

	const result = spawnSync(bin, [...cli, ...pkg.args, '--reporter=json', `--outputFile=${out}`], {
		cwd: pkg.dir,
		env: { ...process.env, ...pkg.env, FORCE_COLOR: '0' },
		stdio: ['ignore', log, log],
		timeout: Math.max(1000, unitEnd - Date.now()),
	})

	const seconds = (Date.now() - started) / 1000

	if (result.error?.code === 'ETIMEDOUT' && callCapped) throw new Interrupt()

	if (!existsSync(out)) return { seconds, tests: null }

	return { seconds, tests: readReport(JSON.parse(readFileSync(out, 'utf8')), pkg.dir) }
}

function save(state) {
	writeFileSync(join(state.out, 'state.json'), `${JSON.stringify(state, null, '\t')}\n`)
}

/** Puts back the file of an unfinished hunk run. */
function restorePending(state) {
	if (!state.pending) return

	writeFileSync(resolve(state.root, state.pending.path), state.pending.text)

	state.pending = null

	save(state)
}

function plan(args) {
	const top = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim()

	const out = resolve(args.out)

	mkdirSync(join(out, 'runs'), { recursive: true })

	const startStatus = git(top, ['status', '--porcelain'])

	const startWorktrees = git(top, ['worktree', 'list', '--porcelain'])

	let root = top

	let change = 'working tree'

	if (args.change) {
		change = git(top, ['rev-parse', args.change]).trim()

		root = join(out, 'wt')

		git(top, ['worktree', 'add', '--detach', root, change])

		// A failure after this point leaves a worktree, so `--cleanup` must find it.
		save({ out, top, root, base: null, change, browser: [], startStatus, startWorktrees, hunks: [], baselines: {}, pending: null })

		const r = spawnSync(
			'pnpm',
			['-C', root, 'install', '--frozen-lockfile', '--prefer-offline', '--ignore-scripts'],
			{ stdio: ['ignore', openSync(join(out, 'install.log'), 'w'), 'pipe'], encoding: 'utf8' },
		)

		if (r.status !== 0) throw new Error(`install failed: see ${join(out, 'install.log')}`)
	}

	const base = args.base
		? git(top, ['rev-parse', args.base]).trim()
		: git(top, ['merge-base', 'origin/main', args.change ?? 'HEAD']).trim()

	const paths = args.paths ? args.paths.split(',') : ['.']

	const diff = git(root, [
		'diff',
		'-U0',
		'--no-color',
		'--no-renames',
		base,
		...(args.change ? ['HEAD'] : []),
		'--',
		...paths,
		...EXCLUDE,
	])

	const hunks = parseHunks(diff).map((h, index) => ({
		id: `h${index + 1}`,
		...h,
		result: h.kind === 'code' ? null : h.kind === 'deleted' ? 'n/a' : 'skipped',
		tests: [],
		note:
			h.kind === 'deleted'
				? 'the change deletes the file, and the script does not put a deleted file back; prove it by hand'
				: '',
	}))

	const state = {
		out,
		top,
		root,
		base,
		change,
		browser: args.browser ? args.browser.split(',') : [],
		startStatus,
		startWorktrees,
		baselines: {},
		hunks,
		pending: null,
		done: false,
	}

	save(state)

	const code = hunks.filter((h) => !h.result)

	const gone = hunks.filter((h) => h.kind === 'deleted').length

	console.log(
		`plan: ${code.length} code hunks in ${new Set(code.map((h) => h.path)).size} files, ${hunks.length - code.length - gone} skipped${gone ? `, ${gone} in deleted files` : ''}.`,
	)

	return state
}

/** Runs the baseline of one file: its related tests, and the browser files. */
function baseline(state, path) {
	const pkg = packageOf(state.root, path, 'test')

	if (!pkg) return { error: 'no package with a Vitest `test` script' }

	const rel = relative(pkg.dir, resolve(state.root, path))

	const label = `base-${state.hunks.findIndex((h) => h.path === path) + 1}`

	const run = vitest(state, pkg, [rel], 'related', label)

	if (!run.tests) return { error: `the baseline wrote no report (runs/${label}.log)` }

	const files = [...new Set([...run.tests.keys()].map((k) => k.split(' > ')[0]))]

	const result = {
		pkg,
		files,
		seconds: run.seconds,
		failed: [...run.tests].filter(([, t]) => t.status === 'failed').map(([k]) => k),
	}

	const browser = state.browser.filter((f) => packageOf(state.root, f, 'test:browser')?.dir === pkg.dir)

	if (browser.length > 0) {
		const bpkg = packageOf(state.root, browser[0], 'test:browser')

		const bfiles = browser.map((f) => relative(bpkg.dir, resolve(state.root, f)))

		const brun = vitest(state, bpkg, bfiles, 'run', `${label}-browser`)

		if (!brun.tests) return { error: `the browser baseline wrote no report (runs/${label}-browser.log)` }

		result.browser = { pkg: bpkg, files: bfiles }

		result.seconds += brun.seconds

		result.failed.push(...[...brun.tests].filter(([, t]) => t.status === 'failed').map(([k]) => k))
	}

	if (files.length === 0 && !result.browser) return { error: 'no related test file' }

	return result
}

/** The test runs of a baseline: the related files, then the browser files. */
function suites(b) {
	return [
		...(b.files.length > 0 ? [{ pkg: b.pkg, files: b.files, tag: '' }] : []),
		...(b.browser ? [{ ...b.browser, tag: '-browser' }] : []),
	]
}

/**
 * Runs `runs` with the hunk undone, and restores the file.
 *
 * @returns {Map<string, object> | null} The tests, or `null` when a run wrote no report.
 */
function runHunk(state, h, runs, label) {
	const file = resolve(state.root, h.path)

	const text = readFileSync(file, 'utf8')

	const baseText = git(state.root, ['show', `${state.base}:${h.path}`], { allowFail: true }) ?? ''

	state.pending = { path: h.path, text }

	save(state)

	const all = new Map()

	try {
		writeFileSync(file, revertHunk(text, baseText, h))

		for (const run of runs) {
			const result = vitest(state, run.pkg, run.files, 'run', `${label}${run.tag}`)

			if (!result.tests) return null

			for (const [k, t] of result.tests) all.set(k, t)
		}
	} finally {
		restorePending(state)
	}

	if (readFileSync(file, 'utf8') !== text) throw new Error(`${h.path} did not restore`)

	return all
}

const NO_REPORT = 'a run wrote no report, or passed the limit of one unit (UNIT_LIMIT); narrow the paths'

/** Runs one hunk with the hunk undone, and keeps its kills for the second run. */
function firstRun(state, h, b) {
	const first = runHunk(state, h, suites(b), h.id)

	if (!first) {
		Object.assign(h, { result: 'n/a', note: `${NO_REPORT} (runs/${h.id}*.log)` })

		return
	}

	h.found = kills(baseFailures(b), first)

	const asserts = h.found.filter((k) => k.cls === 'assertion')

	if (asserts.length === 0 || h.found.some((k) => k.cls === 'crash')) secondRun(state, h, b, [])
}

/** The failures of a baseline, in the form that `kills` reads. */
function baseFailures(b) {
	return new Map(b.failed.map((k) => [k, { status: 'failed' }]))
}

/** Runs each assertion kill of a hunk again, and writes the result. */
function secondRun(state, h, b, again) {
	let second = again

	if (!second) {
		const failing = new Set(
			h.found.filter((k) => k.cls === 'assertion').map((k) => k.key.split(' > ')[0]),
		)

		const runs = suites(b)
			.map((run) => ({ ...run, files: run.files.filter((f) => failing.has(f)) }))
			.filter((run) => run.files.length > 0)

		const tests = runHunk(state, h, runs, `${h.id}-again`)

		second = tests && kills(baseFailures(b), tests)
	}

	Object.assign(h, hunkResult(h.found, second, b.files.length + (b.browser?.files.length ?? 0)))

	if (h.result === 'n/a') h.note = `${h.note} (runs/${h.id}-again*.log)`

	delete h.found
}

/**
 * The result of one hunk from the kills of its first run and of its second
 * run.
 *
 * A crash means that the undone hunk breaks the code at run time. An error
 * boundary or a console guard then turns the same error into an assertion
 * failure in another test, so no assertion of that run proves the hunk. A
 * crash of the second run counts the same, in each test that passed in the
 * baseline. An assertion kill proves the hunk only when the second run fails
 * it by an assertion again, and a timeout of the second run counts as a
 * timeout.
 *
 * @param {{ key: string, cls: string, line: string }[]} found - The kills of the first run.
 * @param {{ key: string, cls: string, line: string }[] | null} again - The kills of the
 *   second run, or `null` when it wrote no report.
 * @param {number} fileCount - The count of test files that ran.
 * @returns {{ result: string, tests: string[], note: string }}
 */
export function hunkResult(found, again, fileCount) {
	const asserts = found.filter((k) => k.cls === 'assertion')

	const all = [...found, ...(again ?? [])]

	const crashes = all.filter((k) => k.cls === 'crash')

	const timeouts = all.filter((k) => k.cls === 'timeout')

	if (!again && crashes.length === 0 && asserts.length > 0) {
		return { result: 'n/a', tests: asserts.map((k) => k.key), note: NO_REPORT }
	}

	const failedAgain = new Map((again ?? []).map((k) => [k.key, k.cls]))

	const proven = asserts.filter((k) => failedAgain.get(k.key) === 'assertion')

	const flaky = asserts.filter((k) => !failedAgain.has(k.key))

	if (crashes.length > 0) {
		const also = asserts.length > 0 ? `; also ${asserts.length} assertion failures, not a proof` : ''

		return { result: 'crash', tests: unique(crashes), note: `${crashes[0].line}${also}` }
	}

	const other = [timeouts.length && 'timeout', flaky.length && 'flaky'].filter(Boolean).join(', ')

	if (proven.length > 0) {
		return { result: 'assertion', tests: proven.map((k) => k.key), note: other && `also ${other}` }
	}

	if (timeouts.length > 0) return { result: 'timeout', tests: unique(timeouts), note: '' }

	if (flaky.length > 0) {
		return { result: 'flaky', tests: flaky.map((k) => k.key), note: 'failed once, passed again' }
	}

	return { result: 'survived', tests: [], note: `${fileCount} test files ran` }
}

/** The keys of `list`, each one time. */
function unique(list) {
	return [...new Set(list.map((k) => k.key))]
}

function finish(state) {
	restorePending(state)

	if (state.root !== state.top && existsSync(state.root)) {
		git(state.top, ['worktree', 'remove', '--force', state.root])
	}

	const status = git(state.top, ['status', '--porcelain'])

	const worktrees = git(state.top, ['worktree', 'list', '--porcelain'])

	state.clean = status === state.startStatus && worktrees === state.startWorktrees

	state.done = true

	save(state)
}

function table(state) {
	const short = (ref) => (ref === 'working tree' || !ref ? (ref ?? '-') : ref.slice(0, 9))

	const rows = state.hunks.map((h) => {
		const shown = h.tests.slice(0, 2).map((t) => `\`${t}\``)

		const more = h.tests.length > 2 ? ` and ${h.tests.length - 2} more` : ''

		const tests = shown.length > 0 ? `${shown.join(', ')}${more}` : '-'

		const note = h.note ? ` (${h.note.replaceAll('|', '\\|')})` : ''

		return `| \`${h.path}:${h.newStart}\` | ${h.kind} | ${h.result} | ${tests}${note} |`
	})

	const counts = {}

	for (const h of state.hunks) counts[h.result] = (counts[h.result] ?? 0) + 1

	const tsv = [
		['id', 'path', 'line', 'kind', 'result', 'tests', 'note'].join('\t'),
		...state.hunks.map((h) =>
			[h.id, h.path, h.newStart, h.kind, h.result, h.tests.join(' ; '), h.note].join('\t'),
		),
	]

	writeFileSync(join(state.out, 'hunks.tsv'), `${tsv.join('\n')}\n`)

	const shownRows = rows.slice(0, 28)

	return [
		`## Proof: ${short(state.base)} vs ${short(state.change)}, ${state.hunks.length} hunks`,
		'',
		'| Hunk | Kind | Result | Tests |',
		'| --- | --- | --- | --- |',
		...shownRows,
		...(rows.length > shownRows.length ? [`| ${rows.length - shownRows.length} more rows | | | hunks.tsv |`] : []),
		'',
		`Results: ${Object.entries(counts)
			.map(([k, n]) => `${k} ${n}`)
			.join(', ')}.`,
		`Baseline failures left out: ${Object.values(state.baselines).reduce((n, b) => n + (b.failed?.length ?? 0), 0)}.`,
		`Browser files: ${state.browser.length > 0 ? state.browser.join(', ') : 'none'}.`,
		`Tree: ${state.clean ? 'same as at the start' : 'CHANGED, see git status'}.`,
		`Data: ${join(state.out, 'hunks.tsv')}, ${join(state.out, 'runs')}/`,
	].join('\n')
}

/** Ends a call that leaves work for the next call. */
function more(state) {
	const code = state.hunks.filter((x) => x.kind === 'code').length

	const left = state.hunks.filter((x) => !x.result).length

	console.log(`more: ${left} of ${code} code hunks left. Run the same command again.`)

	process.exit(3)
}

function main() {
	const args = parseArgs(process.argv.slice(2))

	if (!args.out) {
		console.error('Usage: node prove.mjs --out <dir> [--base <ref>] [--change <ref>] [--paths <a,b>] [--browser <a,b>] [--budget <s>] | --cleanup')

		process.exit(1)
	}

	const statePath = join(resolve(args.out), 'state.json')

	if (args.cleanup && !existsSync(statePath)) {
		console.error(`prove: ${statePath} does not exist, so no plan started and nothing needs a cleanup.`)

		process.exit(1)
	}

	let state

	try {
		if (!existsSync(statePath)) {
			// The plan can take the time of an install, so the first call ends after it.
			state = plan(args)

			if (state.hunks.some((h) => !h.result)) more(state)
		} else {
			state = JSON.parse(readFileSync(statePath, 'utf8'))
		}
	} catch (error) {
		console.error(`prove: ${error.message}. Run with --cleanup to end the plan.`)

		process.exit(1)
	}

	restorePending(state)

	if (args.cleanup) {
		finish(state)

		console.log(table(state))

		process.exit(state.clean ? 0 : 1)
	}

	const budget = Number(args.budget ?? 480) * 1000

	const started = Date.now()

	let units = 0

	try {
		for (;;) {
			const h = state.hunks.find((x) => !x.result)

			if (!h) break

			const known = state.baselines[h.path]

			if (units > 0 && Date.now() - started + (known?.seconds ?? 120) * 1000 > budget) {
				save(state)

				more(state)
			}

			units++

			const deadline = unitDeadline(started)

			unitEnd = deadline.end

			callCapped = deadline.capped

			if (!known) {
				state.baselines[h.path] = baseline(state, h.path)

				const b = state.baselines[h.path]

				if (b.error) {
					for (const x of state.hunks) {
						if (x.path === h.path && !x.result) Object.assign(x, { result: 'n/a', note: b.error })
					}
				}
			} else if (!h.found) {
				firstRun(state, h, known)
			} else {
				secondRun(state, h, known, null)
			}

			save(state)
		}
	} catch (error) {
		restorePending(state)

		save(state)

		if (error instanceof Interrupt) more(state)

		console.error(`prove: ${error.message}. Run with --cleanup to end the plan.`)

		process.exit(1)
	}

	finish(state)

	console.log(table(state))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
