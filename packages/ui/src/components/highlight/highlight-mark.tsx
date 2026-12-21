'use client'

import type { CSSProperties } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { useResizeObserver } from '../../hooks/use-resize-observer'
import { alignHue } from '../../primitives/focus/focus-hue'
import { Mark } from '../../primitives/mark'
import { k } from '../../recipes/kata/highlight'
import type { HighlightContextValue } from './context'

/** The selector of a word of a part. @internal */
export const WORD = '[data-slot="highlight-word"]'

/** The place of one line of a word that breaks, from the start corner of the first line. */
type Line = Required<Pick<CSSProperties, 'insetInlineStart' | 'top' | 'width' | 'height'>>

// A word on one line, whose mark fills the word.
const ONE_LINE: readonly Line[] = []

/** The place of each line of `word`, or {@link ONE_LINE} when the word does not break. */
function measureLines(word: Element): readonly Line[] {
	const boxes = [...word.getClientRects()]

	const [first] = boxes

	if (first === undefined || boxes.length < 2) return ONE_LINE

	const style = getComputedStyle(word)

	const rtl = style.direction === 'rtl'

	// The word has its padding only at its start and at its end. Each line also
	// takes it at the break, so each mark has the same space around its text.
	const pad = Number.parseFloat(style.paddingInlineStart)

	return boxes.map((box, index) => {
		const start = index === 0 ? 0 : pad

		const end = index === boxes.length - 1 ? 0 : pad

		return {
			insetInlineStart: (rtl ? first.right - box.right : box.left - first.left) - start,
			top: box.top - first.top,
			width: box.width + start + end,
			height: box.height,
		}
	})
}

/**
 * The mark of the lit word. A word that breaks across lines, such as a word
 * with a hyphen, takes one mark for each of its lines, because one box cannot
 * follow the two. With `cue`, it is the cue of the word under the pointer: a muted
 * copy of the mark in the same boxes, which does not travel.
 *
 * @internal
 */
export function HighlightMark({
	variant,
	color,
	root,
	cue = false,
}: Pick<HighlightContextValue, 'variant' | 'color' | 'root'> & { cue?: boolean }) {
	const node = useRef<HTMLSpanElement>(null)

	const [lines, setLines] = useState<readonly Line[] | null>(null)

	const measure = () => {
		const word = node.current?.closest(WORD)

		if (word) setLines(measureLines(word))
	}

	// The mark mounts only when the lines are known, before the first paint of the
	// lit word. Thus it never travels to a box that spans the lines of the word.
	useLayoutEffect(measure, [])

	// A new width of the text can break the word, or put it on one line again.
	useResizeObserver(root, measure)

	// Each mark mounts its own turn of the hue. In phase with the document, the
	// hue goes on from word to word. A new color or a new line mounts a new turn too.
	useLayoutEffect(() => {
		const word = node.current?.closest(WORD)

		if (word) alignHue(word)
	})

	if (lines === null) return <span ref={node} hidden />

	const look = k({ variant, color })

	const Box = cue ? 'span' : Mark

	const className = cn(cue ? look.cue : look.mark)

	if (lines === ONE_LINE) return <Box ref={node} className={className} />

	return lines.map((line, index) => (
		<span
			key={line.top}
			ref={index === 0 ? node : undefined}
			className={cn(look.line)}
			style={line}
		>
			<Box className={className} />
		</span>
	))
}
