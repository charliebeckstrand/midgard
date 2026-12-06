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
 * and `coverage.unopened` is empty. Each failure names the fix, and the script
 * exits with 1.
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
				failures.push(`${path} of scope ${scope.id} is not in files. Add it to files with its line count, or take it out of the scope.`)
			}

			if (seen.has(path)) {
				failures.push(`${path} is in scopes ${seen.get(path)} and ${scope.id}. Keep it in one scope.`)
			}

			seen.set(path, scope.id)
		}
	}

	for (const path of listed) {
		if (!seen.has(path)) failures.push(`${path} is in no scope. Put it in exactly one scope.`)
	}

	const lines = plan.files.reduce((sum, file) => sum + file.lines, 0)

	if (failures.length === 0) {
		console.log(`coverage: the scopes (${plan.scopes.length}) hold all ${listed.size} files (${lines} lines), each file once.`)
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

		if (coverage.listed !== count) failures.push(`${scope.id}: coverage.listed is ${coverage.listed}, not ${count}. ${rerun}`)
		if (coverage.read !== count) failures.push(`${scope.id}: coverage.read is ${coverage.read}, not ${count}. ${rerun}`)
		if (coverage.unopened?.length) failures.push(`${scope.id}: coverage.unopened holds ${coverage.unopened.join(', ')}. ${rerun}`)
	}

	if (failures.length === 0) console.log(`coverage: each sweep (${plan.scopes.length}) read each file of its scope.`)
}

for (const failure of failures) console.error(`coverage: ${failure}`)

process.exit(failures.length === 0 ? 0 : 1)
