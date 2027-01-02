import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { workspaceRoot } from './roots'

// The `Preview` workflow selects its apps from the picker, a comment with one
// checkbox for each app. The `Preview tick` run of a checkbox reads its file
// from `main`, so no run of a pull request examines that path before it merges.
// These cases run the shell of each step, as the workflow file holds it, with a
// `gh` that gives fixed answers.

const workflow = readFileSync(join(workspaceRoot, '.github/workflows/preview.yml'), 'utf8')

const tickWorkflow = readFileSync(join(workspaceRoot, '.github/workflows/preview-tick.yml'), 'utf8')

/** The shell of the step with `id`, which one of the two workflows holds. */
function shell(id: string): string {
	const block = (workflow + tickWorkflow).match(
		new RegExp(`^ {6}- id: ${id}\\n(?: {8}.*\\n)*? {8}run: \\|\\n((?: {10}.*\\n|\\n)+)`, 'm'),
	)

	return (block?.[1] ?? '').replaceAll(/^ {10}/gm, '')
}

/**
 * Runs the step with `id` with the variables of `env`. `answers` holds the JSON
 * that `gh api` gives for each path after the name of the repository, and a
 * request with no answer fails. Gives the exit code, the outputs, and the
 * requests that write.
 */
function step(
	id: string,
	{
		env = {},
		answers = {},
		cwd = workspaceRoot,
	}: { env?: Record<string, string>; answers?: Record<string, unknown>; cwd?: string },
) {
	const folder = mkdtempSync(join(tmpdir(), 'preview-'))

	for (const [path, answer] of Object.entries(answers)) {
		const file = join(folder, 'answers', `${path}.json`)

		mkdirSync(dirname(file), { recursive: true })

		writeFileSync(file, JSON.stringify(answer))
	}

	for (const name of ['output', 'writes']) writeFileSync(join(folder, name), '')

	// A shell function goes before a command on the path. A request with a
	// method or a field writes, and `--jq` writes raw strings.
	const gh = `gh() {
		local path='' filter=. method='' field=''
		shift
		while [ $# -gt 0 ]; do
			case "$1" in
				--paginate | --silent) ;;
				--jq) filter=$2; shift ;;
				--method) method=$2; shift ;;
				--raw-field) field+="\${field:+ }$2"; method=\${method:-POST}; shift ;;
				*) path=\${1#repos/owner/repo/} ;;
			esac
			shift
		done
		if [ -n "$method" ]; then
			jq -nc --arg method "$method" --arg path "$path" --arg field "$field" '$ARGS.named' >> "$FOLDER/writes"
			echo '{"id":7}' | jq -r "$filter"
			return
		fi
		[ -f "$FOLDER/answers/$path.json" ] || { echo "HTTP 404 $path" >&2; return 1; }
		jq -r "$filter" "$FOLDER/answers/$path.json"
	}
	`

	const all = {
		FOLDER: folder,
		GITHUB_OUTPUT: join(folder, 'output'),
		GITHUB_REPOSITORY: 'owner/repo',
		PR: '1',
		...env,
	}

	for (const [name, value] of Object.entries(all)) vi.stubEnv(name, value)

	const run = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', gh + shell(id)], {
		cwd,
		encoding: 'utf8',
	})

	return {
		status: run.status,
		output: readFileSync(join(folder, 'output'), 'utf8'),
		writes: readFileSync(join(folder, 'writes'), 'utf8')
			.split('\n')
			.filter(Boolean)
			.map((line): { method: string; path: string; field: string } => JSON.parse(line)),
	}
}

const bot = { login: 'github-actions[bot]' }

/** A picker that ticks `ticked` and no other app. */
const picker = (...ticked: string[]) =>
	[
		'<!-- preview -->',
		'**Previews**',
		'',
		...['docs', 'numbers', 'places', 'vinyl'].map(
			(app) =>
				`- [${ticked.includes(app) ? 'x' : ' '}] ${app}${app === 'places' ? ' (needs sign-in)' : ''}`,
		),
	].join('\n')

/** The apps that a picker body ticks, and the apps that it lists. */
function read(body: string | undefined) {
	const rows = [...(body ?? '').matchAll(/^- \[([ x])\] (\S+)(.*)$/gm)]

	return {
		ticked: rows.filter((row) => row[1] === 'x').map((row) => row[2]),
		listed: rows.map((row) => row[2]),
		gated: rows.filter((row) => row[3]?.includes('needs sign-in')).map((row) => row[2]),
	}
}

describe('the picker of the Preview workflow', () => {
	const pick = (...files: string[]) =>
		step('picker', {
			env: { ID: '' },
			answers: { 'pulls/1/files': files.map((filename) => ({ filename })) },
		})

	it('lists the docs site and each folder of apps', () => {
		const { status, writes, output } = pick('README.md')

		expect(status).toBe(0)

		expect(writes).toMatchObject([{ method: 'POST', path: 'issues/1/comments' }])

		expect(output).toBe('id=7\n')

		const { listed, ticked } = read(writes[0]?.field)

		expect(listed).toEqual(
			expect.arrayContaining(['docs', 'elections', 'numbers', 'places', 'vinyl']),
		)

		expect(ticked).toEqual([])
	})

	it('ticks each app that the pull request changes, and the docs site for ui', () => {
		const { writes } = pick(
			'apps/vinyl/README.md',
			'apps/vinyl/app/route.ts',
			'packages/ui/src/index.ts',
			'packages/shared/src/apps/numbers/a.ts',
		)

		expect(read(writes[0]?.field).ticked).toEqual(['docs', 'vinyl'])
	})

	it('names the apps whose pages need a sign-in', () => {
		const { gated } = read(pick('README.md').writes[0]?.field)

		expect(gated).toEqual(expect.arrayContaining(['admin', 'picks', 'places']))

		for (const open of ['docs', 'elections', 'numbers']) expect(gated).not.toContain(open)
	})

	it('keeps the ticks of a picker that exists, and adds a new app', () => {
		const cwd = mkdtempSync(join(tmpdir(), 'preview-apps-'))

		for (const app of ['new', 'numbers', 'places', 'vinyl']) {
			mkdirSync(join(cwd, 'apps', app), { recursive: true })
		}

		const { writes } = step('picker', {
			cwd,
			env: { ID: '5' },
			answers: { 'issues/comments/5': { body: picker('places').replaceAll('\n', '\r\n') } },
		})

		expect(writes).toMatchObject([{ method: 'PATCH', path: 'issues/comments/5' }])

		expect(read(writes[0]?.field)).toMatchObject({
			ticked: ['places'],
			listed: ['docs', 'new', 'numbers', 'places', 'vinyl'],
		})
	})

	it('finds only a picker that the job token wrote', () => {
		const comments = [
			{ id: 3, user: { login: 'person' }, body: picker() },
			{ id: 4, user: bot, body: '**Preview of docs** at https://a.trycloudflare.com' },
			{ id: 5, user: bot, body: picker() },
		]

		expect(step('find', { answers: { 'issues/1/comments': comments } }).output).toBe('id=5\n')

		expect(step('find', { answers: { 'issues/1/comments': [] } }).output).toBe('id=\n')
	})
})

describe('the apps that the Preview workflow examines', () => {
	it('takes the apps that a dispatch names', () => {
		const { output } = step('apps', { env: { NAMED: 'docs vinyl', STOP: 'false', ID: '5' } })

		expect(output).toBe('picker=5\napps=["docs","vinyl"]\n')
	})

	const event = (env: Record<string, string>, answers: Record<string, unknown> = {}) =>
		step('apps', { env: { NAMED: '', STOP: 'false', ...env }, answers })

	it('takes each ticked app for a push', () => {
		const answers = { 'issues/comments/5': { body: picker('docs', 'vinyl') } }

		expect(event({ ID: '5' }, answers).output).toBe('picker=5\napps=["docs","vinyl"]\n')

		expect(event({ ID: '' }).output).toBe('picker=\napps=[]\n')
	})

	it('takes each ticked app and each live app for a stop, also with no picker', () => {
		const answers = {
			'issues/comments/5': { body: picker('docs', 'vinyl') },
			'issues/1/comments': [
				{ user: bot, body: '**Preview of docs** at https://a.trycloudflare.com' },
				{ user: bot, body: '**Preview of numbers** at https://b.trycloudflare.com' },
				{ user: bot, body: '~~Preview of places~~ ended (commit abc).' },
				{ user: { login: 'person' }, body: '**Preview of admin** at a' },
			],
		}

		expect(event({ ID: '5', STOP: 'true' }, answers).output).toBe(
			'picker=5\napps=["docs","numbers","vinyl"]\n',
		)

		expect(event({ ID: '', STOP: 'true' }, answers).output).toBe(
			'picker=\napps=["docs","numbers"]\n',
		)
	})

	it('fails, and names no app, when it cannot read the picker', () => {
		const { status, output } = event({ ID: '5' })

		expect(status).not.toBe(0)

		expect(output).toBe('')
	})
})

describe('the job of an app of the Preview workflow', () => {
	const pull = {
		state: 'open',
		head: { sha: 'abc', repo: { full_name: 'owner/repo' } },
	}

	const head = (APP: string, change: object = {}) =>
		step('head', {
			env: { APP, PICKER: '5' },
			answers: {
				'pulls/1': { ...pull, ...change },
				'issues/comments/5': { body: picker('docs', 'places') },
			},
		})

	it.each(['docs', 'places'])('serves the head commit for the ticked app %s', (app) => {
		expect(head(app).output).toBe('sha=abc\n')
	})

	it.each([
		['the app has no tick', 'vinyl', {}],
		['a ticked app only starts with the name', 'place', {}],
		['the pull request is closed', 'docs', { state: 'closed' }],
		['the head is in a fork', 'docs', { head: { sha: 'abc', repo: { full_name: 'a/repo' } } }],
	])('serves nothing when %s', (_, app, change) => {
		const { status, output } = head(app, change)

		expect(status).toBe(0)

		expect(output).toBe('')
	})

	// A label that went while the app built comes back.
	it('writes the address, and puts the label back', () => {
		const { output, writes } = step('comment', {
			env: { APP: 'docs', MINUTES: '60', SHA: 'abcdef123', URL: 'https://a.trycloudflare.com' },
		})

		expect(output).toBe('id=7\n')

		expect(writes).toMatchObject([
			{
				path: 'issues/1/comments',
				field: expect.stringContaining(
					'**Preview of docs** at https://a.trycloudflare.com, commit abcdef1.',
				),
			},
			{ path: 'issues/1/labels', field: 'labels[]=preview' },
		])
	})

	it('removes the label only when no preview is live', () => {
		const end = (body: string) =>
			step('label', { answers: { 'issues/1/comments': [{ id: 4, user: bot, body }] } }).writes

		expect(end('~~Preview of docs~~ ended (commit abc).')).toMatchObject([
			{ method: 'DELETE', path: 'issues/1/labels/preview' },
		])

		expect(end('**Preview of docs** at https://a.trycloudflare.com')).toEqual([])
	})
})

describe('the Preview tick workflow', () => {
	const edit = (before: string, after: string) =>
		step('tick', { env: { MAIN: 'main', BEFORE: before, AFTER: after } })

	const dispatch = (apps: string) => ({
		method: 'POST',
		path: 'actions/workflows/preview.yml/dispatches',
		field: `ref=main inputs[pr]=1 inputs[apps]=${apps}`,
	})

	it('puts the label back and starts the apps of a new tick', () => {
		expect(edit(picker('docs'), picker('docs', 'places', 'vinyl')).writes).toEqual([
			{ method: 'POST', path: 'issues/1/labels', field: 'labels[]=preview' },
			dispatch('places vinyl'),
		])
	})

	it('examines the app of a removed tick, and writes no label', () => {
		expect(edit(picker('docs', 'vinyl'), picker('docs')).writes).toEqual([dispatch('vinyl')])
	})

	it('starts nothing when an edit changes only the line endings', () => {
		const { status, writes } = edit(picker('docs'), picker('docs').replaceAll('\n', '\r\n'))

		expect(status).toBe(0)

		expect(writes).toEqual([])
	})

	// The run has the token of `main`. The `if` is its only check of who wrote the
	// comment: without it, any person could start a build with their own comment.
	it('reads only a picker that the job token wrote, and checks out no code', () => {
		expect(tickWorkflow).toContain(`    if: >-
      github.event.issue.pull_request
      && github.event.issue.state == 'open'
      && github.event.comment.user.login == 'github-actions[bot]'
      && startsWith(github.event.comment.body, '<!-- preview -->')
    runs-on`)

		expect(tickWorkflow).not.toContain('uses:')
	})
})

// The label can be gone while an app builds, so a close needs none. The job of a
// stop event serves nothing only because it skips the `head` step.
it('stops the previews on a close with no label, and on the removal of the label', () => {
	expect(workflow).toContain(
		"        && (github.event.action == 'closed'\n          || github.event.label.name == 'preview'\n",
	)

	expect(workflow).toContain(
		"        if: steps.head.outputs.sha || github.event.action == 'unlabeled'\n",
	)

	expect(workflow).toContain(
		"      - id: head\n        if: github.event.action != 'unlabeled' && github.event.action != 'closed'\n",
	)
})
