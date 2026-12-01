import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import {
	type CommentKind,
	createScanner,
	type Expression,
	getLeadingCommentRanges,
	getTrailingCommentRanges,
	isBinaryExpression,
	isCallExpression,
	isIdentifier,
	isNewExpression,
	isNoSubstitutionTemplateLiteral,
	isPropertyAccessExpression,
	isStringLiteral,
	isTemplateExpression,
	isToken,
	type Node,
	type SourceFile,
	SyntaxKind,
} from 'typescript/unstable/ast'
import type { TypeScriptServer } from './ts-server.ts'
import { srcDir, srcRelative, uiRoot, walkSource, workspaceRoot } from './walk-source.ts'

/**
 * The controlled-language scan, once run by hand, as a reusable reader. It
 * reports the rule 3, rule 6, and rule 10 breaks and the cadence rule 5 breaks
 * in the comments of the shipped tree (STE.md).
 *
 * @remarks
 * The scan reads comments, and outside the shipped tree it also reads the
 * prose strings of the tests: titles and failure messages. Code is never
 * prose, and a rule that bans a word must not read an identifier that
 * contains it.
 */

/** A comment lifted out of a source file, with the line it opens on. */
export type Comment = { text: string; line: number; block: boolean }

/**
 * Every comment in a source file, block and line alike.
 *
 * @remarks
 * The ranges come from the TypeScript parse. A character reader has no parser
 * context, so a regex literal that holds a quote puts it out of step. So does
 * an apostrophe in JSX text. It then skips each comment up to the next matching
 * quote.
 *
 * Trivia sits in two places. Between the child nodes of a node, the text holds
 * only punctuation, keywords, and trivia, so a plain scan reads it safely. A
 * token opens with its own leading trivia, which the comment-range reads take.
 * The rest of a token is literal text, and JSX text holds no comment at all.
 *
 * @param parsed - The parse of the source by the TypeScript server. The
 * extension of its file name selected the TSX grammar.
 */
export function extractComments(parsed: SourceFile): Comment[] {
	const source = parsed.text

	const scanner = createScanner(false)

	const found: Comment[] = []

	// At offset 0, the leading read and the trailing read both return the first
	// comment.
	const seen = new Set<number>()

	const take = (pos: number, end: number, kind: CommentKind) => {
		if (seen.has(pos)) return

		seen.add(pos)

		const block = kind === SyntaxKind.MultiLineCommentTrivia

		found.push({
			text: source.slice(pos + 2, block ? end - 2 : end),
			line: parsed.getLineAndCharacterOfPosition(pos).line + 1,
			block,
		})
	}

	const scanGap = (start: number, end: number) => {
		if (start >= end) return

		scanner.setText(source, start, end - start)

		for (let token = scanner.scan(); token !== SyntaxKind.EndOfFile; token = scanner.scan()) {
			if (
				token === SyntaxKind.SingleLineCommentTrivia ||
				token === SyntaxKind.MultiLineCommentTrivia
			) {
				take(scanner.getTokenStart(), scanner.getTokenEnd(), token)
			}
		}
	}

	const visit = (node: Node) => {
		if (isToken(node)) {
			if (node.kind === SyntaxKind.JsxText) return

			for (const range of [
				...(getTrailingCommentRanges(source, node.pos) ?? []),
				...(getLeadingCommentRanges(source, node.pos) ?? []),
			]) {
				take(range.pos, range.end, range.kind)
			}

			return
		}

		let pos = node.pos

		node.forEachChild((child) => {
			scanGap(pos, child.pos)

			visit(child)

			pos = child.end
		})

		scanGap(pos, node.end)
	}

	visit(parsed)

	return found
}

// Tags whose payload is code or a bare value, never prose to measure.
const SKIP_TAGS = new Set(['example', 'defaultValue', 'see', 'internal', 'packageDocumentation'])

// Tags whose payload is code or a bare value. The aside rule reads every other
// payload, because a `@see` or an `@internal` note is prose too.
const CODE_TAGS = new Set(['example', 'defaultValue'])

// A block tag that a one-line doccomment carries after its summary.
const INLINE_TAG =
	/[ \t]+(?=@(?:param|typeParam|returns|remarks|throws|deprecated|defaultValue|example|see|internal|packageDocumentation)\b)/g

/**
 * The prose in one comment, split into the units a sentence rule applies to.
 *
 * @remarks
 * A doccomment is not one run of prose. The summary, each `@tag` payload, each
 * paragraph, and each list item are separate units. A reader that joins them
 * measures one long run and reports a break that no sentence carries. A
 * one-line doccomment can carry a tag after its summary, and that tag opens a
 * unit too.
 *
 * @param skip - The tags whose payload the reader drops.
 */
function proseUnits(comment: Comment, skip: ReadonlySet<string> = SKIP_TAGS): string[] {
	const stripped = comment.text
		.split('\n')
		.map((row) => row.replace(/^\s*\*\s?/, '').replace(INLINE_TAG, '\n'))
		.join('\n')
		.replace(/```[\s\S]*?```/g, '\n')

	const units: string[] = []

	for (const chunk of stripped.split(/\n(?=\s*@\w+)/)) {
		const tag = /^\s*@(\w+)\s*/.exec(chunk)

		if (tag && skip.has(tag[1] as string)) continue

		let body = tag ? chunk.slice(tag[0].length) : chunk

		if (tag?.[1] === 'param' || tag?.[1] === 'typeParam') body = body.replace(/^\S+\s*-\s*/, '')

		for (const paragraph of body.split(/\n\s*\n/)) {
			for (const item of paragraph.split(/\n(?=\s*[-*+]\s)/)) {
				const text = normalize(item)

				if (text) units.push(text)
			}
		}
	}

	return units
}

/**
 * Reduce a prose unit to the words a rule counts.
 *
 * @remarks
 * A `{@link}` target, an inline code span, and a Markdown link each stand for
 * one word. They name a thing, so they read as one term however many tokens
 * they hold.
 *
 * Emphasis markers go last. A sentence that ends inside bold (`math.** The`)
 * hides its full stop from the sentence reader, which then measures two
 * sentences as one and reports a break neither carries.
 */
function normalize(text: string): string {
	return text
		.replace(/\{@link\s+[^}]*\}/g, 'LINK')
		.replace(/\{@label\s+[^}]*\}/g, '')
		.replace(/`[^`]*`/g, 'CODE')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s*[-*+]\s+/, '')
		.replace(/^\s*>\s?/, '')
		.replace(/\*\*([^*]+)\*\*/g, '$1')
		.replace(/\*([^*]+)\*/g, '$1')
		.replace(/\s+/g, ' ')
		.trim()
}

/**
 * The sentences in a prose unit.
 *
 * @remarks
 * A semicolon joins independent clauses into one sentence, so this reader does
 * not split on it. Rule 6 caps the sentence, and a 70-word run of clauses is
 * the break the cap exists to catch. A unit with no terminal punctuation is one
 * sentence.
 */
function sentences(text: string): string[] {
	return text
		.split(/(?<=[.!?])\s+(?=[A-Z([`"'])/)
		.map((part) => part.trim())
		.filter(Boolean)
}

/** The words in a sentence: a token carrying a letter or a digit. */
function wordCount(sentence: string): number {
	return sentence.split(/\s+/).filter((word) => /[A-Za-z0-9]/.test(word)).length
}

// Rule 6 caps an instruction at 20 words and a descriptive sentence at 25. A
// sentence that opens with a bare verb is the instruction.
const IMPERATIVE =
	/^(?:Use|Do|Call|Pass|Set|Add|Keep|Write|Read|Put|Give|Make|Take|Never|Always|Prefer|Avoid|Return|Check|Run|Treat|Apply|Start|Stop|Consult|See|Note|Reach|Leave|Drop|Wire|Mount|Render|Hide|Show)\b/

/** The rule 6 word cap for `sentence`: 20 for an instruction, 25 otherwise. */
function wordLimit(sentence: string): number {
	return IMPERATIVE.test(sentence) ? 20 : 25
}

/** Rule 10 bans these three modals outright; `must` and `can` replace them. */
const MODAL = /\b(?:may|shall|should)\b/i

// The British forms that the tree has held, by pattern. Each one has an
// American form.
const BRITISH_STEMS = [
	// -our, where American English writes -or.
	'(?:behaviour|colour|neighbour|honour|favour|harbour|flavour|humour|labour|rumour|armour|endeavour|savour|odour|rigour|vigour|clamour|splendour)(?:s|ed|ing|hood|hoods|ite|ites|able|ably|less|ful|blind)?',
	// -re, where American English writes -er.
	'(?:centre|metre|kilometre|millimetre|centimetre|litre|fibre|theatre|amphitheatre|calibre|spectre|lustre|sombre|meagre|sabre)s?',
	'centred',
	'centring',
	// A doubled l before a suffix, where American English keeps one.
	'(?:label|cancel|model|travel|total|portal|signal|level|fuel|channel|tunnel|dial|equal|unravel|spiral|swivel|panel|marshal|barrel|jewel|marvel|quarrel|rival|shovel|pedal|duel|libel|revel)l(?:ed|ing|er|ers)',
	'grey(?:s|ed|ing|ish|ness|scale)?',
	// Single words.
	'judgements?',
	'acknowledgements?',
	'catalogue[sd]?',
	'cataloguing',
	'fulfil',
	'fulfils',
	'fulfilment',
	'enrol',
	'enrols',
	'enrolment',
	'defences?',
	'offences?',
	'licences?',
	'pretences?',
	'learnt',
	'spelt',
	'programmes?',
	'artefacts?',
	'focuss(?:ed|ing)',
	'(?:anal|paral|catal)ys(?:e|ed|es|ing)',
	// -ise, where American English writes -ize. The stems are explicit, because
	// promise, exercise, and advertise end in -ise in both spellings.
	'(?:normal|serial|initial|organ|recogn|optim|custom|real|minim|maxim|priorit|summar|memo|stabil|synchron|visual|categor|util|standard|special|general|parameter|author|emphas|final|capital|apolog|critic|local|global|token|sanit|raster|quant|synthes|material|internal|plural|central|personal|rational|neutral|equal|harmon|modern|vector|virtual|symbol|character|hypothes|theor|memor|familiar|random|digit|discret|linear|canonical|polar|privat|social|trivial|verbal|ideal|external|marginal|natural|operational|anonym|fantas|jeopard|patron|scrutin|subsid|sympath|mobil|monet|penal|legitim|steril|fertil)is(?:e|ed|es|ing|ation|ations|able|er|ers)',
]

/**
 * Rule 3 asks for one term for each thing, so the prose keeps one spelling.
 * The spelling is American, because the identifiers use it: `color`,
 * `normalize`, and `memo`. A search for one form then finds the code and the
 * prose together. This matches a British form, with a prefix such as `re` or
 * `un` where one occurs.
 */
const BRITISH = new RegExp(`\\b(?:re|un|pre|de)?(?:${BRITISH_STEMS.join('|')})\\b`, 'i')

/**
 * Cadence rule 5 puts an aside in its own sentence or in parentheses. An
 * em-dash in prose is the mark of the aside that the rule bans.
 */
const ASIDE = '—'

/**
 * One rule break, located well enough to fix without a second scan. A number
 * names an STE rule, and `'aside'` names cadence rule 5.
 */
export type Break = { file: string; line: number; rule: 3 | 6 | 10 | 'aside'; text: string }

/** Every rule break in one parsed source, reported against `file`. */
export function fileBreaks(file: string, source: SourceFile): Break[] {
	const breaks: Break[] = []

	for (const comment of extractComments(source)) {
		for (const unit of proseUnits(comment, CODE_TAGS)) {
			for (const sentence of sentences(unit)) {
				if (sentence.includes(ASIDE)) {
					breaks.push({ file, line: comment.line, rule: 'aside', text: sentence })
				}
			}
		}

		for (const unit of proseUnits(comment)) {
			for (const sentence of sentences(unit)) {
				if (wordCount(sentence) > wordLimit(sentence)) {
					breaks.push({ file, line: comment.line, rule: 6, text: sentence })
				}

				if (MODAL.test(sentence)) {
					breaks.push({ file, line: comment.line, rule: 10, text: sentence })
				}

				const british = BRITISH.exec(sentence)

				if (british) {
					breaks.push({ file, line: comment.line, rule: 3, text: `${british[0]}: ${sentence}` })
				}
			}
		}
	}

	return breaks
}

/** The calls whose first argument is the title of a case or of a block. */
const TITLED = new Set(['it', 'test', 'describe'])

/**
 * The identifier at the root of a callee: `it` for `it.each(rows)` and for
 * `it.skip`. With `throughCalls` false, a call ends the walk, so that
 * `expect(value).toBe` has no root.
 */
function calleeRoot(node: Expression, throughCalls: boolean): string | undefined {
	if (isIdentifier(node)) return node.text

	if (isPropertyAccessExpression(node) || (throughCalls && isCallExpression(node))) {
		return calleeRoot(node.expression, throughCalls)
	}

	return undefined
}

/**
 * The prose of a string literal, a template, or a `+` join of them, or
 * `undefined` for another expression. A substitution in a template, and an
 * operand of a join that is not a literal, stand for one word.
 */
function literalText(node: Expression | undefined): string | undefined {
	if (!node) return undefined

	if (isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) return node.text

	if (isTemplateExpression(node)) {
		return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join('VALUE')
	}

	if (isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.PlusToken) {
		const left = literalText(node.left)

		const right = literalText(node.right)

		if (left === undefined && right === undefined) return undefined

		return (left ?? 'VALUE') + (right ?? 'VALUE')
	}

	return undefined
}

/**
 * The prose strings in a parsed source: the title of each case and block, the
 * message of each `expect(value, message)`, and the message of each
 * `new Error(message)`. The reporter prints each title, and a failure prints
 * each message.
 *
 * @remarks
 * Each other string is data. An input such as `'Q1 — 2026'` and an expected
 * value such as `'—'` for an empty cell keep their em-dashes, so the reader
 * takes the strings by their place in a call, not by their text.
 */
function proseStrings(parsed: SourceFile): Comment[] {
	const found: Comment[] = []

	const take = (node: Expression | undefined) => {
		const text = literalText(node)

		if (node && text !== undefined) {
			found.push({
				text,
				line: parsed.getLineAndCharacterOfPosition(node.getStart()).line + 1,
				block: false,
			})
		}
	}

	const visit = (node: Node) => {
		if (isCallExpression(node)) {
			const root = calleeRoot(node.expression, true)

			if (root && TITLED.has(root)) take(node.arguments[0])

			if (calleeRoot(node.expression, false) === 'expect') take(node.arguments[1])
		}

		if (
			isNewExpression(node) &&
			isIdentifier(node.expression) &&
			node.expression.text === 'Error'
		) {
			take(node.arguments?.[0])
		}

		node.forEachChild(visit)
	}

	visit(parsed)

	return found
}

/**
 * Every cadence rule 5 break in the prose strings of one parsed source,
 * reported against `file`. {@link proseStrings} says which strings are prose.
 */
export function stringBreaks(file: string, source: SourceFile): Break[] {
	return proseStrings(source).flatMap((prose) =>
		sentences(normalize(prose.text))
			.filter((sentence) => sentence.includes(ASIDE))
			.map((sentence) => ({ file, line: prose.line, rule: 'aside' as const, text: sentence })),
	)
}

const SOURCE_FILE = /\.tsx?$/

/**
 * Every rule break in the shipped tree, in file order. The tree includes the
 * docs site and its demo pages. `walkSource` removes the test and benchmark
 * trees.
 *
 * @param server - The TypeScript server that parses the tree, in one project.
 */
export function scanPackage(server: TypeScriptServer): Break[] {
	const files: string[] = []

	walkSource(srcDir, (file) => {
		if (SOURCE_FILE.test(file)) files.push(file)
	})

	const breaks = [...server.parse(files)].flatMap(([file, source]) =>
		fileBreaks(srcRelative(file), source),
	)

	return breaks.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
}

/**
 * The living Markdown the scan covers: the curated surface docs, the hub, and
 * the READMEs that hold detail from the hub (CONVENTIONS.md §12.2). Paths are
 * relative to the repository root.
 */
export const LIVING_MARKDOWN = [
	'.github/workflows/README.md',
	...[
		'REFERENCE.md',
		'scripts/README.md',
		'src/core/density/README.md',
		'docs/README.md',
		'docs/COMPONENTS.md',
		'docs/CORE.md',
		'docs/HOOKS.md',
		'docs/LAYOUTS.md',
		'docs/MODULES.md',
		'docs/PRIMITIVES.md',
		'docs/PROVIDERS.md',
		'docs/RECIPES.md',
		'docs/STRUCTURE.md',
		'docs/UTILITIES.md',
	].map((file) => `packages/ui/${file}`),
]

// Entries that no package scan reads: dependencies, build output, and
// dot-entries such as `.turbo`.
const OUTSIDE = new Set(['node_modules', 'dist', 'coverage'])

/** Every file under `dir` that `keep` accepts, with no entry of {@link OUTSIDE}. */
function packageFiles(dir: string, keep: (file: string) => boolean): string[] {
	const files: string[] = []

	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.') || OUTSIDE.has(entry.name)) continue

		const path = join(dir, entry.name)

		if (entry.isDirectory()) files.push(...packageFiles(path, keep))
		else if (entry.isFile() && keep(path)) files.push(path)
	}

	return files
}

/**
 * Every Markdown file in the package: the living Markdown, the module
 * roadmaps and design records, the benchmark notes, and the plans. The scan
 * reads the list from the tree, so a new file comes into the scan with no edit
 * here. Paths are relative to the package root.
 */
export const PACKAGE_MARKDOWN = packageFiles(uiRoot, (file) => file.endsWith('.md'))
	.map((file) => relative(uiRoot, file).split(sep).join('/'))
	.sort()

const UNSHIPPED_TREE = /[\\/](?:__tests__|__benchmarks__)[\\/]/

/**
 * Every cadence rule 5 break in the comments and the prose strings that
 * {@link scanPackage} does not read: the test and benchmark trees, the scripts,
 * and the configs at the package root. A reader of those comments is a reader
 * too, and so is a reader of a title or a failure message, so the aside rule
 * holds there. The other rules are not gated there.
 *
 * @param server - The TypeScript server that parses the files, in one project.
 */
export function scanUnshipped(server: TypeScriptServer): Break[] {
	const files = packageFiles(
		uiRoot,
		(file) =>
			SOURCE_FILE.test(file) && (!file.startsWith(srcDir + sep) || UNSHIPPED_TREE.test(file)),
	)

	const breaks = [...server.parse(files)].flatMap(([file, source]) => {
		const key = relative(uiRoot, file).split(sep).join('/')

		return [
			...fileBreaks(key, source).filter((item) => item.rule === 'aside'),
			...stringBreaks(key, source),
		]
	})

	return breaks.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
}

/**
 * The apps and the packages other than ui, relative to the repository root.
 * Their readers read the same prose, so the aside rule holds there too.
 */
const WORKSPACE_ROOTS = ['apps', 'packages/auth', 'packages/shared']

/**
 * Every cadence rule 5 break outside ui: in the comments and the prose strings
 * of each source file and in each Markdown file of {@link WORKSPACE_ROOTS}, the
 * test trees and the configs included. The other rules are not gated there. Paths are relative to
 * the repository root.
 *
 * @param server - The TypeScript server that parses the files, in one project.
 */
export function scanWorkspace(server: TypeScriptServer): Break[] {
	const files = WORKSPACE_ROOTS.flatMap((root) =>
		packageFiles(
			join(workspaceRoot, root),
			(file) => SOURCE_FILE.test(file) || file.endsWith('.md'),
		),
	)

	const key = (file: string) => relative(workspaceRoot, file).split(sep).join('/')

	const breaks = [
		...[...server.parse(files.filter((file) => SOURCE_FILE.test(file)))].flatMap(
			([file, source]) => [...fileBreaks(key(file), source), ...stringBreaks(key(file), source)],
		),
		...files
			.filter((file) => file.endsWith('.md'))
			.flatMap((file) => markdownBreaks(key(file), readFileSync(file, 'utf8'))),
	].filter((item) => item.rule === 'aside')

	return breaks.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
}

/**
 * The rule documents: the three at the repository root, and the section files
 * of CONVENTIONS.md in `.claude/rules/conventions`. Every package follows them,
 * so they carry no debt in rules 6 and 10, and they keep the cadence (CLAUDE.md
 * §2.4). Paths are relative to the repository root.
 */
export const RULE_DOCUMENTS = [
	'CLAUDE.md',
	'CONVENTIONS.md',
	'STE.md',
	...readdirSync(join(workspaceRoot, '.claude', 'rules', 'conventions'))
		.filter((name) => name.endsWith('.md'))
		.map((name) => `.claude/rules/conventions/${name}`),
]

/**
 * Every rule 3, rule 6, and rule 10 break and every cadence rule 5 break in one
 * Markdown document.
 *
 * @remarks
 * A table cell is its own descriptive unit. A reader that measures the whole
 * row counts the column scaffold as sentence text, and then reports a break the
 * prose does not carry.
 *
 * A unit that holds a `·` is an index list, not a sentence. The component,
 * module, and primitive indexes name their directories that way, and so does
 * every "See also" line. An index list sets no aside either, so cadence rule 5
 * is the one check that reads it.
 */
export function markdownBreaks(file: string, source: string): Break[] {
	const breaks: Break[] = []

	let fenced = false

	source.split('\n').forEach((row, index) => {
		if (/^\s*```/.test(row)) {
			fenced = !fenced
			return
		}

		if (fenced) return

		const cells = /^\s*\|[\s:|-]+\|\s*$/.test(row) ? [] : row.split('|').slice(1, -1)

		const units = /^\s*\|/.test(row) ? cells : [row.replace(/^#+\s*/, '')]

		for (const unit of units) {
			const list = unit.includes('·')

			const text = normalize(unit)

			if (!text) continue

			for (const sentence of sentences(text)) {
				if (sentence.includes(ASIDE)) {
					breaks.push({ file, line: index + 1, rule: 'aside', text: sentence })
				}

				if (list) continue

				if (wordCount(sentence) > wordLimit(sentence)) {
					breaks.push({ file, line: index + 1, rule: 6, text: sentence })
				}

				if (MODAL.test(sentence)) {
					breaks.push({ file, line: index + 1, rule: 10, text: sentence })
				}

				const british = BRITISH.exec(sentence)

				if (british) {
					breaks.push({ file, line: index + 1, rule: 3, text: `${british[0]}: ${sentence}` })
				}
			}
		}
	})

	return breaks
}
