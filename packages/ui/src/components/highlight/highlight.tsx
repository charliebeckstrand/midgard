'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode, RefObject } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { useKeyedStore } from '../../hooks/use-keyed-store'
import { k } from '../../recipes/kata/highlight'
import type { HighlightContextValue, HighlightLeaf } from './context'
import { HighlightContext } from './context'
import type { HighlightRange } from './highlight-words'
import { alignWords } from './highlight-words'
import type { HighlightWord } from './types'
import { useHighlightClock } from './use-highlight-clock'

/** Props for {@link Highlight}. */
export type HighlightProps = ComponentProps<'div'> & {
	/**
	 * The words of the audio, each with its time span, in time order. Each word
	 * lights its word of the text while the media speaks it. Keep the array
	 * stable across renders, because a new array aligns the text again.
	 */
	words: readonly HighlightWord[]
	/**
	 * The audio or video element that speaks the words. The `Highlight` reads
	 * the ref when it mounts and when `words` changes. Thus render the element
	 * in the same commit as the `Highlight`.
	 */
	media: RefObject<HTMLMediaElement | null>
	/** The content. Each {@link HighlightText} inside it, at any depth, takes part. */
	children: ReactNode
}

/** The words of each leaf in the reading order, and the words of each cue. */
type Layout = {
	/** The index of the first word of each leaf among the words of all leaves. */
	offsets: ReadonlyMap<HighlightLeaf, number>
	/** The range of each cue among the words of all leaves ({@link alignWords}). */
	ranges: readonly (HighlightRange | null)[]
}

const EMPTY: Layout = { offsets: new Map(), ranges: [] }

/** Sorts two leaves in the order of their elements in the document. */
function byDocumentOrder(a: HighlightLeaf, b: HighlightLeaf): number {
	const node = b.node.current

	if (!(a.node.current && node)) return 0

	return a.node.current.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

/** Whether two lists hold the same leaves in the same order. */
function sameOrder(a: readonly HighlightLeaf[], b: readonly HighlightLeaf[]): boolean {
	return a.length === b.length && a.every((leaf, index) => leaf === b[index])
}

/** The {@link Layout} of `leaves`, in reading order, for `cues`. */
function buildLayout(leaves: readonly HighlightLeaf[], cues: readonly HighlightWord[]): Layout {
	const offsets = new Map<HighlightLeaf, number>()

	const keys: string[] = []

	for (const leaf of leaves) {
		offsets.set(leaf, keys.length)

		keys.push(...leaf.keys)
	}

	return { offsets, ranges: alignWords(keys, cues) }
}

/** The lit range of each leaf that holds a word of `range`, as indexes of its own words. */
function litLeaves(
	offsets: ReadonlyMap<HighlightLeaf, number>,
	range: HighlightRange | null | undefined,
): ReadonlyMap<HighlightLeaf, HighlightRange> {
	const lit = new Map<HighlightLeaf, HighlightRange>()

	if (!range) return lit

	for (const [leaf, offset] of offsets) {
		const first = Math.max(range[0], offset) - offset

		const last = Math.min(range[1], offset + leaf.keys.length - 1) - offset

		if (first <= last) lit.set(leaf, [first, last])
	}

	return lit
}

const readLit =
	(lit: ReadonlyMap<HighlightLeaf, HighlightRange>) =>
	(leaf: HighlightLeaf): HighlightRange | null =>
		lit.get(leaf) ?? null

/**
 * A scope that lights each word of its text while an audio or a video speaks
 * it, for a read-along. Write the text in {@link HighlightText} parts inside
 * it, such as one for a heading and one for each paragraph. One list of
 * `words` covers each part, in reading order.
 *
 * @remarks The words of the audio pair with the words of the text in order.
 * The pairs come from the longest runs of words that the two share. The case,
 * the accents, and the punctuation do not count. A word of the audio with no
 * pair lights nothing. An example is a word that the text does not hold. Another
 * example is a common word, such as "the", with no copy near its neighbors.
 * Text that the audio does not speak, such as a caption, stays unlit. The fill of
 * the lit word paints behind the text, so no glyph moves. A background between
 * the Highlight and its text covers the fill, so put a background outside the
 * Highlight or on it. The highlight is visual only: the
 * reader hears the word that it marks.
 */
export function Highlight({ words, media, children, ref, className, ...props }: HighlightProps) {
	const root = useRef<HTMLDivElement>(null)

	const setRefs = useComposedRefs(root, ref)

	const [leaves, setLeaves] = useState<readonly HighlightLeaf[]>([])

	// The leaves in reading order.
	const [order, setOrder] = useState<readonly HighlightLeaf[]>([])

	const [layout, setLayout] = useState(EMPTY)

	// The reading order comes from the document, which only an effect can read.
	// A keyed move of a part renders no part again, so the order also follows
	// each move of a node inside the root.
	useEffect(() => {
		const sort = () => {
			const next = leaves.toSorted(byDocumentOrder)

			setOrder((current) => (sameOrder(current, next) ? current : next))
		}

		sort()

		const node = root.current

		if (!node) return

		const observer = new MutationObserver(sort)

		observer.observe(node, { childList: true, subtree: true })

		return () => observer.disconnect()
	}, [leaves])

	// The pairs of a long text take time to find. Thus a passive effect finds
	// them after the paint.
	useEffect(() => {
		setLayout(buildLayout(order, words))
	}, [order, words])

	const active = useHighlightClock(media, words)

	const lit = useMemo(() => litLeaves(layout.offsets, layout.ranges[active]), [layout, active])

	const store = useKeyedStore(lit, readLit)

	const value = useMemo<HighlightContextValue>(
		() => ({
			register: (leaf) => {
				setLeaves((list) => [...list, leaf])

				return () => setLeaves((list) => list.filter((item) => item !== leaf))
			},
			store,
		}),
		[store],
	)

	return (
		<HighlightContext value={value}>
			<div data-slot="highlight" {...props} ref={setRefs} className={cn(k.root, className)}>
				{children}
			</div>
		</HighlightContext>
	)
}
