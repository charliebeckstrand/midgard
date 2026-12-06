#!/usr/bin/env node
/**
 * Lists the contract sentences of each scope of an audit, for the ledger of
 * the sweep.
 *
 * Usage: node contracts.mjs <work folder>
 *
 * Reads `<work>/plan.json`. For each scope, it reads the TSDoc of each file,
 * and keeps each sentence that states a behavior (`sweeper.md` §3.3): a
 * result, a limit, a default, or a condition. It writes the numbered list to
 * `<work>/contracts/<id>.txt` for the prompt of the sweep, and to
 * `<work>/contracts/<id>.json` for `coverage.mjs` and `record.mjs`.
 * Each entry has its number, its `path:line`, the export that the comment
 * documents, and the sentence.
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

/**
 * A sentence states a behavior when it has one of these words. The list
 * follows `sweeper.md` §3.3: a result, a limit, a default, or a condition.
 * A sentence with none of them only names or describes the thing, such as
 * "Props for Accordion.", and the ledger leaves it out.
 */
const BEHAVIOR =
	/\b(always|never|only|when|while|whenever|unless|until|once|if|each|every|all|none|no|not|cannot|can't|without|except|instead|so|so that|default|defaults|fires|calls|returns|throws|keeps|holds|stays|shows|hides|clips|moves|skips|takes|gives|wins|lands|stamps|carries|marks|names|resets|preserves|mounts|unmounts|renders|wraps|requires|prevents|removes|adds|matches|reads|reports|toggles|opens|closes|at most|at least|per)\b|@defaultValue/i

const TAG = /^@(?:see|internal|example|param|returns|typeParam|deprecated|public|beta|alpha|packageDocumentation)\b/

/** Gives the name that a comment documents, from the first code line after it. */
function owner(lines, after, parent) {
	for (let index = after; index < lines.length; index++) {
		const line = lines[index].trim()

		if (line === '' || line.startsWith('//') || line.startsWith('@')) continue

		const declared = line.match(
			/^export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|type|interface|class|enum)\s+(?:\[\s*)?([A-Za-z_$][\w$]*)/,
		)

		if (declared) return { name: declared[1], top: true, exported: true }

		const local = line.match(/^(?:async\s+)?(function\*?|const|let|type|interface|class|enum)\s+([A-Za-z_$][\w$]*)/)

		// A type that no file exports can still be a part of an exported type, such
		// as the props of one mode of a union. A function or a value that no file
		// exports is an internal step, and its comment is not a contract.
		if (local) return { name: local[2], top: true, exported: /^(?:type|interface)$/.test(local[1]) }

		const member = line.match(/^(?:readonly\s+)?['"]?([A-Za-z_$][\w$-]*)['"]?\??\s*[:(]/)

		if (member) return { name: parent ? `${parent}.${member[1]}` : member[1], top: false, exported: true }

		return { name: parent ?? '(module)', top: false, exported: true }
	}

	return { name: '(module)', top: false, exported: true }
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
		const lines = readFileSync(path, 'utf8').split('\n')
		let parent

		for (let index = 0; index < lines.length; index++) {
			const declared = lines[index].match(/^(?:export\s+)?(?:type|interface)\s+([A-Za-z_$][\w$]*)/)

			if (declared) parent = declared[1]

			if (!lines[index].trim().startsWith('/**')) continue

			const rows = []
			let end = index

			for (; end < lines.length; end++) {
				const content = lines[end]
					.replace(/^\s*\/\*\*\s?/, '')
					.replace(/\s*\*\/\s*$/, '')
					.replace(/^\s*\*\s?/, '')
					.trim()

				rows.push({ line: end + 1, content })

				if (lines[end].includes('*/')) break
			}

			const named = owner(lines, end + 1, parent)
			const internal = rows.some((row) => row.content.startsWith('@internal'))

			index = end

			if (internal || !named.exported) continue

			// A sentence that a type repeats for each mode of a union, such as the
			// `onValueChange` of each mode, gets one ledger line.
			for (const { line, sentence } of sentences(rows)) {
				if (!BEHAVIOR.test(sentence) || seen.has(sentence)) continue

				seen.add(sentence)
				entries.push({ path, line, export: named.name, sentence })
			}
		}
	}

	const numbered = entries.map((entry, index) => ({ n: index + 1, ...entry }))

	writeFileSync(join(folder, `${scope.id}.json`), `${JSON.stringify(numbered, null, '\t')}\n`)
	writeFileSync(
		join(folder, `${scope.id}.txt`),
		numbered.map((entry) => `${entry.n}. ${entry.path}:${entry.line} ${entry.export}: ${entry.sentence}`).join('\n') + '\n',
	)

	summary.push(`${scope.id} ${numbered.length}`)
}

console.log(`contracts: wrote the contract sentences of each scope to ${folder} (${summary.join(', ')}).`)
