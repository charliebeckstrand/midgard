import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { workspaceRoot } from './roots'

// The `Seed` workflow holds its draw, its join, and its report as shell in the
// workflow file. A wrong diff seeds code that the pull request did not
// change, and a wrong report hides an edit that no test caught. These cases
// run the shell of each step, as the workflow file holds it.

const workflow = readFileSync(join(workspaceRoot, '.github/workflows/seed.yml'), 'utf8')

/** The shell of the step of the workflow with `id`. */
function shell(id: string): string {
	const block = workflow.match(
		new RegExp(`^ {6}- id: ${id}\\n(?: {8}.*\\n)*? {8}run: \\|\\n((?: {10}.*\\n|\\n)+)`, 'm'),
	)

	return (block?.[1] ?? '').replaceAll(/^ {10}/gm, '')
}

/**
 * Runs the step with `id` in `cwd` with the variables of `env`, and gives its
 * exit code and its outputs. `before` is shell that runs before the step.
 */
function step(id: string, cwd: string, env: Record<string, string>, before = '') {
	const output = join(mkdtempSync(join(tmpdir(), 'seed-')), 'output')

	writeFileSync(output, '')

	const all = { GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: `${output}.summary`, ...env }

	for (const [name, value] of Object.entries(all)) vi.stubEnv(name, value)

	const run = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', before + shell(id)], {
		cwd,
		encoding: 'utf8',
	})

	return { status: run.status, output: readFileSync(output, 'utf8') }
}

// A git hook exports `GIT_DIR` and other variables that point git at the
// repository of the hook. With them, git in a temporary folder works on that
// repository. `git rev-parse --local-env-vars` gives these variables, and each
// case removes them, for its own git and for the step that it runs.
const repositoryVars = execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' })
	.split('\n')
	.filter(Boolean)

beforeEach(() => {
	for (const name of repositoryVars) vi.stubEnv(name, undefined)
})

/** A repository with one commit of `base`, and a second commit that `change` makes. */
function repository(
	base: Record<string, string>,
	change: (git: (...args: string[]) => string, root: string) => void,
) {
	const root = mkdtempSync(join(tmpdir(), 'seed-repo-'))

	const git = (...args: string[]) =>
		execFileSync(
			'git',
			['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
			{
				cwd: root,
				encoding: 'utf8',
			},
		).trim()

	git('init', '-q')

	for (const [path, text] of Object.entries(base)) {
		mkdirSync(dirname(join(root, path)), { recursive: true })

		writeFileSync(join(root, path), text)
	}

	git('add', '-A')

	git('commit', '-q', '--no-verify', '-m', 'base')

	const from = git('rev-parse', 'HEAD')

	change(git, root)

	git('add', '-A')

	git('commit', '-q', '--no-verify', '-m', 'change')

	return {
		root,
		from,
		sha: git('rev-parse', 'HEAD'),
		seed: mkdtempSync(join(tmpdir(), 'seed-out-')),
	}
}

const src = 'packages/ui/src'

const lines = (count: number) =>
	Array.from({ length: count }, (_, index) => `line ${index + 1}\n`).join('')

// `step` runs the shell with `-e -o pipefail`, which is the shell of a step
// only under `shell: bash`.
it('runs each step of the Seed workflow with `shell: bash`', () => {
	expect(workflow).toMatch(/^ {4}defaults:\n {6}run:\n {8}shell: bash$/m)
})

describe('the draw of the Seed workflow', () => {
	it('gives the diff of each changed source file, and of no other file', () => {
		const { root, from, sha, seed } = repository(
			{
				[`${src}/hooks/use-a.ts`]: lines(10),
				[`${src}/hooks/use-cut.ts`]: lines(10),
				[`${src}/hooks/use-old.ts`]: lines(10),
				[`${src}/hooks/use-space.ts`]: lines(10),
				[`${src}/__tests__/hooks/use-a.test.ts`]: lines(3),
				'apps/docs/page.ts': lines(3),
			},
			(git, at) => {
				// Two changed lines, one of them by a removed space, one new blank
				// line, and one new space at the end of a line.
				writeFileSync(
					join(at, src, 'hooks/use-a.ts'),
					lines(10)
						.replace('line 2\n', 'line two\n')
						.replace('line 5\n', 'line 5\n\n')
						.replace('line 7\n', 'line7\n')
						.replace('line 9\n', 'line 9 \n'),
				)

				writeFileSync(join(at, src, 'hooks/use-cut.ts'), lines(9))

				writeFileSync(join(at, src, 'hooks/use-space.ts'), lines(10).replaceAll('line ', 'line  '))

				git('mv', `${src}/hooks/use-old.ts`, `${src}/hooks/use-new.ts`)

				writeFileSync(join(at, src, '__tests__/hooks/use-a.test.ts'), lines(4))

				writeFileSync(join(at, src, 'types.d.ts'), lines(2))

				writeFileSync(join(at, 'apps/docs/page.ts'), lines(4))
			},
		)

		const run = step('draw', root, { BASE: from, SHA: sha, SEED: seed })

		expect(run.status).toBe(0)

		const drawn = readFileSync(join(seed, 'draw.txt'), 'utf8').split('\n').filter(Boolean)

		expect([...drawn].sort()).toEqual([`${src}/hooks/use-a.ts`, `${src}/hooks/use-new.ts`])

		const a = drawn.indexOf(`${src}/hooks/use-a.ts`) + 1

		expect(readFileSync(join(seed, `${a}.diff`), 'utf8')).toMatch(
			/\n@@ -2 \+2 @@.*\n-line 2\n\+line two\n@@ -7 \+8 @@.*\n-line 7\n\+line7\n$/,
		)

		expect(run.output).toContain(
			`- File ${src}/hooks/use-a.ts, diff ${seed}/${a}.diff, at most 5 edits\n`,
		)

		expect(JSON.parse(run.output.match(/^paths=(.*)$/m)?.[1] ?? '[]')).toEqual(drawn)
	})

	it('takes 3 files, and the same 3 files on a second run', () => {
		const { root, from, sha, seed } = repository({ 'README.md': 'a\n' }, (_, at) => {
			mkdirSync(join(at, src), { recursive: true })

			for (const name of ['a', 'b', 'c', 'd', 'e'])
				writeFileSync(join(at, src, `${name}.ts`), lines(2))
		})

		const draw = () => {
			step('draw', root, { BASE: from, SHA: sha, SEED: seed })

			return readFileSync(join(seed, 'draw.txt'), 'utf8')
		}

		const first = draw()

		expect(first.split('\n').filter(Boolean)).toHaveLength(3)

		expect(draw()).toBe(first)
	})

	it('gives no task when the pull request changes no source file of ui', () => {
		const { root, from, sha, seed } = repository({ 'README.md': 'a\n' }, (_, at) => {
			writeFileSync(join(at, 'README.md'), 'b\n')
		})

		const run = step('draw', root, { BASE: from, SHA: sha, SEED: seed })

		expect(run.status).toBe(0)

		expect(run.output).toBe('')
	})
})

describe('the join of the Seed workflow', () => {
	it('keeps only the edits of a drawn file', () => {
		const { root, seed } = repository({ 'a.ts': 'a\n' }, (_, at) =>
			writeFileSync(join(at, 'a.ts'), 'b\n'),
		)

		const edits = [
			{ path: 'a.ts', find: '\tif (a) {\n\t\treturn b', replace: 'c', bug: 'x' },
			{ path: 'a.test.ts', find: 'b', replace: 'c', bug: 'y' },
		]

		const run = step('mutants', root, {
			SEED: seed,
			PATHS: '["a.ts"]',
			EDITS: JSON.stringify({ edits }),
		})

		expect(run.output).toBe('written=true\n')

		expect(JSON.parse(readFileSync(join(seed, 'mutants.json'), 'utf8'))).toEqual([edits[0]])
	})

	// The seeder gives its edits only as the structured output of the action,
	// which Claude Code encodes. A JSON file that the agent wrote itself can
	// hold a raw tab in a string (run 49751123196).
	it('reads the edits from the structured output of the seeder', () => {
		expect(workflow).toMatch(/^ {6}- id: seeder\n/m)

		expect(workflow).toMatch(/^ {10}EDITS: \$\{\{ steps\.seeder\.outputs\.structured_output \}\}$/m)

		expect(workflow).toMatch(/^ {12}--json-schema '\{.*"edits".*\}'$/m)

		expect(workflow).toMatch(/^ {12}--allowedTools "Read,StructuredOutput"$/m)
	})

	it('puts back each file that the test removal step removed', () => {
		const { root, seed } = repository({ 'a.test.ts': 'a\n' }, (_, at) =>
			writeFileSync(join(at, 'a.ts'), 'b\n'),
		)

		rmSync(join(root, 'a.test.ts'))

		step('mutants', root, { SEED: seed, PATHS: '[]', EDITS: '' })

		expect(readFileSync(join(root, 'a.test.ts'), 'utf8')).toBe('a\n')
	})

	it('writes no file when the seeder gave no structured output', () => {
		const { root, seed } = repository({ 'a.ts': 'a\n' }, (_, at) =>
			writeFileSync(join(at, 'a.ts'), 'b\n'),
		)

		expect(step('mutants', root, { SEED: seed, PATHS: '[]', EDITS: '' }).output).toBe('')
	})
})

describe('the survivors of the Seed workflow', () => {
	const hunk = (result: string, find: string) => ({
		id: 'm1',
		path: `${src}/a.ts`,
		newStart: 1,
		kind: 'mutant',
		find,
		replace: 'x',
		bug: 'b',
		result,
		tests: [],
		note: '',
	})

	function survivors(hunks: unknown[]) {
		const seed = mkdtempSync(join(tmpdir(), 'seed-out-'))

		mkdirSync(join(seed, 'out'))

		writeFileSync(join(seed, 'out/state.json'), JSON.stringify({ hunks }))

		const run = step('survivors', seed, { SEED: seed })

		return { run, edits: JSON.parse(readFileSync(join(seed, 'survivors.json'), 'utf8')) }
	}

	it('gives the browser run each edit that survived, as an edit', () => {
		const { run, edits } = survivors([
			hunk('assertion', 'a'),
			hunk('survived', 'b'),
			hunk('n/a', 'c'),
		])

		expect(run.output).toBe('written=true\n')

		expect(edits).toEqual([{ path: `${src}/a.ts`, find: 'b', replace: 'x', bug: 'b' }])
	})

	it('starts no browser run when no edit survived', () => {
		const { run, edits } = survivors([hunk('assertion', 'a')])

		expect(run.status).toBe(0)

		expect(run.output).toBe('')

		expect(edits).toEqual([])
	})

	// A failed browser run must not skip the report, which then gives each
	// survivor of the direct tests as an edit with no result.
	it('runs the survivors with the direct browser tests, and reports when that run fails', () => {
		expect(workflow).toMatch(
			/^ {6}- id: playwright\n {8}if: steps\.survivors\.outputs\.written\n {8}continue-on-error: true\n/m,
		)

		expect(workflow).toMatch(
			/^ {6}- if: steps\.playwright\.outcome == 'success'\n {8}continue-on-error: true\n/m,
		)

		expect(workflow).toMatch(
			/^ {12}node \.claude\/skills\/prove\/scripts\/prove\.mjs --mutants "\$SEED\/survivors\.json" --browser direct --out "\$SEED\/browser" /m,
		)
	})
})

describe('the report of the Seed workflow', () => {
	const edit = (result: string | null, bug: string) => ({
		path: `${src}/hooks/use-a.ts`,
		newStart: 4,
		find: '\tif (a < b) {\n\t\treturn a',
		replace: '\tif (a <= b) {\n\t\treturn a',
		bug,
		result,
	})

	const comment = (id: number, login: string) => ({
		id,
		user: { login },
		body: '<!-- seed -->\nold',
	})

	/**
	 * Runs the report on `hunks`, with a stub of `gh`. The stub answers the
	 * list call with `comments`, through the `--jq` filter of the call. With
	 * `null`, the list call fails, and the step must fail with it. `again` is
	 * the hunks of the browser run, when it ran.
	 */
	function report(
		hunks: unknown[],
		comments: unknown[] | null = [],
		again: unknown[] | null = null,
	) {
		const seed = mkdtempSync(join(tmpdir(), 'seed-out-'))

		mkdirSync(join(seed, 'out'))

		mkdirSync(join(seed, 'bin'))

		writeFileSync(join(seed, 'out/state.json'), JSON.stringify({ hunks }))

		if (again) {
			mkdirSync(join(seed, 'browser'))

			writeFileSync(join(seed, 'browser/state.json'), JSON.stringify({ hunks: again }))
		}

		if (comments) writeFileSync(join(seed, 'comments.json'), JSON.stringify(comments))

		writeFileSync(
			join(seed, 'bin/gh'),
			`#!/bin/bash\necho "$*" >> "${seed}/gh.log"\ncase "$*" in *--paginate*) jq -r "\${@: -1}" "${seed}/comments.json" ;; esac\n`,
		)

		chmodSync(join(seed, 'bin/gh'), 0o755)

		writeFileSync(join(seed, 'gh.log'), '')

		const run = step(
			'report',
			seed,
			{
				SEED: seed,
				PR: '7',
				REPO: 'o/r',
				SHA: '0123456789abcdef',
				RUN: 'https://example.test/run',
			},
			'export PATH="$SEED/bin:$PATH"\n',
		)

		expect(run.status === 0).toBe(comments !== null)

		return {
			comment: readFileSync(join(seed, 'comment.md'), 'utf8'),
			calls: readFileSync(join(seed, 'gh.log'), 'utf8').split('\n').filter(Boolean).slice(1),
		}
	}

	it('writes a comment with each edit that survived, as a diff', () => {
		const survivor = edit('survived', 'With a equal to b, the branch runs.')

		const { comment, calls } = report(
			[
				{ ...edit('assertion', 'caught'), find: 'caught' },
				survivor,
				{ ...edit('crash', 'crashed'), find: 'crashed' },
				{ ...edit(null, 'did not run'), find: 'not run' },
			],
			[],
			[survivor],
		)

		expect(comment).toContain('**Seeded bugs: 1 of 4 survived, 2 with no result**')

		expect(comment).toContain(
			`<code>${src}/hooks/use-a.ts:4</code> With a equal to b, the branch runs.`,
		)

		expect(comment).toContain(
			'~~~diff\n- \tif (a < b) {\n- \t\treturn a\n+ \tif (a <= b) {\n+ \t\treturn a\n~~~',
		)

		expect(comment).not.toContain('crashed')

		expect(comment).toContain('`.claude/skills/workflow/ci.md` §3 gives the next step.')

		expect(calls).toEqual([expect.stringMatching(/^pr comment 7 --repo o\/r --body-file /)])
	})

	it('writes no comment when a test caught each edit', () => {
		expect(report([edit('assertion', 'caught')]).calls).toEqual([])
	})

	it('updates its comment of an earlier run, also when a test caught each edit', () => {
		const earlier = [comment(41, 'github-actions[bot]'), comment(42, 'a-person')]

		const { comment: body, calls } = report([edit('assertion', 'caught')], earlier)

		expect(body).toContain('**Seeded bugs: 0 of 1 survived**')

		expect(calls).toEqual([
			expect.stringMatching(/^api --method PATCH repos\/o\/r\/issues\/comments\/41 /),
		])
	})

	it('takes the result of the browser run for an edit that survived the direct tests', () => {
		const caught = { ...edit('survived', 'caught by a browser test'), find: 'caught' }

		const kept = { ...edit('survived', 'no browser result'), find: 'kept' }

		const { comment } = report(
			[edit('assertion', 'caught'), caught, kept],
			[],
			[
				{ ...caught, result: 'assertion' },
				{ ...kept, result: 'n/a' },
			],
		)

		expect(comment).toContain('**Seeded bugs: 0 of 3 survived, 1 with no result**')

		expect(comment).not.toContain('caught by a browser test')

		expect(comment).toMatch(
			/the browser run gave no result for them.*\n\n<details>.*no browser result/,
		)
	})

	it('gives no result for a survivor of the direct tests when the browser run did not start', () => {
		const { comment, calls } = report([edit('survived', 'not run'), edit('assertion', 'caught')])

		expect(comment).toContain('**Seeded bugs: 0 of 2 survived, 1 with no result**')

		expect(comment).toMatch(/the browser run gave no result for them.*\n\n<details>.*not run/)

		expect(comment).not.toMatch(/A test caught each edit|ran again/)

		expect(calls).toEqual([expect.stringMatching(/^pr comment 7 /)])
	})

	it('gives a survivor of the browser run as an edit that survived', () => {
		const survivor = edit('survived', 'caught by a browser test')

		const { comment } = report([survivor], [], [{ ...survivor, result: 'survived' }])

		expect(comment).toContain(
			'ran again with the direct browser tests of its file, if it has some.',
		)

		expect(comment).toContain('**Seeded bugs: 1 of 1 survived**')

		expect(comment).not.toContain('gave no result')
	})

	it('writes no comment when it cannot read the comments of the pull request', () => {
		expect(report([edit('survived', 'not caught')], null).calls).toEqual([])
	})
})
