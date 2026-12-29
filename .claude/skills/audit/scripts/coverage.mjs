#!/usr/bin/env node
/**
 * Checks the coverage of an audit with code, not by eye.
 *
 * Usage:
 *   node coverage.mjs plan <work folder>
 *   node coverage.mjs sweep <work folder>
 *
 * `plan` checks `<work>/plan.json`: each file of `files` is in exactly one
 * scope, each scope file is in `files`, and the scope lists sum to the list.
 * `sweep` checks each `<work>/sweep/<id>.json` against its scope:
 * `coverage.listed` and `coverage.read` equal the count of files of the scope,
 * and `coverage.unopened` is empty. In a `unit` audit, `sweep` also checks the
 * ledger against `<work>/contracts/<id>.json`, which `contracts.mjs` writes:
 * each contract sentence has exactly one line, a `kept` line names what the
 * sweep checked in at most 12 words, a `broken` line names a claim of the
 * sweep, and an `untestable` line gives a reason. Each failure names the
 * fix, and the script exits with 1.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const [mode, work] = process.argv.slice(2)

if (!['plan', 'sweep'].includes(mode) || !work) {
	console.error('Usage: node coverage.mjs plan|sweep <work folder>')
	process.exit(2)
}

const planPath = join(work, 'plan.json')

if (!existsSync(planPath)) {
	console.error(`coverage: ${planPath} does not exist. Write the plan first (SKILL.md §3).`)
	process.exit(2)
}

const plan = JSON.parse(readFileSync(planPath, 'utf8'))
const failures = []

if (mode === 'plan') {
	const listed = new Set(plan.files.map((file) => file.path))
	const seen = new Map()

	for (const scope of plan.scopes) {
		for (const path of scope.files) {
			if (!listed.has(path)) {
				failures.push(
					`${path} of scope ${scope.id} is not in files. Add it to files with its line count, or take it out of the scope.`,
				)
			}

			if (seen.has(path)) {
				failures.push(
					`${path} is in scopes ${seen.get(path)} and ${scope.id}. Keep it in one scope.`,
				)
			}

			seen.set(path, scope.id)
		}
	}

	for (const path of listed) {
		if (!seen.has(path)) failures.push(`${path} is in no scope. Put it in exactly one scope.`)
	}

	const lines = plan.files.reduce((sum, file) => sum + file.lines, 0)

	if (failures.length === 0) {
		console.log(
			`coverage: the scopes (${plan.scopes.length}) hold all ${listed.size} files (${lines} lines), each file once.`,
		)
	}
} else {
	for (const scope of plan.scopes) {
		const path = join(work, 'sweep', `${scope.id}.json`)

		if (!existsSync(path)) {
			failures.push(`${path} does not exist. Run the sweep of ${scope.id} with this output path.`)
			continue
		}

		const { coverage } = JSON.parse(readFileSync(path, 'utf8'))
		const count = scope.files.length
		const rerun = `Run the sweep of ${scope.id} again.`

		if (!coverage) {
			failures.push(`${path} has no coverage. ${rerun}`)
			continue
		}

		if (coverage.listed !== count)
			failures.push(`${scope.id}: coverage.listed is ${coverage.listed}, not ${count}. ${rerun}`)
		if (coverage.read !== count)
			failures.push(`${scope.id}: coverage.read is ${coverage.read}, not ${count}. ${rerun}`)
		if (coverage.unopened?.length)
			failures.push(
				`${scope.id}: coverage.unopened holds ${coverage.unopened.join(', ')}. ${rerun}`,
			)

		if (plan.mode === 'unit')
			checkLedger(
				scope.id,
				path,
				`Resume the sweep of ${scope.id} with SendMessage, and ask it to fix the ledger (SKILL.md §4.3).`,
			)
	}

	if (failures.length === 0)
		console.log(
			`coverage: each sweep (${plan.scopes.length}) read each file of its scope${plan.mode === 'unit' ? ', and gave one ledger line for each contract sentence' : ''}.`,
		)
}

/**
 * Checks the ledger of one sweep. A ledger line is `<n> kept`,
 * `<n> broken <claim id>[ <claim id> ...]`, or `<n> untestable <reason>`.
 */
function checkLedger(id, path, fix) {
	const contractsPath = join(work, 'contracts', `${id}.json`)

	if (!existsSync(contractsPath)) {
		failures.push(
			`${contractsPath} does not exist. Run "node .claude/skills/audit/scripts/contracts.mjs ${work}" before the sweep, and give the list to the sweep.`,
		)
		return
	}

	const contracts = JSON.parse(readFileSync(contractsPath, 'utf8'))
	const sweep = JSON.parse(readFileSync(path, 'utf8'))
	const claims = new Set((sweep.claims ?? []).map((claim) => claim.id))
	const lines = new Map()

	for (const line of sweep.ledger ?? []) {
		const match = String(line).match(/^(\d+) (kept|broken|untestable)(?: (.+))?$/)

		if (!match) {
			failures.push(
				`${id}: the ledger line "${line}" is not "<n> kept <what you checked>", "<n> broken <claim id>", or "<n> untestable <reason>". ${fix}`,
			)
			continue
		}

		const [, n, result, rest] = match

		if (lines.has(n)) failures.push(`${id}: contract ${n} has two ledger lines. ${fix}`)

		lines.set(n, result)

		if (result === 'kept' && !rest)
			failures.push(
				`${id}: the kept line of contract ${n} does not name what the sweep checked. ${fix}`,
			)
		if (result === 'kept' && rest && rest.split(/\s+/).length > 12)
			failures.push(`${id}: the kept line of contract ${n} is longer than 12 words. ${fix}`)
		if (result === 'untestable' && !rest)
			failures.push(`${id}: the untestable line of contract ${n} gives no reason. ${fix}`)

		if (result === 'broken') {
			const ids = rest ? rest.split(/[ ,]+/).filter(Boolean) : []

			if (ids.length === 0)
				failures.push(`${id}: the broken line of contract ${n} names no claim. ${fix}`)

			for (const claim of ids) {
				if (!claims.has(claim))
					failures.push(
						`${id}: the broken line of contract ${n} names ${claim}, which is not a claim of the sweep. ${fix}`,
					)
			}
		}
	}

	const missing = contracts
		.filter((contract) => !lines.has(String(contract.n)))
		.map((contract) => contract.n)
	const extra = [...lines.keys()].filter(
		(n) => !contracts.some((contract) => String(contract.n) === n),
	)

	if (missing.length)
		failures.push(
			`${id}: contracts ${missing.join(', ')} of ${contractsPath} have no ledger line. ${fix}`,
		)
	if (extra.length)
		failures.push(
			`${id}: the ledger holds contracts ${extra.join(', ')}, which ${contractsPath} does not list. ${fix}`,
		)
}

for (const failure of failures) console.error(`coverage: ${failure}`)

process.exit(failures.length === 0 ? 0 : 1)
