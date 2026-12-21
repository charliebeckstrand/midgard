'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode, RefObject } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useKeyedStore } from '../../hooks/use-keyed-store'
import { TOUCH_MULTI_TAP_WINDOW } from '../../primitives/touch/use-touch-tap'
import { noop } from '../../utilities/noop'
import type { HighlightContextValue, HighlightLeaf } from './context'
import { HighlightContext } from './context'
import type { HighlightRange } from './highlight-words'
import { alignWords, wordStarts } from './highlight-words'
import type { HighlightMedia, HighlightWord } from './types'
import type { HighlightClock } from './use-highlight-clock'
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
	 * The media that speaks the words: an audio or video element, or the
	 * playback of an `Audio`. The `Highlight` reads the ref when it mounts and
	 * when `words` changes. Thus render the media in the same commit as the
	 * `Highlight`.
	 */
	media: RefObject<HighlightMedia | null>
	/** The content. Each {@link HighlightText} inside it, at any depth, takes part. */
	children: ReactNode
}

/** The words of each leaf in the reading order, and the words of each cue. */
type Layout = {
	/** The index of the first word of each leaf among the words of all leaves. */
	offsets: ReadonlyMap<HighlightLeaf, number>
	/** The range of each cue among the words of all leaves ({@link alignWords}). */
	ranges: readonly (HighlightRange | null)[]
	/** The time of each word among the words of all leaves ({@link wordStarts}). */
	starts: readonly (number | undefined)[]
}

const EMPTY: Layout = { offsets: new Map(), ranges: [], starts: [] }

// A word of a part, which a press moves the media to.
const WORD = '[data-slot="highlight-word"]'

/** The last press on a word: the word and the time of the press. */
type Press = { word: Element; at: number }

/** Whether `next` is the second press of a double click or a double tap after `last`. */
function isDoublePress(last: Press | null, next: Press): boolean {
	return last?.word === next.word && next.at - last.at <= TOUCH_MULTI_TAP_WINDOW
}

/** Moves `media` to `time`. No time moves nothing. */
function moveMedia(media: HighlightMedia, time: number | undefined) {
	if (time !== undefined) media.currentTime = time
}

/** Moves `media` to `time` and plays it, for a double click or a double tap. */
function playFrom(media: HighlightMedia, time: number | undefined) {
	if (time === undefined) return

	media.currentTime = time

	// A play that cannot start leaves the media paused, so a refusal needs no
	// handling here.
	if (media.paused) media.play().catch(noop)
}

/**
 * Answers a press on `word`. A double press plays the media from the word. A
 * single press on the lit word pauses the media, moves it to its start, and
 * lights no word. A single press on another word moves the media to the word.
 */
function pressWord(
	media: HighlightMedia,
	clock: Pick<HighlightClock, 'start' | 'stop'>,
	word: Element,
	time: number | undefined,
	double: boolean,
) {
	if (!double && word.hasAttribute('data-active')) {
		clock.stop()

		media.pause()

		media.currentTime = 0

		return
	}

	clock.start()

	if (double) playFrom(media, time)
	else moveMedia(media, time)
}

/** The word under `target`, or `null` for a press on no word. */
function pressedWord(target: EventTarget | null): Element | null {
	return target instanceof Element ? target.closest(WORD) : null
}

/**
 * The time of `word`, which a press moves the media to, or `undefined` for a
 * word with no time.
 */
function pressedTime(layout: Layout, word: Element): number | undefined {
	for (const [leaf, offset] of layout.offsets) {
		const node = leaf.node.current

		if (!node?.contains(word)) continue

		const index = Array.prototype.indexOf.call(node.querySelectorAll(WORD), word)

		return layout.starts[offset + index]
	}

	return undefined
}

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

	const ranges = alignWords(keys, cues)

	return { offsets, ranges, starts: wordStarts(keys.length, ranges, cues) }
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
 * the lit word is a background, so no glyph moves. The highlight is visual only: the
 * reader hears the word that it marks. A single press on a word that is not
 * lit moves the media to the start of the word, and it does not play or pause
 * it. A single press on the lit word pauses the media, moves it to its start,
 * and lights no word. A double click or a double tap on a word plays the media
 * from the word. A word with no time moves the media to the word before it.
 */
export function Highlight({ words, media, children, ref, ...props }: HighlightProps) {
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

	const { active, start, stop } = useHighlightClock(media, words)

	// A press on a word moves the media to the word, and a press on the lit word
	// resets the read-along. A second press on the same word inside the window
	// of a double tap also plays the media, so a double click or a double tap
	// plays the media from the word. One listener on the root serves each word.
	// A single press that ends a selection of text moves nothing, so the reader
	// can still select and copy the text. The browser selects the word of a
	// double click.
	useEffect(() => {
		const node = root.current

		if (!node) return

		let last: Press | null = null

		const handleClick = (event: MouseEvent) => {
			const element = media.current

			const word = pressedWord(event.target)

			if (!(element && word)) return

			const press = { word, at: event.timeStamp }

			const double = isDoublePress(last, press)

			last = double ? null : press

			if (!double && window.getSelection()?.isCollapsed === false) return

			pressWord(element, { start, stop }, word, pressedTime(layout, word), double)
		}

		node.addEventListener('click', handleClick)

		return () => node.removeEventListener('click', handleClick)
	}, [layout, media, start, stop])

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
			<div data-slot="highlight" {...props} ref={setRefs}>
				{children}
			</div>
		</HighlightContext>
	)
}
