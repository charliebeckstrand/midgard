'use client'

import type { ReactNode } from 'react'
import { cloneElement, isValidElement } from 'react'
import { cn } from '../../core/cn'
import { foldText } from '../../core/fold-text'
import { k } from '../../recipes/kata/grid'
import { useGridHighlight } from './context'

/** The static highlight-mark class, composed once, not per marked run. @internal */
const MARK_CLASS = cn(k.cell.mark)

/** A text with a character outside ASCII, whose fold can move the offsets. @internal */
const NOT_ASCII = /\P{ASCII}/u

/**
 * The span in `text` of each code unit of its fold ({@link foldText}).
 * `from[i]` and `to[i]` are the start and the end, in `text`, of the character
 * that folded unit `i` comes from.
 *
 * @remarks The fold can change the length of a text. `é` written as `e` and a
 * combining accent folds to one unit, and `각` folds to three. Thus an offset
 * in the folded text is not an offset in the original. The map folds each
 * character alone, and gives each of its units the span of that character.
 * A character that folds to no unit, such as a combining accent, extends the
 * span of the unit before it. Thus a mark holds the accent with its letter.
 * The fold of each character alone has the length of the fold of the full
 * text. The lower case does not change the length of a text with no accents.
 * @internal
 */
function foldSpans(text: string): { from: number[]; to: number[] } {
	const from: number[] = []

	const to: number[] = []

	let at = 0

	for (const char of text) {
		const units = foldText(char).length

		const next = at + char.length

		if (units === 0 && to.length > 0) to[to.length - 1] = next

		for (let unit = 0; unit < units; unit++) {
			from.push(at)

			to.push(next)
		}

		at = next
	}

	return { from, to }
}

/**
 * Splits a plain-text run into its unmarked segments and `<mark>`-wrapped
 * matches: each occurrence of `query`, with the case and the accents ignored
 * ({@link foldText}), in its original form. Returns the string untouched when
 * it holds no match, so a cell with no match keeps its bare text node and not
 * an array wrapper.
 *
 * The scan runs on the folded text. An ASCII text folds to the same length, so
 * each folded offset is the original offset. Otherwise the offsets map back
 * through {@link foldSpans}.
 *
 * @param foldedQuery - The fold of the query, not empty, so the scan folds
 *   only the text; the match slice still comes from the original run.
 * @internal
 */
function markString(text: string, foldedQuery: string): ReactNode {
	const folded = foldText(text)

	let from = folded.indexOf(foldedQuery)

	if (from === -1) return text

	// The common case keeps the offsets, and pays for no map.
	const spans = NOT_ASCII.test(text) ? foldSpans(text) : null

	const segments: ReactNode[] = []

	let last = 0

	let key = 0

	while (from !== -1) {
		const foldedEnd = from + foldedQuery.length

		// Two matches can meet inside one character that folds to two units.
		// The first mark then holds the character, and the second starts after it.
		const start = spans ? Math.max(spans.from[from] as number, last) : from

		const end = spans ? (spans.to[foldedEnd - 1] as number) : foldedEnd

		if (end > start) {
			if (start > last) segments.push(text.slice(last, start))

			segments.push(
				<mark key={key++} className={MARK_CLASS}>
					{text.slice(start, end)}
				</mark>,
			)

			last = end
		}

		from = folded.indexOf(foldedQuery, foldedEnd)
	}

	if (last < text.length) segments.push(text.slice(last))

	return segments
}

/**
 * Marks every occurrence of `query` in a cell's rendered content, walking into
 * string and number leaves. Those leaves include ones nested inside a custom
 * `cell` node, whose elements are cloned around their re-marked children. Any
 * non-text node (an icon, an image, an SVG drawing) stays untouched. It ignores the case and
 * the accents ({@link foldText}), as the quick search does. A query that folds
 * to no text, such as the empty query, returns the node as-is.
 *
 * @remarks A literal substring scan, not a regex, so a query carrying regex
 * metacharacters marks literally and no escaping is needed.
 * @internal
 */
export function highlightMatches(node: ReactNode, query: string): ReactNode {
	const folded = foldText(query)

	return folded === '' ? node : walk(node, folded)
}

/** The elements whose text takes no HTML element inside it, such as the drawing of a gauge. @internal */
const UNMARKED: ReadonlySet<unknown> = new Set(['svg', 'option', 'textarea'])

/**
 * Recurses the node tree, marking text leaves and cloning elements around their
 * marked children.
 *
 * @remarks Each child keeps its key and its place, so React keeps its element,
 * its state, and its focus as a query comes and goes. `Children.map` gives new
 * keys, and each child then mounts again.
 * @internal
 */
function walk(node: ReactNode, foldedQuery: string): ReactNode {
	// String() is identity on a string, so both text-leaf kinds share one scan.
	if (typeof node === 'string' || typeof node === 'number') {
		return markString(String(node), foldedQuery)
	}

	if (Array.isArray(node)) {
		return node.map((child) => walk(child, foldedQuery))
	}

	if (isValidElement(node)) {
		const children = (node.props as { children?: ReactNode }).children

		if (children == null || UNMARKED.has(node.type)) return node

		// Children in a list of arguments need no keys, as the ones of the JSX.
		return Array.isArray(children)
			? cloneElement(node, undefined, ...children.map((child) => walk(child, foldedQuery)))
			: cloneElement(node, undefined, walk(children, foldedQuery))
	}

	return node
}

/**
 * Marks the matches of the highlight search in the content of a cell. It reads
 * the query itself, so a new query renders this node and not the cell around it.
 *
 * @internal
 */
function GridHighlighted({ children }: { children: ReactNode }): ReactNode {
	const query = useGridHighlight()

	return query == null ? children : highlightMatches(children, query)
}

/**
 * The content of a cell of `column`, set to mark the matches of the highlight
 * search. The search scans only a column with a `value`, so the cell of any
 * other column reads no query, and a new query does not render it.
 *
 * @internal
 */
export function searchedContent(column: { value?: unknown }, content: ReactNode): ReactNode {
	return column.value != null && content != null ? (
		<GridHighlighted>{content}</GridHighlighted>
	) : (
		content
	)
}
