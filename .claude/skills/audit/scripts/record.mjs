#!/usr/bin/env node
/**
 * Builds the sheets and the record of an audit from the JSON of its passes.
 *
 * Usage:
 *   node record.mjs fold <work folder>
 *   node record.mjs write <work folder> <record path>
 *
 * `fold` joins the judge sheets (`<work>/sheets/judge-*.json`), puts the
 * result of each locate call (`locate-*.json`) in place of its `UNLOCATED`
 * claim, and applies each overturn sheet (`overturn*.json`). A refuted finding
 * leaves each group and each step; a step that then closes no row, a group
 * with no member, and a question that gates no step go too. It writes
 * `<work>/sheets/folded.json`, which is the input of the merge call.
 *
 * `write` reads `<work>/plan.json`, the sweeps, `folded.json`, and the merge
 * and settle sheets when they exist, and writes the record. With one scope and
 * no merge sheet, it numbers the groups, steps, and questions again (`B01-G1`
 * to `M1`, `B01-S1` to `S1`, `B01-Q1` to `Q1`). Each table cell comes from a
 * field of the JSON: the script writes no verdict, severity, reach, or kind
 * that an agent did not return.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [command, work, out] = process.argv.slice(2)

if (!['fold', 'write'].includes(command) || !work || (command === 'write' && !out)) {
	console.error('Usage: node record.mjs fold <work folder> | node record.mjs write <work folder> <record path>')
	process.exit(2)
}

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sheets = join(work, 'sheets')
const sheetFiles = (prefix) =>
	existsSync(sheets)
		? readdirSync(sheets)
				.filter((name) => name.startsWith(prefix) && name.endsWith('.json'))
				.sort()
				.map((name) => read(join(sheets, name)))
		: []

function fail(message) {
	console.error(`record: ${message}`)
	process.exit(1)
}

function fold() {
	const judges = sheetFiles('judge-')

	if (judges.length === 0) fail(`${sheets} holds no judge-*.json. Run the judge calls with these output paths.`)

	const sheet = { findings: [], groups: [], steps: [], questions: [], ruledOut: [], leads: [], unlocated: [] }

	for (const judge of judges) {
		for (const key of Object.keys(sheet)) sheet[key].push(...(judge[key] ?? []))
	}

	for (const locate of sheetFiles('locate-')) {
		for (const finding of locate.findings ?? []) {
			const index = sheet.findings.findIndex((row) => row.id === finding.id)
			const located = { ...finding, blind: false }

			if (index === -1) sheet.findings.push(located)
			else sheet.findings[index] = located

			if (finding.verdict === 'UNLOCATED') {
				sheet.ruledOut.push({ id: finding.id, guard: `Not located by the judge or the locate call: ${finding.intent ?? 'no place named'}` })
			}
		}

		for (const key of ['groups', 'steps', 'questions', 'ruledOut', 'leads']) sheet[key].push(...(locate[key] ?? []))
	}

	sheet.unlocated = sheet.findings.filter((row) => row.verdict === 'UNLOCATED' && row.blind !== false).map((row) => row.id)

	const refuted = new Set()

	for (const overturn of sheetFiles('overturn')) {
		for (const result of overturn.findings ?? []) {
			const finding = sheet.findings.find((row) => row.id === result.id)

			if (!finding) fail(`overturn names ${result.id}, which no judge or locate sheet holds.`)

			finding.overturn = result.overturn
			if (result.severity) finding.severity = result.severity
			if (result.priorArt) finding.priorArt = result.priorArt
			if (result.known !== undefined) finding.known = result.known

			if (result.overturn?.result === 'REFUTED') {
				refuted.add(result.id)
				sheet.ruledOut.push({ id: result.id, guard: `Overturn: ${result.overturn.reason}` })
			}
		}
	}

	sheet.findings = sheet.findings.filter((row) => !refuted.has(row.id))
	sheet.groups = sheet.groups
		.map((group) => ({ ...group, members: group.members.filter((id) => !refuted.has(id)) }))
		.filter((group) => group.members.length > 0)
	sheet.steps = sheet.steps
		.map((step) => ({ ...step, closes: step.closes.filter((id) => !refuted.has(id)) }))
		.filter((step) => step.closes.length > 0)

	const gates = new Set(sheet.steps.flatMap((step) => String(step.gate ?? '').match(/[A-Z0-9]+-Q\d+|\bQ\d+/g) ?? []))
	sheet.questions = sheet.questions.filter((question) => gates.has(question.id))

	writeFileSync(join(sheets, 'folded.json'), `${JSON.stringify(sheet, null, '\t')}\n`)
	console.log(`record: folded ${judges.length} judge sheets; ${sheet.findings.length} findings stay, ${refuted.size} refuted by the overturn.`)
}

const cell = (value) =>
	String(value ?? '')
		.replaceAll('|', '\\|')
		.replaceAll('\n', ' ')
const table = (head, rows) =>
	[`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`)].join('\n')
const count = (values) => {
	const counts = new Map()

	for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)

	return [...counts].map(([value, n]) => `${value} ${n}`).join(', ') || 'none'
}
const list = (items) => (items.length === 0 ? 'None.' : items.map((item) => `- ${item}`).join('\n'))

function write() {
	const plan = read(join(work, 'plan.json'))
	const foldedPath = join(sheets, 'folded.json')

	if (!existsSync(foldedPath)) fail(`${foldedPath} does not exist. Run "node record.mjs fold ${work}" first.`)

	for (const key of ['area', 'mode', 'date', 'notes']) {
		if (!plan[key]) fail(`plan.json has no ${key}. Add it (SKILL.md §3).`)
	}

	const folded = read(foldedPath)
	const sweeps = plan.scopes.map((scope) => ({ scope, sweep: read(join(work, 'sweep', `${scope.id}.json`)) }))
	const claims = new Map(sweeps.flatMap(({ sweep }) => sweep.claims.map((claim) => [claim.id, claim])))
	const merge = existsSync(join(sheets, 'merge.json')) ? read(join(sheets, 'merge.json')) : null
	const settle = existsSync(join(sheets, 'settle.json')) ? read(join(sheets, 'settle.json')) : null

	let { groups, steps, questions } = folded
	const groupOf = new Map(folded.findings.map((finding) => [finding.id, finding.group]))

	if (merge) {
		groups = merge.groups
		steps = merge.steps
		questions = merge.questions

		for (const row of merge.findings ?? []) groupOf.set(row.id, row.group)
	} else if (plan.scopes.length === 1) {
		const renumber = (id) => String(id ?? '').replace(/\b[A-Z]\d+-([GSQ])(\d+)\b/g, (_, kind, n) => `${kind === 'G' ? 'M' : kind}${n}`)
		const deep = (value) => JSON.parse(renumber(JSON.stringify(value)))

		groups = deep(groups)
		steps = deep(steps)
		questions = deep(questions)

		for (const [id, group] of groupOf) groupOf.set(id, renumber(group))
	} else {
		fail(`the audit has ${plan.scopes.length} scopes and ${sheets} holds no merge.json. Run the merge call (SKILL.md §5.5).`)
	}

	if (settle) {
		for (const step of settle.steps ?? []) {
			const index = steps.findIndex((row) => row.id === step.id)

			if (index === -1) steps.push(step)
			else steps[index] = step
		}
	}

	const findings = folded.findings.filter((finding) => finding.verdict !== 'REFUTED' && finding.verdict !== 'UNLOCATED')
	const refutedByJudge = folded.findings.filter((finding) => finding.verdict === 'REFUTED')
	const answers = plan.answers ?? {}
	const fileCount = plan.files.length
	const lineCount = plan.files.reduce((sum, file) => sum + file.lines, 0)
	const claimCount = claims.size
	const open = findings.length
	const severity = (finding) => finding.severity?.level

	const sections = []

	sections.push(
		`# Audit: ${plan.area}, ${plan.date}`,
		`Mode \`${plan.mode}\`. Scopes ${plan.scopes.length}, files ${fileCount}, lines ${lineCount}, claims ${claimCount}. Open findings: ${open}.`,
	)

	sections.push(
		'## Scope',
		plan.notes.scope ?? fail('plan.json notes has no scope. Say what the area holds and what it leaves out, and why.'),
		table(
			['Scope', 'Theme', 'Files', 'Lines', 'Claims'],
			sweeps.map(({ scope, sweep }) => [
				scope.id,
				scope.theme ?? '',
				scope.files.length,
				scope.files.reduce((sum, path) => sum + (plan.files.find((file) => file.path === path)?.lines ?? 0), 0),
				sweep.claims.length,
			]),
		),
	)

	const passes = [
		['Sweep', `${fileCount} files`, `${claimCount} claims`],
		['Judge', `${claimCount} claims`, count(folded.findings.map((finding) => finding.verdict))],
	]
	const located = folded.findings.filter((finding) => finding.blind === false)

	if (located.length) passes.push(['Locate', `${located.length} claims`, count(located.map((finding) => finding.verdict))])

	const overturned = folded.findings.filter((finding) => finding.overturn).concat(folded.ruledOut.filter((row) => row.guard.startsWith('Overturn:')))

	if (overturned.length) {
		passes.push([
			'Overturn',
			`${overturned.length} findings`,
			count(overturned.map((finding) => finding.overturn?.result ?? 'REFUTED')),
		])
	}

	if (merge) passes.push(['Merge', `${folded.groups.length} groups`, `${groups.length} groups, ${steps.length} steps`])
	if (settle) passes.push(['Settle', `${Object.keys(answers).length} answers`, `${settle.steps?.length ?? 0} steps`])

	sections.push(
		'## Method',
		plan.notes.method ?? fail('plan.json notes has no method. Give the intent sources, the consumer roots, the digest source, the coverage result, and each deviation.'),
		table(['Pass', 'In', 'Out'], passes),
	)

	sections.push(
		'## Findings',
		`By severity: ${count(findings.map(severity))}. By reach: ${count(findings.map((finding) => finding.reach?.class))}. By kind: ${count(findings.map((finding) => finding.kind))}.`,
		'Status: `◯ OPEN`; `✅ RESOLVED (#NNN)` after the fix pull request merges; `✖ DROPPED` with the reason of the reader.',
		table(
			['Row', 'File', 'Symbol', 'Verdict', 'Severity', 'Reach', 'Kind', 'Group', 'Status'],
			findings.map((finding) => {
				const claim = claims.get(finding.id) ?? {}

				return [
					finding.id,
					`\`${claim.file ?? ''}\``,
					`\`${claim.symbol ?? ''}\``,
					finding.verdict,
					severity(finding),
					finding.reach?.class,
					finding.kind,
					groupOf.get(finding.id),
					'◯ OPEN',
				]
			}),
		),
	)

	sections.push(
		'## Mechanisms',
		...findings.map((finding) => {
			const claim = claims.get(finding.id) ?? {}
			const notBlind = finding.blind === false ? ' Not judged blind: a locate call judged it with its evidence.' : ''

			return [
				`### ${finding.id}`,
				`- File: \`${claim.file ?? ''}\` (\`${claim.symbol ?? ''}\`)`,
				`- Mechanism:\n${(finding.mechanism ?? []).map((line) => `  - \`${line}\``).join('\n')}`,
				`- Trigger: ${finding.trigger ?? claim.trigger ?? ''}`,
				`- Documented intent: ${finding.intent ?? ''}`,
				`- Reach: ${[`${finding.reach?.class ?? ''}.`, ...(finding.reach?.sites ?? []).map((site) => `\`${site}\``), `Search: ${finding.reach?.search ?? ''}`].join(' ')}`,
				`- Severity: ${severity(finding) ?? ''}. ${finding.severity?.reason ?? ''}${notBlind}`,
				`- Prior art: ${finding.priorArt ?? ''}${finding.known ? ' (known)' : ''}`,
			].join('\n')
		}),
	)

	if (plan.mode === 'unit') {
		const lensLines = sweeps.flatMap(({ sweep }) => sweep.lensLines ?? [])
		const contractLines = sweeps.flatMap(({ sweep }) => sweep.contractLines ?? [])

		sections.push(
			'## Lens and contract lines',
			table(
				['Lens', 'Result', 'Guards or claims'],
				lensLines.map((line) => [
					line.lens,
					line.result,
					line.claims?.length ? line.claims.join(', ') : line.result === 'n/a' ? line.reason : (line.paths ?? []).map((path) => `${path.path}: ${path.guard}`).join('; '),
				]),
			),
			table(
				['Contract', 'Result', 'Code or claims'],
				contractLines.map((line) => [line.sentence, line.result, line.claims?.length ? line.claims.join(', ') : (line.code ?? []).join('; ')]),
			),
		)
	}

	sections.push('## Root-cause groups', list(groups.map((group) => `${group.id}: ${group.cause} Members: ${group.members.join(', ')}.`)))

	sections.push(
		'## Recommended resolution',
		steps.length === 0
			? 'None.'
			: steps
					.map((step) =>
						[
							`### ${step.id}`,
							`- Change: ${step.change}`,
							`- Rows closed: ${step.closes.join(', ')}`,
							`- Files: ${step.files.map((file) => `\`${file}\``).join(', ')}`,
							`- Order: ${step.order}`,
							`- Depends on: ${step.dependsOn?.length ? step.dependsOn.join(', ') : 'none'}`,
							`- Gate: ${step.gate}`,
							`- Test seam: ${step.seam}`,
						].join('\n'),
					)
					.join('\n\n'),
	)

	sections.push(
		'## Open questions',
		questions.length === 0
			? 'None.'
			: questions
					.map((question) =>
						[
							`### ${question.id}`,
							`- Question: ${question.question}`,
							`- Axes: ${question.axes}`,
							`- Recommended: ${question.recommended}`,
							`- Answer: ${answers[question.id] ?? 'open'}`,
						].join('\n'),
					)
					.join('\n\n'),
	)

	const guarded = new Set(folded.ruledOut.map((row) => row.id))
	const ruledOut = [
		...refutedByJudge.filter((finding) => !guarded.has(finding.id)).map((finding) => `${finding.id}: ${finding.intent ?? ''}`),
		...folded.ruledOut.map((row) => `${row.id}: ${row.guard}`),
	]

	sections.push('## Ruled out', list(ruledOut))

	const leads = [
		...sweeps.flatMap(({ scope, sweep }) => (sweep.leads ?? []).map((lead) => `\`${lead.path}\`: ${lead.note} (sweeper, ${scope.id})`)),
		...folded.leads.map((lead) => `\`${lead.path}\`: ${lead.note} (verifier)`),
		...(merge?.leads ?? []).map((lead) => `\`${lead.path}\`: ${lead.note} (verifier, merge)`),
		...(plan.leads ?? []).map((lead) => `\`${lead.path}\`: ${lead.note} (${lead.source ?? 'caller'})`),
	]

	sections.push('## Surfaced, not judged', list(leads))

	writeFileSync(out, `${sections.join('\n\n')}\n`)
	console.log(`record: wrote ${out} with ${open} open rows.`)
}

if (command === 'fold') fold()
else write()
