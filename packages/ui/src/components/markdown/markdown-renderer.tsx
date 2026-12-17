import type { Token, Tokens } from 'marked'
import type { ReactNode } from 'react'
import { Fragment } from 'react'
import type { BundledLanguage } from 'shiki'
import { k } from '../../recipes/kata/markdown'
import { clamp } from '../../utilities/clamp'
import { Code, CodeBlock } from '../code'
import type { MarkdownRangeTexts } from './context'
import { decodeEntities } from './markdown-entities'
import { MarkdownRangeTextProvider } from './markdown-range-text-provider'
import type { MarkdownRange, MarkdownRangePiece, RangeGroup, RangeWalk } from './markdown-ranges'
import {
	atomRange,
	groupInline,
	isRangeGroup,
	overlapping,
	rangeWalk,
	textLines,
	within,
} from './markdown-ranges'
import { safeUrl } from './markdown-safe-url'
import { MarkdownTableScroll } from './markdown-table-scroll'

const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

/** The number of levels that a heading in Markdown source moves down the outline of the page. */
export type MarkdownHeadingOffset = 0 | 1 | 2 | 3 | 4 | 5

/**
 * Draws one piece of a range. `children` is the text of the piece, in the
 * inline elements that hold it.
 */
export type MarkdownRangeRenderer<R extends MarkdownRange = MarkdownRange> = (
	piece: MarkdownRangePiece<R>,
	children: ReactNode,
) => ReactNode

/**
 * A walk that draws ranges, with the renderer of their pieces.
 *
 * @internal
 */
type Draw = RangeWalk & {
	render: MarkdownRangeRenderer
	/** The text that each range in `ranges` drew so far. */
	texts: string[]
	/** The source offset after the last piece that each range in `ranges` drew. */
	ends: number[]
	/**
	 * The range of the group that renders now. The group is one piece around its
	 * tokens, so the text of the range in them draws as text.
	 */
	grouped?: number
}

/**
 * The piece that a {@link MarkdownRenderer} draws when the caller gives no
 * `piece`.
 *
 * @internal
 */
function defaultRangeRenderer({ range }: MarkdownRangePiece, children: ReactNode): ReactNode {
	return (
		<span data-slot="markdown-range" data-range={range.id}>
			{children}
		</span>
	)
}

/**
 * Render a flat list of marked tokens (block or inline) to React nodes,
 * recursing through each token's inline children.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Pure and hook-free itself, so the {@link Markdown} leaf that mounts it stays
 * static and server-renderable. A fenced code token renders through
 * {@link CodeBlock} (a `'use client'` leaf that lazily syntax-highlights), and
 * a table renders in {@link MarkdownTableScroll} (a `'use client'` scroll box).
 * A tree with code or a table therefore gets a client boundary there, and the
 * rest stays static. Raw HTML tokens render nothing: the tree
 * is built only from elements this renderer controls, so source markup never
 * reaches the DOM.
 *
 * marked decodes only the numeric references in a text token, and keeps the
 * other entity references as source text. The renderer decodes text from the
 * source of the token, so that each reference is decoded one time. It decodes
 * text, image `alt`, titles, and link and image destinations, as CommonMark
 * specifies, with the subset of names that {@link decodeEntities} knows. A
 * destination decodes before its scheme check, so `&#106;avascript:` is
 * blocked as `javascript:`. The decoded text goes into React text nodes and
 * attributes, so a decoded `<` shows as a character and is never markup. Code
 * spans and code blocks keep their references literal.
 *
 * A heading takes the level of its source depth plus `headingOffset`, in the
 * range 1 to 6. Its look stays that of its source depth.
 *
 * With `source` and `ranges`, each range that can draw goes through
 * `piece`. The renderer finds each text token in the source with a
 * cursor that moves forward, and cuts the text at the edges of each range. A
 * range in one block that holds each inline element that it touches whole,
 * such as `**4** to **14**`, draws as one piece around those elements. Any
 * other range draws as pieces of text, each in the innermost inline element
 * that holds the text, so a range that ends inside bold or crosses a paragraph
 * break draws as more than one piece. A piece does not go into a link, a
 * fenced code block, or an image `alt`, and it does not hold a link. An escape
 * and a code span do not split. With no range, the walk does not occur.
 *
 * @param tokens - Token list from `marked`'s block lexer or inline lexer.
 * @param headingOffset - The number of levels to add to each heading.
 * @param source - The source that `tokens` came from. The ranges address it.
 * @param ranges - The ranges to draw.
 * @param piece - Draws one piece of a range.
 */
export function MarkdownRenderer({
	tokens,
	headingOffset = 0,
	source,
	ranges,
	piece,
}: {
	tokens: Token[]
	headingOffset?: MarkdownHeadingOffset
	source?: string
	ranges?: readonly MarkdownRange[]
	piece?: MarkdownRangeRenderer
}) {
	const walk = source === undefined ? undefined : rangeWalk(source, ranges)

	const draw = walk && {
		...walk,
		render: piece ?? defaultRangeRenderer,
		texts: walk.ranges.map(() => ''),
		ends: walk.ranges.map(() => 0),
	}

	const nodes = renderChildren(tokens, headingOffset, undefined, draw)

	// Only a caller's renderer reads the text of a range. The walk is done here,
	// so the text of each range is whole before a piece renders.
	if (!draw || !piece) return <>{nodes}</>

	return <MarkdownRangeTextProvider texts={rangeTexts(draw)}>{nodes}</MarkdownRangeTextProvider>
}

/**
 * The text of each range that the walk drew, by its `start`, with each run of
 * white space read as one space.
 *
 * @internal
 */
function rangeTexts(draw: Draw): MarkdownRangeTexts {
	const texts: Record<number, string> = {}

	draw.ranges.forEach((range, index) => {
		texts[range.start] = (draw.texts[index] ?? '').replace(/\s+/g, ' ').trim()
	})

	return texts
}

/**
 * Renders a token list. A heading can be in a blockquote or in a list item, so
 * each level of the tree takes the heading offset. A `taskLabel` reaches the
 * checkbox of a GFM task item, through the paragraph that holds it in a loose
 * item. A nested list does not get it.
 *
 * @internal
 */
function renderChildren(
	tokens: Token[] | undefined,
	offset: number,
	taskLabel?: string,
	draw?: Draw,
): ReactNode {
	if (!draw || !tokens) {
		return tokens?.map((token, index) => renderToken(token, index, offset, taskLabel, draw))
	}

	return groupInline(draw, tokens).map((item, index) =>
		isRangeGroup(item)
			? drawGroup(draw, item, index, offset)
			: renderToken(item, index, offset, taskLabel, draw),
	)
}

/**
 * Draws a {@link RangeGroup} as one piece around its tokens. The tokens render
 * with the walk, so the cursor moves through them and the range takes their
 * text as its name.
 *
 * @internal
 */
function drawGroup(draw: Draw, group: RangeGroup, key: number, offset: number): ReactNode {
	draw.grouped = group.range

	const nodes = group.tokens.map((token, index) =>
		renderToken(token, index, offset, undefined, draw),
	)

	draw.grouped = undefined

	const index = draw.pieces[group.range] ?? 0

	draw.pieces[group.range] = index + 1

	return (
		<Fragment key={key}>
			{draw.render({ range: draw.ranges[group.range] as MarkdownRange, index }, nodes)}
		</Fragment>
	)
}

/**
 * Renders one token. With a walk, the cursor moves to the start of the token
 * before its children render, and past its end after. A token that the source
 * does not hold renders with no ranges, and the cursor stays.
 *
 * @internal
 */
function renderToken(
	token: Token,
	index: number,
	offset: number,
	taskLabel?: string,
	draw?: Draw,
): ReactNode {
	// A render with no ranges takes the plain path, with no closure for each token.
	if (!draw) return renderTokenAt(token, index, offset, taskLabel, undefined)

	return within(draw, token.raw, (found) => renderTokenAt(token, index, offset, taskLabel, found))
}

/**
 * Draws one piece of the range at `range` in the walk. In a group of the
 * range, it draws the text alone.
 *
 * @internal
 */
function drawPiece(
	draw: Draw,
	range: number,
	key: number,
	children: string,
	start: number,
	end: number,
): ReactNode {
	draw.texts[range] = joinPiece(draw, range, children, start)

	draw.ends[range] = end

	// The group around this text is the piece.
	if (draw.grouped === range) return <Fragment key={key}>{children}</Fragment>

	const index = draw.pieces[range] ?? 0

	draw.pieces[range] = index + 1

	return (
		<Fragment key={key}>
			{draw.render({ range: draw.ranges[range] as MarkdownRange, index }, children)}
		</Fragment>
	)
}

/**
 * The text of a range with one more piece. A space joins the piece where the
 * source between it and the piece before it holds white space, such as a line
 * break or a block boundary. Elsewhere, such as across bold in a word, the
 * piece joins directly.
 *
 * @internal
 */
function joinPiece(draw: Draw, range: number, text: string, start: number): string {
	const before = draw.texts[range] ?? ''

	const end = draw.ends[range] ?? 0

	const gap = before !== '' && /\s/.test(draw.source.slice(end, start))

	return gap ? `${before} ${text}` : before + text
}

/**
 * Adds the text of an atom that draws no piece, such as a link, to the name of
 * each range that overlaps the source span from `start` to `end`. As with an
 * atom that draws a piece, a range that covers part of the atom takes all of
 * its text.
 *
 * @internal
 */
function nameAtom(draw: Draw, start: number, end: number, text: string): void {
	for (const range of overlapping(draw, start, end)) {
		draw.texts[range] = joinPiece(draw, range, text, start)

		draw.ends[range] = end
	}
}

/**
 * The text of a text token, with each range that it overlaps drawn as a
 * piece. After a line that the source does not hold, the rest of the token
 * renders with no ranges.
 *
 * @internal
 */
function markText(draw: Draw, raw: string, key: number): ReactNode {
	const nodes: ReactNode[] = []

	textLines(draw, raw).forEach((pieces, row) => {
		if (row > 0) nodes.push('\n')

		for (const piece of pieces) {
			const text = decodeEntities(piece.text)

			nodes.push(
				piece.range === undefined
					? text
					: drawPiece(draw, piece.range, nodes.length, text, piece.start, piece.end),
			)
		}
	})

	return <Fragment key={key}>{nodes}</Fragment>
}

/**
 * The text of a token that does not split, such as an escape: a piece when a
 * range overlaps its source, or the text alone.
 *
 * @internal
 */
function markAtom(draw: Draw | undefined, raw: string, text: string): ReactNode {
	const range = draw && atomRange(draw, raw.length)

	return draw && range !== undefined
		? drawPiece(draw, range, 0, text, draw.cursor, draw.cursor + raw.length)
		: text
}

function renderTokenAt(
	token: Token,
	index: number,
	offset: number,
	taskLabel: string | undefined,
	draw: Draw | undefined,
): ReactNode {
	switch (token.type) {
		case 'heading': {
			const depth = clamp(token.depth, 1, 6) as 1 | 2 | 3 | 4 | 5 | 6

			// The offset moves the level in the outline of the page. The look stays
			// that of the source depth.
			const Tag = HEADING_TAGS[clamp(depth + offset, 1, 6) - 1] ?? 'h1'

			return (
				<Tag key={index} className={k({ level: depth }).heading}>
					{renderChildren(token.tokens, offset, undefined, draw)}
				</Tag>
			)
		}
		case 'paragraph':
			return (
				<p key={index} className={k().paragraph}>
					{renderChildren(token.tokens, offset, taskLabel, draw)}
				</p>
			)
		case 'text':
			if (token.tokens) {
				return (
					<Fragment key={index}>{renderChildren(token.tokens, offset, undefined, draw)}</Fragment>
				)
			}

			return draw ? markText(draw, token.raw, index) : decodeEntities(token.raw)
		case 'strong':
			return (
				<strong key={index} className={k().strong}>
					{renderChildren(token.tokens, offset, undefined, draw)}
				</strong>
			)
		case 'em':
			return (
				<em key={index} className={k().em}>
					{renderChildren(token.tokens, offset, undefined, draw)}
				</em>
			)
		case 'del':
			return (
				<del key={index} className={k().del}>
					{renderChildren(token.tokens, offset, undefined, draw)}
				</del>
			)
		// A link renders its text with no walk. A piece in a link would put a
		// second control in the link, and the link already acts. The cursor moves
		// past the whole link in `within`. The text of the link is still part of
		// the name of each range that overlaps it. A link with a blocked scheme
		// renders the same text with no link, because an `a` with no `href` looks
		// like a link but is not a control. Its text stays out of the walk, as the
		// text of a link does.
		case 'link': {
			if (draw) nameAtom(draw, draw.cursor, draw.limit, plainText(token.tokens ?? []))

			const href = safeUrl(token.href)

			if (href === undefined) {
				return <Fragment key={index}>{renderChildren(token.tokens, offset)}</Fragment>
			}

			return (
				<a key={index} href={href} title={decodeTitle(token.title)} className={k().link}>
					{renderChildren(token.tokens, offset)}
				</a>
			)
		}
		case 'image':
			return (
				<img
					key={index}
					src={safeUrl(token.href, true)}
					alt={imageAlt(token)}
					title={decodeTitle(token.title)}
					className={k().img}
				/>
			)
		case 'codespan':
			return (
				<Code key={index} size="sm">
					{markAtom(draw, token.raw, token.text)}
				</Code>
			)
		case 'code':
			return <CodeBlock key={index} code={token.text} lang={resolveLang(token.lang)} />
		case 'blockquote':
			return (
				<blockquote key={index} className={k().blockquote}>
					{renderChildren(token.tokens, offset, undefined, draw)}
				</blockquote>
			)
		case 'list':
			return renderList(token as Tokens.List, index, offset, draw)
		case 'checkbox':
			// The checkbox cannot be in a `<label>`, because a loose item holds
			// paragraphs and nested lists. The plain text of the item names it.
			return (
				<input
					key={index}
					type="checkbox"
					checked={token.checked}
					disabled
					readOnly
					aria-label={taskLabel}
					className={k().checkbox}
				/>
			)
		case 'table':
			return renderTable(token as Tokens.Table, index, offset, draw)
		case 'hr':
			return <hr key={index} className={k().hr} />
		case 'br':
			return <br key={index} />
		case 'escape':
			return <Fragment key={index}>{markAtom(draw, token.raw, token.text)}</Fragment>
		// Raw HTML, whitespace, and link definitions render nothing.
		default:
			return null
	}
}

/**
 * The text of a link or image title, with its entity references decoded.
 *
 * @internal
 */
function decodeTitle(title: string | null | undefined): string | undefined {
	return title ? decodeEntities(title) : undefined
}

/**
 * The `alt` of an image: the plain text of its parsed description, so that
 * emphasis and escapes do not go into the accessible name. A token with no
 * children gives its raw `text`, with its entity references decoded.
 *
 * @internal
 */
function imageAlt(token: Tokens.Image | Tokens.Generic): string {
	return token.tokens ? plainText(token.tokens) : decodeEntities(token.text)
}

function renderList(token: Tokens.List, key: number, offset: number, draw?: Draw): ReactNode {
	const items = token.items.map((item, index) =>
		draw
			? within(draw, item.raw, (found) => renderListItem(item, index, offset, found))
			: renderListItem(item, index, offset),
	)

	if (token.ordered) {
		const start = typeof token.start === 'number' && token.start !== 1 ? token.start : undefined

		return (
			<ol key={key} className={k().ol} start={start}>
				{items}
			</ol>
		)
	}

	return (
		<ul key={key} className={k().ul}>
			{items}
		</ul>
	)
}

function renderListItem(
	item: Tokens.ListItem,
	index: number,
	offset: number,
	draw?: Draw,
): ReactNode {
	return (
		<li key={index} className={k({ task: item.task }).li}>
			{renderChildren(item.tokens, offset, item.task ? taskLabel(item.tokens) : undefined, draw)}
		</li>
	)
}

/**
 * The accessible name of a task item: the plain text of its first block after
 * the checkbox. In a loose item, the checkbox is in that block. A nested list
 * or a second paragraph is not part of the name. Returns `undefined` for an
 * item with no text.
 *
 * @internal
 */
function taskLabel(tokens: Token[]): string | undefined {
	const first = tokens.find((token) => token.type !== 'checkbox' && token.type !== 'space')

	return (first ? plainText([first]).trim() : '') || undefined
}

/**
 * The text of a token tree, with no markup. It decodes entity references as
 * the renderer does, takes the `alt` of an image, and reads a line break as a
 * space.
 *
 * @internal
 */
function plainText(tokens: Token[]): string {
	return tokens
		.map((token) => {
			switch (token.type) {
				case 'codespan':
				case 'escape':
					return token.text
				case 'image':
					return imageAlt(token)
				case 'br':
					return ' '
				default:
					if ('tokens' in token && token.tokens) return plainText(token.tokens)

					return token.type === 'text' ? decodeEntities(token.raw) : ''
			}
		})
		.join('')
}

function renderTable(token: Tokens.Table, key: number, offset: number, draw?: Draw): ReactNode {
	return (
		<MarkdownTableScroll key={key}>
			<table className={k().table.base}>
				<thead>
					<tr>{token.header.map((cell, index) => renderCell('th', cell, index, offset, draw))}</tr>
				</thead>
				<tbody>{token.rows.map((row, index) => renderRow(row, index, offset, draw))}</tbody>
			</table>
		</MarkdownTableScroll>
	)
}

function renderRow(row: Tokens.TableCell[], index: number, offset: number, draw?: Draw): ReactNode {
	return (
		<tr key={index}>{row.map((cell, column) => renderCell('td', cell, column, offset, draw))}</tr>
	)
}

/** Renders one table cell: a `th` in the head, a `td` in the body. */
function renderCell(
	Cell: 'th' | 'td',
	cell: Tokens.TableCell,
	index: number,
	offset: number,
	draw?: Draw,
): ReactNode {
	// A cell has no `raw`. Its trimmed text is the nearest form of its source,
	// but marked reads `\|` in the source as `|` in the text. The search puts
	// each escape back, so that it finds the cell and not text of a later cell.
	return (
		<Cell key={index} className={k({ align: cell.align ?? undefined })[Cell]}>
			{draw
				? within(draw, cell.text.replaceAll('|', '\\|'), (found) =>
						renderChildren(cell.tokens, offset, undefined, found),
					)
				: renderChildren(cell.tokens, offset)}
		</Cell>
	)
}

/**
 * Resolve a fenced code block's info string to a Shiki grammar id. That is its
 * first word, since info strings carry extra metadata (a filename, say) after
 * the language. An unlabeled fence resolves to `'text'`, Shiki's built-in
 * no-highlight grammar. An id Shiki doesn't bundle still renders: {@link CodeBlock}
 * falls back to plain text rather than throwing.
 */
function resolveLang(lang: string | undefined): BundledLanguage {
	return (lang?.trim().split(/\s+/, 1)[0] || 'text') as BundledLanguage
}
