import type { Node, SourceFile, Statement } from 'typescript/unstable/ast'
import {
	isAwaitExpression,
	isBlock,
	isCallExpression,
	isCaseClause,
	isDefaultClause,
	isElementAccessExpression,
	isExpressionStatement,
	isIdentifier,
	isModuleBlock,
	isNonNullExpression,
	isParenthesizedExpression,
	isPropertyAccessExpression,
	isSourceFile,
} from 'typescript/unstable/ast'

// The cadence rules of STE.md set the spacing and the shape of authored text.
// Biome does not read Markdown, so these readers measure the parts of the
// cadence that a reader can count:
//
//   - Rule 1: one blank line before each numbered clause, and never two blank
//     lines in a row.
//   - Rule 3: the numbered sections run with no gap from the first section of
//     the document, and the clauses of section N run N.1, N.2, N.3 with no
//     gap. A file that holds part of a section, such as a rule file of a
//     CONVENTIONS section that spans files, runs its clauses in order with
//     gaps (`contiguous: false`), and its caller checks the section as a whole.
//   - Rule 4: each numbered clause ends with sentence punctuation.
//   - Rule 7: no trailing whitespace, and one newline at the end of the file.
//
// Rules 2, 5, and 6 need judgment, so review keeps them.
//
// In code, rule 1 puts a blank line between logical blocks. An assertion is
// one statement, so two `expect` statements in a row with no blank line
// between them are a break.

const FENCE = /^\s*```/
const SECTION = /^## (\d+)\. /
const CLAUSE = /^(\d+)\.(\d+) /
const TERMINAL = /[.!?:]$/

type Report = (line: number, rule: number, text: string) => void

/**
 * The numbering of a document so far: the last section and the last clause,
 * and whether a clause must follow the last one with no gap.
 */
type Numbering = { section: number | undefined; clause: number; contiguous: boolean }

/** The index of the last line of the paragraph of the clause at `index`. */
function clauseEnd(lines: readonly string[], index: number): number {
	let end = index

	while (
		end + 1 < lines.length &&
		lines[end + 1] !== '' &&
		!CLAUSE.test(lines[end + 1] as string)
	) {
		end += 1
	}

	return end
}

/** Reports the breaks of the clause `major.minor` at `index`, and moves `numbering` on. */
function clauseBreaks(
	lines: readonly string[],
	index: number,
	[major, minor]: readonly [number, number],
	numbering: Numbering,
	report: Report,
): void {
	const line = index + 1

	const next = numbering.contiguous ? minor === numbering.clause + 1 : minor > numbering.clause

	if (major !== numbering.section || !next) {
		report(
			line,
			3,
			`clause ${major}.${minor} follows ${numbering.section ?? 0}.${numbering.clause}`,
		)
	}

	numbering.clause = minor

	if (lines[index - 1] !== '') report(line, 1, `no blank line before clause ${major}.${minor}`)

	const end = clauseEnd(lines, index)

	if (!TERMINAL.test((lines[end] as string).trim())) {
		report(end + 1, 4, `clause ${major}.${minor} ends without sentence punctuation`)
	}
}

/** Reports a break in the sequence of the sections, and moves `numbering` to `number`. */
function sectionBreaks(number: number, line: number, numbering: Numbering, report: Report): void {
	if (numbering.section !== undefined && number !== numbering.section + 1) {
		report(line, 3, `section ${number} follows section ${numbering.section}`)
	}

	numbering.section = number
	numbering.clause = 0
}

/** Options of {@link cadenceBreaks}. */
type CadenceOptions = {
	/**
	 * Whether the clauses of a section run with no gap. Pass `false` for a file
	 * that holds part of a section, whose clauses only run in order.
	 *
	 * @defaultValue true
	 */
	contiguous?: boolean
}

/** Every measurable cadence break in one Markdown document. */
export function cadenceBreaks(
	file: string,
	source: string,
	{ contiguous = true }: CadenceOptions = {},
): string[] {
	const breaks: string[] = []
	const report: Report = (line, rule, text) => breaks.push(`${file}:${line} rule ${rule}: ${text}`)

	if (!source.endsWith('\n') || source.endsWith('\n\n')) {
		report(source.split('\n').length, 7, 'the file must end with exactly one newline')
	}

	const lines = source.replace(/\n$/, '').split('\n')

	let fenced = false
	// A section file of CONVENTIONS opens at its own number, so the first
	// heading of a document sets the start of the sequence.
	const numbering: Numbering = { section: undefined, clause: 0, contiguous }

	lines.forEach((text, index) => {
		const line = index + 1

		if (/[ \t]$/.test(text)) report(line, 7, 'trailing whitespace')

		if (text === '' && lines[index - 1] === '') report(line, 1, 'two blank lines in a row')

		if (FENCE.test(text)) fenced = !fenced

		if (fenced) return

		const heading = SECTION.exec(text)

		if (heading) {
			sectionBreaks(Number(heading[1]), line, numbering, report)

			return
		}

		const numbered = CLAUSE.exec(text)

		if (numbered)
			clauseBreaks(lines, index, [Number(numbered[1]), Number(numbered[2])], numbering, report)
	})

	return breaks
}

/** The statements of a node that holds a list of statements, or none. */
function readStatements(node: Node): readonly Statement[] {
	if (isSourceFile(node) || isBlock(node) || isModuleBlock(node)) return node.statements

	if (isCaseClause(node) || isDefaultClause(node)) return node.statements

	return []
}

/** True when `statement` is an assertion: a call chain on `expect` or `expectTypeOf`. */
function isAssertion(statement: Statement): boolean {
	if (!isExpressionStatement(statement)) return false

	let node: Node = statement.expression

	if (isAwaitExpression(node)) node = node.expression

	while (
		isCallExpression(node) ||
		isPropertyAccessExpression(node) ||
		isElementAccessExpression(node) ||
		isNonNullExpression(node) ||
		isParenthesizedExpression(node)
	) {
		node = node.expression
	}

	return isIdentifier(node) && (node.text === 'expect' || node.text === 'expectTypeOf')
}

/** Each assertion that follows an assertion on the next line, with no blank line between them. */
export function assertionBreaks(file: string, source: SourceFile): string[] {
	const breaks: string[] = []

	const visit = (node: Node): void => {
		const statements = readStatements(node)

		for (let index = 1; index < statements.length; index++) {
			const [previous, next] = [statements[index - 1] as Statement, statements[index] as Statement]

			if (!isAssertion(previous) || !isAssertion(next)) continue

			const gap = source.text.slice(previous.end, next.getStart())

			if (!gap.includes('\n') || /\n[ \t]*\n/.test(gap)) continue

			const line = source.getLineAndCharacterOfPosition(next.getStart()).line + 1

			breaks.push(`${file}:${line} rule 1: no blank line between two assertions`)
		}

		// A block opens with a brace, and a case clause holds its list with no
		// brace of its own. Thus a node that is not a clause, and that has no
		// brace in its text, holds no list to read.
		node.forEachChild((child) => {
			const brace = source.text.indexOf('{', child.pos)

			if ((brace !== -1 && brace < child.end) || isCaseClause(child) || isDefaultClause(child)) {
				visit(child)
			}
		})
	}

	visit(source)

	return breaks
}
