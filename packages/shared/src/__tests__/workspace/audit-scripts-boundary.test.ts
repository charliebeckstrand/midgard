import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { rewrapMarkdown } from '../../../scripts/markdown/rewrap'
import { workspaceRoot } from './roots'

// The audit skill moves the data between its passes with these scripts, so
// that a hand copy cannot leak evidence to a blind judge or drop a claim from
// the record. Each case builds a work folder from fixture JSON.

const SCRIPTS = join(workspaceRoot, '.claude', 'skills', 'audit', 'scripts')

const FILES = ['src/a.ts', 'src/b.ts']

function claim(id: string, extra: Record<string, unknown> = {}) {
	return {
		id,
		file: 'src/a.ts',
		symbol: 'a',
		trigger: 'The user presses Enter.',
		wrongResult: 'Nothing opens.',
		contract: 'The TSDoc says that Enter opens.',
		lens: 'keyboard',
		evidence: { lines: ['src/a.ts:3 open()'], trace: 't', severity: 'low', fix: 'f' },
		...extra,
	}
}

function finding(id: string, group: string, verdict = 'CONFIRMED') {
	return {
		id,
		verdict,
		mechanism: ['src/a.ts:3 const id = `tab`'],
		trigger: 't',
		intent: 'i',
		reach: { class: 'none', sites: [], search: 's' },
		severity: verdict === 'UNLOCATED' ? null : { level: 'low', reason: 'r' },
		kind: verdict === 'UNLOCATED' ? null : 'correctness',
		group,
		priorArt: 'NONE',
		known: false,
		overturn: null,
	}
}

function step(id: string, closes: string[], gate = 'none') {
	return {
		id,
		change: 'c',
		closes,
		files: ['src/a.ts'],
		order: 'o',
		dependsOn: [],
		gate,
		seam: 's',
	}
}

/** A work folder with one scope, its sweep, and the given judge sheet. */
function work(claims: unknown[], judge: Record<string, unknown>): string {
	const dir = mkdtempSync(join(tmpdir(), 'audit-'))

	mkdirSync(join(dir, 'sweep'))
	mkdirSync(join(dir, 'sheets'))
	writeFileSync(
		join(dir, 'plan.json'),
		JSON.stringify({
			area: 'src',
			mode: 'area',
			date: '2026-12-06',
			topic: 'SRC',
			files: FILES.map((path) => ({ path, lines: 10 })),
			scopes: [{ id: 'B01', theme: 't', files: FILES }],
			notes: { scope: 's', method: 'm' },
		}),
	)
	writeFileSync(
		join(dir, 'sweep', 'B01.json'),
		JSON.stringify({
			scope: 'B01',
			coverage: { listed: 2, read: 2, unopened: [] },
			claims,
			leads: [],
		}),
	)
	writeFileSync(
		join(dir, 'sheets', 'judge-B01.json'),
		JSON.stringify({ scopes: ['B01'], ruledOut: [], leads: [], ...judge }),
	)

	return dir
}

function run(command: string, ...args: string[]) {
	return spawnSync(command, args, { encoding: 'utf8' })
}

function record(dir: string): string {
	execFileSync('node', [join(SCRIPTS, 'record.mjs'), 'fold', dir])
	execFileSync('node', [join(SCRIPTS, 'record.mjs'), 'write', dir, join(dir, 'record.md')])

	return readFileSync(join(dir, 'record.md'), 'utf8')
}

describe('coverage.mjs', () => {
	it('fails when a file of the plan is in no scope, and names the fix', () => {
		const dir = work([], { findings: [] })
		const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8'))

		plan.scopes[0].files = ['src/a.ts']
		writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))

		const result = run('node', join(SCRIPTS, 'coverage.mjs'), 'plan', dir)

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('src/b.ts is in no scope. Put it in exactly one scope.')
	})

	it('fails on a sweep that did not read each file of its scope', () => {
		const dir = work([], { findings: [] })

		writeFileSync(
			join(dir, 'sweep', 'B01.json'),
			JSON.stringify({
				scope: 'B01',
				coverage: { listed: 2, read: 1, unopened: ['src/b.ts'] },
				claims: [],
			}),
		)

		const result = run('node', join(SCRIPTS, 'coverage.mjs'), 'sweep', dir)

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('B01: coverage.read is 1, not 2. Run the sweep of B01 again.')
	})
})

describe('contracts.mjs and the ledger', () => {
	const SOURCE = [
		'/** Props for {@link Box}. */',
		'export type BoxProps = {',
		'	/**',
		'	 * The size of the box.',
		'	 * @defaultValue 3',
		'	 */',
		'	size?: number',
		'	/** Fires when the box opens. Never fires for a close. */',
		'	onOpen?: () => void',
		'}',
		'',
		'type Held = {',
		'	/** Fires when the box opens. Never fires for a close. */',
		'	onOpen?: () => void',
		'}',
		'',
		'/** @internal Reads a flag. It builds a set only once. */',
		'function read() {}',
		'',
		'/**',
		' * A box. It clips its content only while its height moves.',
		' * @internal',
		' */',
		'export function Inner() {}',
		'',
		'/**',
		' * A box.',
		' *',
		' * @remarks',
		' * A focus ring at the edge shows in full when it is at rest.',
		' * @see {@link Inner}',
		' */',
		'export function Box() {}',
		'/**',
		' * Reads the size.',
		' * @param box - The box.',
		' * @returns The size, never `undefined`.',
		' */',
		'export function size(box) {',
		'	/** Runs once on mount. */',
		'	useEffect(() => {})',
		'	return (',
		'		box',
		'	)',
		'}',
		'export type Other = {',
		'	/** @defaultValue 3 */',
		'	count?: number',
		'}',
		'/** Closes the box. A bare @internal in prose stays. */',
		'const Close = () => {}',
		'/** The keys that the box owns. An `@internal` key is not in the list. @internal */',
		'type Owned = {}',
		'export { Close as BoxClose }',
	].join('\n')

	/** A `unit` work folder whose one scope holds `src/a.ts`, with its contract list. */
	function unit(ledger: string[], claims: unknown[] = []): string {
		const dir = work(claims, { findings: [] })
		const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8'))

		plan.mode = 'unit'
		plan.files = [{ path: 'src/a.ts', lines: 54 }]
		plan.scopes[0].files = ['src/a.ts']
		writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
		mkdirSync(join(dir, 'src'))
		writeFileSync(join(dir, 'src', 'a.ts'), SOURCE)
		execFileSync('node', [join(SCRIPTS, 'contracts.mjs'), dir], { cwd: dir })

		const sweep = JSON.parse(readFileSync(join(dir, 'sweep', 'B01.json'), 'utf8'))

		writeFileSync(
			join(dir, 'sweep', 'B01.json'),
			JSON.stringify({ ...sweep, coverage: { listed: 1, read: 1, unopened: [] }, ledger }),
		)

		return dir
	}

	it('lists each TSDoc sentence once, with its path, line, and owner, and also the internal and local comments', () => {
		const dir = unit([])

		expect(readFileSync(join(dir, 'contracts', 'B01.txt'), 'utf8')).toBe(
			[
				'1. src/a.ts:1 BoxProps: Props for {@link Box}.',
				'2. src/a.ts:4 BoxProps.size: The size of the box.',
				'3. src/a.ts:5 BoxProps.size: @defaultValue 3',
				'4. src/a.ts:8 BoxProps.onOpen: Fires when the box opens.',
				'5. src/a.ts:8 BoxProps.onOpen: Never fires for a close.',
				'6. src/a.ts:17 read: Reads a flag.',
				'7. src/a.ts:17 read: It builds a set only once.',
				'8. src/a.ts:21 Inner: A box.',
				'9. src/a.ts:21 Inner: It clips its content only while its height moves.',
				'10. src/a.ts:27 Box: A box.',
				'11. src/a.ts:30 Box: A focus ring at the edge shows in full when it is at rest.',
				'12. src/a.ts:35 size: Reads the size.',
				'13. src/a.ts:36 size: @param box - The box.',
				'14. src/a.ts:37 size: @returns The size, never `undefined`.',
				'15. src/a.ts:40 (module): Runs once on mount.',
				'16. src/a.ts:47 Other.count: @defaultValue 3',
				'17. src/a.ts:50 BoxClose: Closes the box.',
				'18. src/a.ts:50 BoxClose: A bare @internal in prose stays.',
				'19. src/a.ts:52 Owned: The keys that the box owns.',
				'20. src/a.ts:52 Owned: An `@internal` key is not in the list.',
				'',
			].join('\n'),
		)
	})

	it('passes a ledger with one line for each sentence', () => {
		const dir = unit(
			[
				'1 kept Box props',
				'2 kept size prop',
				'3 kept size default',
				'4 broken B01-C01',
				'5 untestable advice to the consumer',
				'6 kept flag read',
				'7 kept set built once',
				'8 kept Inner',
				'9 kept motion clip; moving and at rest',
				'10 kept Box',
				'11 kept box, its wrapper; open and at rest',
				'12 kept size',
				'13 kept box argument',
				'14 kept return value',
				'15 kept effect',
				'16 kept count default',
				'17 kept close',
				'18 kept bare tag kept as prose',
				'19 kept owned keys',
				'20 kept internal keys left out',
			],
			[claim('B01-C01')],
		)
		const result = run('node', join(SCRIPTS, 'coverage.mjs'), 'sweep', dir)

		expect(result.stderr).toBe('')

		expect(result.status).toBe(0)
	})

	it('fails a ledger that misses a sentence or names a claim that the sweep lacks', () => {
		const dir = unit([
			'1 kept',
			'2 kept one two three four five six seven eight nine ten eleven twelve thirteen',
			'3 untestable',
			'4 broken B01-C09',
			'5 kept b',
			'6 kept c',
		])
		const result = run('node', join(SCRIPTS, 'coverage.mjs'), 'sweep', dir)

		expect(result.status).toBe(1)

		expect(result.stderr).toContain(
			'B01: contracts 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20 of',
		)

		expect(result.stderr).toContain(
			'the kept line of contract 1 does not name what the sweep checked',
		)

		expect(result.stderr).toContain('the kept line of contract 2 is longer than 12 words')

		expect(result.stderr).toContain('names B01-C09, which is not a claim of the sweep')

		expect(result.stderr).toContain('the untestable line of contract 3 gives no reason')
	})

	it('fails a ledger line of the wrong form, a second line, and a number that the list lacks', () => {
		const lines = Array.from({ length: 20 }, (_, index) => `${index + 1} kept x`)
		const dir = unit([...lines, '2 kept y', '21 kept z', 'kept all'])
		const result = run('node', join(SCRIPTS, 'coverage.mjs'), 'sweep', dir)

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('contract 2 has two ledger lines')

		expect(result.stderr).toContain('the ledger holds contracts 21, which')

		expect(result.stderr).toContain('the ledger line "kept all" is not')
	})

	it('fails a unit sweep when the contract list does not exist', () => {
		const dir = unit([])

		rmSync(join(dir, 'contracts'), { recursive: true })

		const result = run('node', join(SCRIPTS, 'coverage.mjs'), 'sweep', dir)

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('Run "node .claude/skills/audit/scripts/contracts.mjs')
	})

	it('keeps the ledger from the judge, and gives it to the record with its sentence', () => {
		const dir = unit(
			[
				'1 kept a',
				'2 kept b',
				'3 kept c',
				'4 kept d',
				'5 kept e',
				'6 kept f',
				'7 kept g',
				'8 kept h',
				'9 kept i',
				'10 kept j',
				'11 broken B01-C01',
				'12 kept k',
				'13 kept l',
				'14 kept m',
				'15 kept n',
				'16 kept o',
				'17 kept p',
				'18 kept q',
				'19 kept r',
				'20 kept s',
			],
			[claim('B01-C01')],
		)

		expect(run(join(SCRIPTS, 'strip.sh'), dir, 'B01').status).toBe(0)

		expect(JSON.parse(readFileSync(join(dir, 'blind', 'B01.json'), 'utf8'))).not.toHaveProperty(
			'ledger',
		)

		writeFileSync(
			join(dir, 'sheets', 'judge-B01.json'),
			JSON.stringify({
				scopes: ['B01'],
				findings: [finding('B01-C01', 'independent')],
				groups: [],
				steps: [],
				questions: [],
				ruledOut: [],
				leads: [],
			}),
		)

		expect(record(dir)).toContain(
			'| B01-11 | src/a.ts:30 Box: A focus ring at the edge shows in full when it is at rest. | broken | B01-C01 |',
		)
	})

	it('fails to write a unit record when the contract list of a scope does not exist', () => {
		const dir = unit(['11 broken B01-C01'], [claim('B01-C01')])

		writeFileSync(
			join(dir, 'sheets', 'judge-B01.json'),
			JSON.stringify({
				scopes: ['B01'],
				findings: [finding('B01-C01', 'independent')],
				groups: [],
				steps: [],
				questions: [],
				ruledOut: [],
				leads: [],
			}),
		)
		rmSync(join(dir, 'contracts'), { recursive: true })
		execFileSync('node', [join(SCRIPTS, 'record.mjs'), 'fold', dir])

		const result = run('node', join(SCRIPTS, 'record.mjs'), 'write', dir, join(dir, 'record.md'))

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('B01.json does not exist, so the ledger has no sentences')
	})
})

describe('strip.sh', () => {
	it('writes the claims with no evidence to a folder that holds no sweep', () => {
		const dir = work([claim('B01-C01')], { findings: [] })

		expect(run(join(SCRIPTS, 'strip.sh'), dir, 'B01').status).toBe(0)

		const blind = JSON.parse(readFileSync(join(dir, 'blind', 'B01.json'), 'utf8'))

		expect(blind.claims[0]).not.toHaveProperty('evidence')
	})

	it.each([
		'see a.ts:3',
		'see Dockerfile:12',
		'line 3 opens it',
		'Line 3 opens it',
		'see #L3',
		'a.ts (3) opens it',
	])('fails on a line reference outside the evidence: %s', (text) => {
		const dir = work([claim('B01-C01', { trigger: text })], { findings: [] })
		const result = run(join(SCRIPTS, 'strip.sh'), dir, 'B01')

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('claim B01-C01')
	})
})

describe('digest.sh', () => {
	// A git hook exports `GIT_DIR` and other variables that point git at the repository of
	// the hook, so each case removes them, for its own git and for the script.
	const repositoryVars = execFileSync('git', ['rev-parse', '--local-env-vars'], {
		encoding: 'utf8',
	})
		.split('\n')
		.filter(Boolean)

	beforeEach(() => {
		for (const name of repositoryVars) vi.stubEnv(name, undefined)
	})

	/** A clone whose origin holds `main` and one branch for each record copy. */
	function repo(copies: { branch: string; path: string; row: string; time: number }[]): string {
		const root = mkdtempSync(join(tmpdir(), 'digest-'))

		const origin = join(root, 'origin.git')

		const clone = join(root, 'clone')

		const git = (...args: string[]) =>
			execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
				cwd: clone,
				encoding: 'utf8',
			})

		execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
		execFileSync('git', ['clone', '-q', origin, clone], { stdio: 'ignore' })
		git('checkout', '-q', '-b', 'main')
		git('commit', '-q', '--allow-empty', '-m', 'base')
		git('push', '-q', 'origin', 'main')

		for (const copy of copies) {
			git('checkout', '-q', '-B', copy.branch, 'main')
			mkdirSync(join(clone, 'audits'), { recursive: true })
			writeFileSync(
				join(clone, copy.path),
				`| ID | Status |\n| --- | --- |\n| B01-C01 | ${copy.row} |\n`,
			)
			git('add', '.')
			// The script sorts the copies by the commit time.
			vi.stubEnv('GIT_COMMITTER_DATE', `${copy.time} +0000`)
			git('commit', '-q', '-m', copy.branch)
			vi.stubEnv('GIT_COMMITTER_DATE', undefined)
			git('push', '-q', 'origin', copy.branch)
		}

		return clone
	}

	it('skips a record whose newest copy has no open row, also when an older copy is open', () => {
		const clone = repo([
			{ branch: 'old', path: 'audits/X-AUDIT.md', row: '◯ OPEN', time: 1_700_000_000 },
			{ branch: 'new', path: 'audits/X-AUDIT.md', row: '✓ FIXED', time: 1_700_000_100 },
			{ branch: 'other', path: 'audits/Y-AUDIT.md', row: '◯ OPEN', time: 1_700_000_050 },
		])

		const result = spawnSync('bash', [join(SCRIPTS, 'digest.sh'), 'audits'], {
			cwd: clone,
			encoding: 'utf8',
		})

		expect(result.status).toBe(0)

		expect(result.stdout.trim().split('\n')).toEqual([
			expect.stringMatching(/ audits\/Y-AUDIT\.md origin\/other$/),
		])
	})
})

describe('record.mjs', () => {
	it('gives the groups and steps of a locate call ids that the judge did not use', () => {
		const dir = work([claim('B01-C01'), claim('B01-C02')], {
			findings: [finding('B01-C01', 'B01-G1'), finding('B01-C02', 'independent', 'UNLOCATED')],
			groups: [{ id: 'B01-G1', cause: 'judge cause', members: ['B01-C01'] }],
			steps: [step('B01-S1', ['B01-C01'])],
			questions: [],
			unlocated: ['B01-C02'],
		})

		writeFileSync(
			join(dir, 'sheets', 'locate-B01-C02.json'),
			JSON.stringify({
				findings: [finding('B01-C02', 'B01-G1')],
				groups: [{ id: 'B01-G1', cause: 'locate cause', members: ['B01-C02'] }],
				steps: [step('B01-S1', ['B01-C02'])],
				questions: [],
			}),
		)

		const text = record(dir)

		expect(text).toContain('- M1: judge cause')

		expect(text).toContain('- M2: locate cause')

		expect(text.match(/^### S1$/gm)).toHaveLength(1)

		expect(text.match(/^### S2$/gm)).toHaveLength(1)

		expect(text).toContain('| Judge | 2 claims | CONFIRMED 1, UNLOCATED 1 |')

		expect(text).toContain('Not judged blind')
	})

	it('refuses to write a record while a claim is left unlocated', () => {
		const dir = work([claim('B01-C01')], {
			findings: [finding('B01-C01', 'independent', 'UNLOCATED')],
			groups: [],
			steps: [],
			questions: [],
			unlocated: ['B01-C01'],
		})

		execFileSync('node', [join(SCRIPTS, 'record.mjs'), 'fold', dir])

		const result = run('node', join(SCRIPTS, 'record.mjs'), 'write', dir, join(dir, 'record.md'))

		expect(result.status).toBe(1)

		expect(result.stderr).toContain('B01-C01 UNLOCATED. Run a locate call')
	})

	it('drops a refuted finding, its step, and the question that gated only that step', () => {
		const dir = work([claim('B01-C01'), claim('B01-C02')], {
			findings: [finding('B01-C01', 'independent'), finding('B01-C02', 'independent')],
			groups: [],
			steps: [step('B01-S1', ['B01-C01'], 'B01-Q1'), step('B01-S2', ['B01-C02'])],
			questions: [{ id: 'B01-Q1', question: 'q', axes: 'a', recommended: 'r' }],
		})

		writeFileSync(
			join(dir, 'sheets', 'overturn.json'),
			JSON.stringify({
				findings: [{ id: 'B01-C01', overturn: { result: 'REFUTED', reason: 'deliberate' } }],
			}),
		)

		const text = record(dir)

		expect(text).toContain('- B01-C01: Overturn: deliberate')

		expect(text).not.toMatch(/^### S1$/m)

		expect(text).not.toMatch(/^### Q1$/m)

		expect(text).toMatch(/^### S2$/m)
	})

	it('drops each `dependsOn` id of a step that the overturn removed', () => {
		const dir = work([claim('B01-C01'), claim('B01-C02')], {
			findings: [finding('B01-C01', 'independent'), finding('B01-C02', 'independent')],
			groups: [],
			steps: [
				step('B01-S1', ['B01-C01']),
				{ ...step('B01-S2', ['B01-C02']), dependsOn: ['B01-S1'] },
			],
			questions: [],
		})

		writeFileSync(
			join(dir, 'sheets', 'overturn.json'),
			JSON.stringify({
				findings: [{ id: 'B01-C01', overturn: { result: 'REFUTED', reason: 'deliberate' } }],
			}),
		)

		execFileSync('node', [join(SCRIPTS, 'record.mjs'), 'fold', dir])

		const folded = JSON.parse(readFileSync(join(dir, 'sheets', 'folded.json'), 'utf8'))

		expect(
			folded.steps.map((s: { id: string; dependsOn: string[] }) => [s.id, s.dependsOn]),
		).toEqual([['B01-S2', []]])
	})

	it('applies a settle step and an answer under the ids of a one-scope record', () => {
		const dir = work([claim('B01-C01')], {
			findings: [finding('B01-C01', 'independent')],
			groups: [],
			steps: [step('B01-S1', ['B01-C01'], 'B01-Q1')],
			questions: [{ id: 'B01-Q1', question: 'q', axes: 'a', recommended: 'r' }],
		})
		const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8'))

		writeFileSync(
			join(dir, 'plan.json'),
			JSON.stringify({ ...plan, answers: { 'B01-Q1': 'Yes, but only on phones.' } }),
		)
		writeFileSync(
			join(dir, 'sheets', 'settle.json'),
			JSON.stringify({
				steps: [{ ...step('B01-S1', ['B01-C01'], 'B01-Q1'), change: 'settled change' }],
			}),
		)

		const text = record(dir)

		expect(text.match(/^### S1$/gm)).toHaveLength(1)

		expect(text).toContain('- Change: settled change')

		expect(text).toContain('- Answer: Yes, but only on phones.')
	})

	it('puts each sentence of the prose on its own line', () => {
		const dir = work([claim('B01-C01')], {
			findings: [{ ...finding('B01-C01', 'independent'), intent: 'It opens. It closes.' }],
			groups: [],
			steps: [],
			questions: [],
		})
		const text = record(dir)

		expect(text).toContain('- Documented intent: It opens.\n  It closes.')

		expect(rewrapMarkdown(text)).toBe(text)
	})

	it('fences a quoted line that holds a backtick', () => {
		const dir = work([claim('B01-C01')], {
			findings: [finding('B01-C01', 'independent')],
			groups: [],
			steps: [],
			questions: [],
		})

		expect(record(dir)).toContain('  - `` src/a.ts:3 const id = `tab` ``')
	})
})
