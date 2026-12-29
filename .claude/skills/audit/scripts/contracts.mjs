#!/usr/bin/env node
/**
 * Lists the contract sentences of each scope of an audit, for the ledger of
 * the sweep.
 *
 * Usage: node contracts.mjs <work folder>
 *
 * Reads `<work>/plan.json`. For each scope, it reads each TSDoc comment, and
 * keeps each sentence once. An `@internal` comment is a contract too. So is
 * the comment of a value that the file does not export, because the scope
 * keeps it as it keeps an export. It leaves out the `@see` and
 * `@example` tags. It keeps `@param`, `@returns`, and `@throws`. It keeps a sentence with
 * no word of behavior too, because a filter by words drops real contracts,
 * such as a sentence that says what a hook is for. It writes the numbered list to
 * `<work>/contracts/<id>.txt` for the prompt of the sweep, and to
 * `<work>/contracts/<id>.json` for `coverage.mjs` and `record.mjs`.
 * Each entry has its number, its `path:line`, the name that the comment
 * documents, and the sentence. The name is the exported name when an
 * `export { ... }` clause gives one.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [work] = process.argv.slice(2)

if (!work) {
	console.error('Usage: node contracts.mjs <work folder>')
	process.exit(2)
}

const planPath = join(work, 'plan.json')

if (!existsSync(planPath)) {
	console.error(`contracts: ${planPath} does not exist. Write the plan first (SKILL.md §3).`)
	process.exit(2)
}

/** The tags whose text states no behavior of the code. `@param`, `@returns`, and `@throws` stay. */
const TAG = /^@(?:see|example|public|beta|alpha|packageDocumentation)\b/

/**
 * Gives the name that a comment documents, from the first code line after it.
 * `clauses` maps each local name that an `export { ... }` clause of the file
 * exports to its exported name.
 */
function owner(lines, after, parent, clauses) {
	for (let index = after; index < lines.length; index++) {
		const line = lines[index].trim()

		if (line === '' || line.startsWith('//') || line.startsWith('@')) continue

		const declared = line.match(
			/^export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|type|interface|class|enum)\s+(?:\[\s*)?([A-Za-z_$][\w$]*)/,
		)

		if (declared) return declared[1]

		const local = line.match(
			/^(?:async\s+)?(function\*?|const|let|type|interface|class|enum)\s+([A-Za-z_$][\w$]*)/,
		)

		// A local declaration that an `export { ... }` clause exports takes its
		// exported name.
		if (local && clauses.has(local[2])) return clauses.get(local[2])

		if (local) return local[2]

		const member = line.match(/^(?:readonly\s+)?['"]?([A-Za-z_$][\w$-]*)['"]?\??\s*:/)

		if (member) return parent ? `${parent}.${member[1]}` : member[1]

		return parent ?? '(module)'
	}

	return '(module)'
}

/** Maps each local name that an `export { ... }` clause exports to its exported name. */
function exportClauses(source) {
	const clauses = new Map()

	for (const [, list] of source.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}(?!\s*from)/gm)) {
		for (const item of list.split(',')) {
			const [local, exported = local] = item
				.trim()
				.replace(/^type\s+/, '')
				.split(/\s+as\s+/)

			if (local) clauses.set(local, exported)
		}
	}

	return clauses
}

/**
 * Splits the text of one comment into sentences, each with the line where it
 * starts. A blank row or a tag ends a paragraph. A sentence ends at a stop that
 * comes before a space and a capital, a backtick, a brace, or a parenthesis.
 */
function sentences(rows) {
	const paragraphs = []
	let current = null
	let skip = false

	for (const { line, content } of rows) {
		if (content === '' || content.startsWith('@')) {
			current = null
			skip = content.startsWith('@') && TAG.test(content)

			if (content === '' || skip) continue
		}

		if (skip) continue

		if (!current) {
			current = { text: '', starts: [] }
			paragraphs.push(current)
		}

		if (current.text) current.text += ' '

		current.starts.push({ offset: current.text.length, line })
		current.text += content.replace(/^@remarks\s*/, '')
	}

	const out = []

	for (const { text, starts } of paragraphs) {
		const stops = /[.!?](?=\s+[A-Z`{(@])/g
		let from = 0

		const push = (to) => {
			const sentence = text.slice(from, to).trim()

			if (sentence) {
				const lead = from + (text.slice(from).length - text.slice(from).trimStart().length)
				const line = starts.filter((start) => start.offset <= lead).at(-1).line

				out.push({ line, sentence })
			}
		}

		for (let match = stops.exec(text); match; match = stops.exec(text)) {
			push(match.index + 1)
			from = match.index + 1
		}

		push(text.length)
	}

	return out
}

const plan = JSON.parse(readFileSync(planPath, 'utf8'))
const folder = join(work, 'contracts')

mkdirSync(folder, { recursive: true })

const summary = []

for (const scope of plan.scopes) {
	const entries = []
	const seen = new Set()

	for (const path of scope.files) {
		const source = readFileSync(path, 'utf8')
		const lines = source.split('\n')
		const clauses = exportClauses(source)
		let parent

		for (let index = 0; index < lines.length; index++) {
			const declared = lines[index].match(/^(?:export\s+)?(?:type|interface)\s+([A-Za-z_$][\w$]*)/)

			if (declared) parent = declared[1]
			else if (/^}/.test(lines[index])) parent = undefined

			if (!lines[index].trim().startsWith('/**')) continue

			const rows = []
			let end = index

			for (; end < lines.length; end++) {
				const content = lines[end]
					.replace(/^\s*\/\*\*\s?/, '')
					.replace(/\s*\*\/\s*$/, '')
					.replace(/^\s*\*\s?/, '')
					// An `@internal` tag states no behavior, at the start or the end of
					// a row. A tag in the middle of a row is prose, and stays.
					.replace(/^@internal(?=\s|$)|\s@internal\s*$/g, '')
					.trim()

				rows.push({ line: end + 1, content })

				if (lines[end].includes('*/')) break
			}

			const name = owner(lines, end + 1, parent, clauses)

			index = end

			// A member that each mode of a union repeats with the same words, such as
			// the `onValueChange` of each mode, gets one ledger line. The key is the
			// member name and the sentence, so two members with the same words, such
			// as two `@defaultValue false`, keep a line each.
			const member = name.split('.').at(-1)

			for (const { line, sentence } of sentences(rows)) {
				const key = `${member}\u0000${sentence}`

				if (seen.has(key)) continue

				seen.add(key)
				entries.push({ path, line, export: name, sentence })
			}
		}
	}

	const numbered = entries.map((entry, index) => ({ n: index + 1, ...entry }))

	writeFileSync(join(folder, `${scope.id}.json`), `${JSON.stringify(numbered, null, '\t')}\n`)
	writeFileSync(
		join(folder, `${scope.id}.txt`),
		`${numbered
			.map((entry) => `${entry.n}. ${entry.path}:${entry.line} ${entry.export}: ${entry.sentence}`)
			.join('\n')}\n`,
	)

	summary.push(`${scope.id} ${numbered.length}`)
}

console.log(
	`contracts: wrote the contract sentences of each scope to ${folder} (${summary.join(', ')}).`,
)
