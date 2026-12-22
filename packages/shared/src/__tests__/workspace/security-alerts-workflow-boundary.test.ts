import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { workspaceRoot } from './roots'

// The `Security alerts` workflow writes the count of the open alerts of each
// kind, by severity, to a public log. A wrong count hides an open alert. These
// cases run the shell of the step, as the workflow file holds it, with a `gh`
// that gives fixed alerts.

const workflow = readFileSync(join(workspaceRoot, '.github/workflows/security-alerts.yml'), 'utf8')

/** The shell of the step of the workflow with `id`. */
function shell(id: string): string {
	const block = workflow.match(
		new RegExp(`^ {6}- id: ${id}\\n(?: {8}.*\\n)*? {8}run: \\|\\n((?: {10}.*\\n|\\n)+)`, 'm'),
	)

	return (block?.[1] ?? '').replaceAll(/^ {10}/gm, '')
}

/** The open alerts of each kind, as the alerts API of GitHub gives them. */
type Alerts = Partial<Record<'code-scanning' | 'secret-scanning' | 'dependabot', unknown[]>>

/**
 * Runs the step with a `gh` that answers each alerts request with the alerts
 * of its kind in `alerts`, and fails each request of a kind that `alerts`
 * does not hold. Gives the exit code and the log.
 */
function run(alerts: Alerts, token = 'token') {
	const folder = mkdtempSync(join(tmpdir(), 'security-alerts-'))

	for (const [kind, list] of Object.entries(alerts)) {
		writeFileSync(join(folder, `${kind}.json`), JSON.stringify(list))
	}

	// A shell function goes before a command on the path. The step calls
	// `gh api --paginate <path> --jq <filter>`: the kind is the segment of the
	// path before `/alerts`, and `--jq` writes raw strings.
	const gh = [
		'gh() {',
		'  local kind file',
		'  kind=$(sed -E "s#^repos/[^/]+/[^/]+/([^/]+)/alerts.*#\\1#" <<<"$3")',
		'  file="$ALERTS/$kind.json"',
		'  [ -f "$file" ] || { echo "HTTP 403" >&2; return 1; }',
		'  jq -r "$5" "$file"',
		'}',
		'',
	].join('\n')

	vi.stubEnv('ALERTS', folder)

	vi.stubEnv('GH_TOKEN', token)

	vi.stubEnv('REPO', 'owner/repo')

	const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', gh + shell('count')], {
		encoding: 'utf8',
	})

	return { status: result.status, log: result.stdout + result.stderr }
}

const code = (level: string | null, severity = 'warning') => ({
	rule: { security_severity_level: level, severity },
})

const dependabot = (severity: string) => ({ security_advisory: { severity } })

describe('the Security alerts workflow', () => {
	it('writes a count of 0 for each kind with no open alert', () => {
		const { status, log } = run({ 'code-scanning': [], 'secret-scanning': [], dependabot: [] })

		expect(status).toBe(0)

		expect(log).toBe('Code scanning: 0\nSecret scanning: 0\nDependabot: 0\n')
	})

	it('counts each kind by severity, in the order of the severity names', () => {
		const { status, log } = run({
			'code-scanning': [code('high'), code(null, 'note'), code('high')],
			'secret-scanning': [{}, {}],
			dependabot: [dependabot('low'), dependabot('critical')],
		})

		expect(status).toBe(0)

		expect(log).toBe(
			[
				'Code scanning: 3 (high 2, note 1)',
				'Secret scanning: 2 (secret 2)',
				'Dependabot: 2 (critical 1, low 1)',
				'',
			].join('\n'),
		)
	})

	it('fails, and writes no count, when a request fails', () => {
		const { status, log } = run({ 'code-scanning': [], dependabot: [] })

		expect(status).not.toBe(0)

		expect(log).not.toContain(':')
	})

	it('fails when the token is not set', () => {
		const { status, log } = run({}, '')

		expect(status).toBe(1)

		expect(log).toContain('SECURITY_ALERTS_TOKEN')
	})
})
