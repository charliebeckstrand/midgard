/**
 * Rewraps the Markdown of the repository so that each sentence starts a new
 * line.
 *
 * CommonMark renders a single newline as a space, so the rendered text does not
 * change. A line that holds one sentence gives a diff of one sentence, a merge
 * with no conflict when two changes edit different sentences, and a search hit
 * of one sentence.
 *
 * The script joins the lines of each paragraph, and then puts each sentence on
 * its own line. A list item keeps the indent of its content on each line that
 * follows. A quote keeps its marker on each line. The script does not change a
 * heading, a table row, a code block, front matter, or raw HTML.
 *
 * Run `pnpm --filter shared rewrap` after you edit Markdown. The script writes
 * each file of the repository that it changes. `--check` writes nothing, lists
 * each file that it would change, and fails. The test
 * `sentence-line-boundary.test.ts` holds the rule.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The root of the repository. */
const ROOT = fileURLToPath(new URL('../../../..', import.meta.url))

const SKIP = new Set(['node_modules', 'dist', '.next', '.turbo', 'coverage'])

const FENCE = /^(\s*)(`{3,}|~{3,})/

const HEADING = /^\s{0,3}#{1,6}(?:\s|$)/

const RULE = /^\s{0,3}([-*_=])(?:\s*\1){2,}\s*$/

const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(?=\S)/

const QUOTE = /^(\s*)> ?/

/** The underline of a heading, which turns the paragraph above it into a heading. */
const UNDERLINE = /^\s{0,3}(?:=+|-+)\s*$/

/** The two or more spaces at the end of a line that make a hard break. */
const HARD_BREAK_SPACES = / {2,}$/

/** The end of a line that makes a hard break: a backslash, or two or more spaces. */
const HARD_BREAK = /(?:\\| {2})$/

/**
 * A line that a sentence must not open. Each one starts a different block, or
 * a numbered clause of a rule document (STE.md cadence rule 3).
 */
const BLOCK_START = /^(?:[-*+]\s|#|>|\||<|=|\d|`{3}|~{3})/

/** The first character of a sentence after a full stop. */
const SENTENCE_START = /^[A-Z([`"'*_§]/

/** A word before a full stop that does not end a sentence. */
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|vs|cf|approx|al|[A-Za-z])\.$/

/** The characters that can close a sentence after its punctuation. */
const CLOSERS = /[)"'*_]+$/

/**
 * The spans that a sentence break does not split: a code span, a link, and an
 * autolink. A link keeps its text and its target on one line.
 */
const ATOM = /(`+)[\s\S]*?\1|!?\[[^\]]*\]\([^)]*\)|<[a-z]+:[^>\s]*>/g

/** The offsets of each space run between two sentences of `text`. */
function sentenceBreaks(text: string): Array<[number, number]> {
	const masked = text.replace(ATOM, (atom) => 'x'.repeat(atom.length))

	const breaks: Array<[number, number]> = []

	for (const match of masked.matchAll(/\s+/g)) {
		const start = match.index

		const end = start + match[0].length

		const before = text.slice(0, start).replace(CLOSERS, '')

		const after = text.slice(end)

		if (!/[.!?]$/.test(before) || ABBREVIATION.test(before)) continue

		if (!SENTENCE_START.test(after) || BLOCK_START.test(after)) continue

		breaks.push([start, end])
	}

	return breaks
}

/** The sentences of one paragraph, joined from its lines. */
function sentences(lines: readonly string[]): string[] {
	const text = lines.map((line) => line.trim()).join(' ')

	const result: string[] = []

	let from = 0

	for (const [start, end] of sentenceBreaks(text)) {
		result.push(text.slice(from, start))

		from = end
	}

	result.push(text.slice(from))

	return result
}

/** A paragraph: its first line prefix, the indent of each line after it, and its lines. */
type Paragraph = { prefix: string; indent: string; lines: string[] }

/** The lines of `paragraph`, with one sentence on each line. */
function wrapParagraph({ prefix, indent, lines }: Paragraph): string[] {
	const rows = sentences(lines).map((sentence, index) => (index === 0 ? prefix : indent) + sentence)

	// A paragraph that ends in a hard break of two spaces keeps the spaces.
	const hardBreak = HARD_BREAK_SPACES.exec(lines.at(-1) ?? '')?.[0] ?? ''

	return [...rows.slice(0, -1), `${rows.at(-1)}${hardBreak}`]
}

/** True when `line` opens a block that ends a paragraph. */
function opensBlock(line: string): boolean {
	return (
		FENCE.test(line) ||
		HEADING.test(line) ||
		RULE.test(line) ||
		ITEM.test(line) ||
		QUOTE.test(line) ||
		/^\s*\|/.test(line) ||
		/^\s*</.test(line)
	)
}

/** The index after the front matter of `lines`, or 0 when the file has none. */
function frontMatterEnd(lines: readonly string[]): number {
	if (lines[0] !== '---') return 0

	const close = lines.indexOf('---', 1)

	return close === -1 ? 0 : close + 1
}

/** The index after the fenced code block that opens at `index`. */
function fenceEnd(lines: readonly string[], index: number): number {
	const marker = FENCE.exec(lines[index] as string)?.[2] as string

	let end = index + 1

	while (end < lines.length && !(lines[end] as string).trim().startsWith(marker)) end += 1

	return Math.min(end + 1, lines.length)
}

/** The index after the quote that opens at `index`. */
function quoteEnd(lines: readonly string[], index: number): number {
	let end = index

	while (end < lines.length && QUOTE.test(lines[end] as string)) end += 1

	return end
}

/** The index after the paragraph that opens at `index`. */
function paragraphEnd(lines: readonly string[], index: number): number {
	let end = index + 1

	while (end < lines.length) {
		const line = lines[end] as string

		if (line.trim() === '' || opensBlock(line) || UNDERLINE.test(line)) break

		// A hard break keeps its newline.
		if (HARD_BREAK.test(lines[end - 1] as string)) break

		end += 1
	}

	return end
}

/** The paragraph that `lines` hold, with the prefix of its first line. */
function readParagraph(lines: readonly string[]): Paragraph {
	const first = lines[0] as string

	const item = ITEM.exec(first)

	if (item) {
		const prefix = item[0]

		return {
			prefix,
			indent: item[1] + ' '.repeat(prefix.length - (item[1] as string).length),
			lines: [first.slice(prefix.length), ...lines.slice(1)],
		}
	}

	const indent = /^\s*/.exec(first)?.[0] ?? ''

	return { prefix: indent, indent, lines: [...lines] }
}

/** A block of lines: the lines that it writes, and the index after it. */
type Block = { rows: string[]; end: number }

/** The quote that opens at `index`, with one sentence on each line of its prose. */
function rewrapQuote(lines: readonly string[], index: number): Block {
	const end = quoteEnd(lines, index)

	const marker = `${QUOTE.exec(lines[index] as string)?.[1] ?? ''}>`

	const inner = lines.slice(index, end).map((row) => row.replace(QUOTE, ''))

	const rows = rewrapLines(inner).map((row) => (row === '' ? marker : `${marker} ${row}`))

	return { rows, end }
}

/** The paragraph that opens at `index`, with one sentence on each line. */
function rewrapParagraph(lines: readonly string[], index: number): Block {
	const end = paragraphEnd(lines, index)

	const block = lines.slice(index, end)

	// A paragraph above `===` or `---` is a heading. It stays as it is.
	const heading = end < lines.length && UNDERLINE.test(lines[end] as string)

	return { rows: heading ? block : wrapParagraph(readParagraph(block)), end }
}

/** True when the line at `index` stays as it is. */
function keepsLine(lines: readonly string[], index: number): boolean {
	const line = lines[index] as string

	if (ITEM.test(line)) return false

	return line.trim() === '' || opensBlock(line)
}

/**
 * The index after the indented block that opens at `index`, or `undefined`
 * when no such block opens there.
 *
 * @remarks
 * A run of lines that opens with an indent of four spaces after a blank line
 * can be a code block, or a paragraph of a list item. Either way, the whole run
 * stays as it is, up to the next blank line.
 */
function indentedEnd(lines: readonly string[], index: number): number | undefined {
	const line = lines[index] as string

	if (!/^ {4,}/.test(line) || ITEM.test(line) || lines[index - 1]?.trim() !== '') return undefined

	let end = index + 1

	while (end < lines.length && (lines[end] as string).trim() !== '') end += 1

	return end
}

/** The block that opens at `index`, with one sentence on each line of its prose. */
function rewrapBlock(lines: readonly string[], index: number): Block {
	const line = lines[index] as string

	if (FENCE.test(line)) {
		const end = fenceEnd(lines, index)

		return { rows: lines.slice(index, end), end }
	}

	if (QUOTE.test(line)) return rewrapQuote(lines, index)

	const indented = indentedEnd(lines, index)

	if (indented !== undefined) return { rows: lines.slice(index, indented), end: indented }

	if (keepsLine(lines, index)) return { rows: [line], end: index + 1 }

	return rewrapParagraph(lines, index)
}

/** The lines of a run of Markdown lines, with one sentence on each line. */
function rewrapLines(lines: readonly string[]): string[] {
	const result: string[] = []

	let index = 0

	while (index < lines.length) {
		const { rows, end } = rewrapBlock(lines, index)

		result.push(...rows)

		index = end
	}

	return result
}

/** `source` with one sentence on each line of its prose. */
export function rewrapMarkdown(source: string): string {
	const lines = source.split('\n')

	const start = frontMatterEnd(lines)

	return [...lines.slice(0, start), ...rewrapLines(lines.slice(start))].join('\n')
}

/** The Markdown files under `dir`, with the build output and the dot entries pruned. */
function markdownUnder(dir: string): string[] {
	if (!existsSync(dir)) return []

	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		if (entry.name.startsWith('.') || SKIP.has(entry.name)) return []

		const path = join(dir, entry.name)

		if (entry.isDirectory()) return markdownUnder(path)

		return entry.isFile() && entry.name.endsWith('.md') ? [path] : []
	})
}

/**
 * The Markdown files that the repository keeps: the root documents, the
 * workflows, the Markdown of `.claude`, the agent files, the apps, and the
 * packages. Each path is relative to the root of the repository, with `/`
 * separators.
 */
export function markdownFiles(root: string = ROOT): string[] {
	const files = [
		...readdirSync(root)
			.filter((name) => name.endsWith('.md'))
			.map((name) => join(root, name)),
		...markdownUnder(join(root, '.github')),
		...readdirSync(join(root, '.claude'))
			.filter((name) => name.endsWith('.md'))
			.map((name) => join(root, '.claude', name)),
		...['agents', 'commands', 'rules', 'skills'].flatMap((dir) =>
			markdownUnder(join(root, '.claude', dir)),
		),
		...markdownUnder(join(root, 'apps')),
		...markdownUnder(join(root, 'packages')),
	]

	return files.map((file) => relative(root, file).split(sep).join('/')).sort()
}

/** The files of the repository that `rewrapMarkdown` changes. */
export function unwrappedFiles(root: string = ROOT): string[] {
	return markdownFiles(root).filter((file) => {
		const source = readFileSync(join(root, file), 'utf8')

		return rewrapMarkdown(source) !== source
	})
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const check = process.argv.includes('--check')

	const changed = unwrappedFiles()

	if (!check) {
		for (const file of changed) {
			const path = join(ROOT, file)

			writeFileSync(path, rewrapMarkdown(readFileSync(path, 'utf8')))
		}
	}

	for (const file of changed) console.log(file)

	if (check && changed.length > 0) process.exitCode = 1
}
