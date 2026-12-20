'use client'

import type { ComponentProps, ReactNode, RefObject } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useKeyedStore } from '../../hooks/use-keyed-store'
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
	 * The audio or video element that speaks the words. Render the element in
	 * the same commit as the `Highlight`, because the `Highlight` reads the ref
	 * when it mounts and when `words` changes.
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

/** The {@link Layout} of `leaves` for `cues`. */
function buildLayout(leaves: readonly HighlightLeaf[], cues: readonly HighlightWord[]): Layout {
	const offsets = new Map<HighlightLeaf, number>()

	const keys: string[] = []

	for (const leaf of leaves.toSorted(byDocumentOrder)) {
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
 * @remarks The words of the audio pair with the words of the text in order,
 * by the longest runs of words that the two share, with the case, the accents,
 * and the punctuation ignored. A word of the audio with no pair lights nothing,
 * such as a word that the text does not hold, or a common word, such as "the",
 * whose only copies are far from its neighbors. Text that the audio does not
 * speak, such as a caption, stays unlit. The lit word changes only its
 * background, so the text does not move. The highlight is visual only: the
 * reader hears the word that it marks.
 */
export function Highlight({ words, media, children, ...props }: HighlightProps) {
	const [leaves, setLeaves] = useState<readonly HighlightLeaf[]>([])

	const [layout, setLayout] = useState(EMPTY)

	// The reading order comes from the document, which only an effect can read.
	// The pairing of a long text takes time, and no word lights before the media
	// plays, so a passive effect does it after the paint.
	useEffect(() => {
		setLayout(buildLayout(leaves, words))
	}, [leaves, words])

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
			<div data-slot="highlight" {...props}>
				{children}
			</div>
		</HighlightContext>
	)
}
