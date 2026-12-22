'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode, RefObject } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useKeyedStore } from '../../hooks/use-keyed-store'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { MarkScope } from '../../primitives/mark'
import { TOUCH_MULTI_TAP_WINDOW } from '../../primitives/touch/use-touch-tap'
import { noop } from '../../utilities/noop'
import type {
	HighlightColor,
	HighlightContextValue,
	HighlightLeaf,
	HighlightVariant,
} from './context'
import { HighlightContext } from './context'
import { WORD } from './highlight-mark'
import type { HighlightSpeech } from './highlight-speech'
import type { HighlightRange } from './highlight-words'
import { alignWords, wordStarts } from './highlight-words'
import type { HighlightMedia, HighlightWord } from './types'
import type { HighlightClock } from './use-highlight-clock'
import { useHighlightClock } from './use-highlight-clock'
import { useHighlightSpoken } from './use-highlight-spoken'

/** The source of a {@link Highlight}: a media with its timed words, or a speech. */
type HighlightSource =
	| {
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
			speech?: never
	  }
	| {
			words?: never
			media?: never
			/**
			 * The speech that speaks the text of the parts, in place of a media. The
			 * speech engine reports each word that it speaks, so the words need no
			 * times. The `Highlight` stops the speech when it unmounts.
			 */
			speech: HighlightSpeech
	  }

/** Props for {@link Highlight}. */
export type HighlightProps = ComponentProps<'div'> &
	HighlightSource & {
		/** The content. Each {@link HighlightText} inside it, at any depth, takes part. */
		children: ReactNode
		/**
		 * The shape of the mark of the lit word: a light fill with a thin outline,
		 * or a bar under the word. The outline also gives the lit word the full ink
		 * of the text. The underline keeps the ink of the text.
		 *
		 * @defaultValue 'outline'
		 */
		variant?: HighlightVariant
		/**
		 * The color of the mark. `'aurora'` turns the hue through the spectrum, as
		 * the ring of the `aurora` Focus setting does.
		 *
		 * @defaultValue 'blue'
		 */
		color?: HighlightColor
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

// The media and the words of a speech `Highlight`, which has neither.
const NO_MEDIA: RefObject<HighlightMedia | null> = { current: null }

const NO_WORDS: readonly HighlightWord[] = []

/** The last press on a word: the word and the time of the press. */
type Press = { word: Element; at: number }

/** Whether `next` is the second press of a double click or a double tap after `last`. */
function isDoublePress(last: Press | null, next: Press): boolean {
	return last?.word === next.word && next.at - last.at <= TOUCH_MULTI_TAP_WINDOW
}

/** What a press on a word does to the source of a {@link Highlight}. */
type PressTarget = {
	/** Stops the read-along at the start, with no lit word. */
	reset: () => void
	/** Moves the source to the word at `index` among the words of all parts. */
	move: (index: number) => void
	/** Moves the source to the word at `index`, and plays it. */
	playFrom: (index: number) => void
}

/** The {@link PressTarget} of a media, which moves to the time of a word. */
function mediaTarget(
	media: HighlightMedia,
	clock: Pick<HighlightClock, 'start' | 'stop'>,
	starts: readonly (number | undefined)[],
): PressTarget {
	return {
		reset: () => {
			media.pause()

			media.currentTime = 0

			// The stop comes after the pause and the seek. Some media fire their
			// events at once, such as the playback of an `Audio`. A read at a time
			// past the start then starts the read-along again.
			clock.stop()
		},
		move: (index) => {
			clock.start()

			const time = starts[index]

			if (time !== undefined) media.currentTime = time
		},
		playFrom: (index) => {
			clock.start()

			const time = starts[index]

			if (time === undefined) return

			media.currentTime = time

			// A play that cannot start leaves the media paused, so a refusal needs
			// no handling here.
			if (media.paused) media.play().catch(noop)
		},
	}
}

/** The {@link PressTarget} of a speech, which moves to the word itself. */
function speechTarget(speech: HighlightSpeech): PressTarget {
	return {
		reset: () => speech.stop(),
		move: (index) => speech.seek(index),
		playFrom: (index) => {
			speech.seek(index)

			speech.play()
		},
	}
}

/**
 * Answers a press on `word`. A double press plays from the word. A single
 * press on the lit word resets the read-along. A single press on another word
 * moves to the word.
 */
function pressWord(target: PressTarget, word: Element, index: number | undefined, double: boolean) {
	if (!double && word.hasAttribute('data-active')) {
		target.reset()

		return
	}

	if (index === undefined) return

	if (double) target.playFrom(index)
	else target.move(index)
}

/** The word under `target`, or `null` for a press on no word. */
function pressedWord(target: EventTarget | null): Element | null {
	return target instanceof Element ? target.closest(WORD) : null
}

/** The index of `word` among the words of all leaves, or `undefined` outside each leaf. */
function pressedIndex(layout: Layout, word: Element): number | undefined {
	for (const [leaf, offset] of layout.offsets) {
		const node = leaf.node.current

		if (!node?.contains(word)) continue

		return offset + Array.prototype.indexOf.call(node.querySelectorAll(WORD), word)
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

/** The {@link PressTarget} of the source, or `null` while a media is not in its ref. */
function pressTarget(
	speech: HighlightSpeech | undefined,
	media: RefObject<HighlightMedia | null> | undefined,
	clock: Pick<HighlightClock, 'start' | 'stop'>,
	starts: readonly (number | undefined)[],
): PressTarget | null {
	if (speech) return speechTarget(speech)

	const element = media?.current

	return element ? mediaTarget(element, clock, starts) : null
}

/** Whether the source of a {@link Highlight} plays now. */
function isPlaying(
	speech: HighlightSpeech | undefined,
	media: RefObject<HighlightMedia | null> | undefined,
): boolean {
	if (speech) return !speech.paused

	return media?.current?.paused === false
}

/** The element of the first lit word in reading order, or `null` for no lit word. */
function firstLitWord(lit: ReadonlyMap<HighlightLeaf, HighlightRange>): Element | null {
	const [entry] = lit

	if (!entry) return null

	const [leaf, [first]] = entry

	return leaf.node.current?.querySelectorAll(WORD)[first] ?? null
}

const readLit =
	(lit: ReadonlyMap<HighlightLeaf, HighlightRange>) =>
	(leaf: HighlightLeaf): HighlightRange | null =>
		lit.get(leaf) ?? null

/**
 * A scope that lights each word of its text while an audio, a video, or the
 * speech of the browser speaks it, for a read-along. Write the text in
 * {@link HighlightText} parts inside it, such as one for a heading and one for
 * each paragraph. One list of `words` covers each part, in reading order. A
 * `speech` in place of `words` and `media` speaks the parts in reading order.
 *
 * @remarks The words of the audio pair with the words of the text in order.
 * The pairs come from the longest runs of words that the two share. The case,
 * the accents, and the punctuation do not count. A word of the audio with no
 * pair lights nothing. An example is a word that the text does not hold. Another
 * example is a common word, such as "the", with no copy near its neighbors.
 * Text that the audio does not speak, such as a caption, stays unlit. In a pause
 * between two words, the word before the pause stays lit. While the source
 * plays, a lit word that is not fully in view scrolls into view. The lit word
 * holds a `Mark` under its text, so no glyph moves. The mark travels from word
 * to word along a line. On the next line, the new word lights at once, and the
 * mark that left fades. A word that breaks across lines takes a mark on each
 * line, and the next mark shows at once. The mark follows the reduced motion of
 * the platform and the Mark motion setting of `AppearanceProvider`. When either
 * reduces the motion, the mark does not travel, and each word lights at once,
 * also a brief one. The highlight is visual only: the reader hears the word that it marks. A single press on a word that is not
 * lit moves the media to the start of the word, and it does not play or pause
 * it. A single press on the lit word pauses the media, moves it to its start,
 * and lights no word. A double click or a double tap on a word plays the media
 * from the word, and does not select it. A word with no time moves the media
 * to the word before it. A press acts on a `speech` in the same way, by the
 * word in place of its time. With a `speech`, the lit words are the words that
 * the speech engine reports, so no pair is found.
 */
export function Highlight({
	words,
	media,
	speech,
	variant = 'outline',
	color = 'blue',
	children,
	ref,
	...props
}: HighlightProps) {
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
		setLayout(buildLayout(order, words ?? NO_WORDS))
	}, [order, words])

	const { active, start, stop } = useHighlightClock(media ?? NO_MEDIA, words ?? NO_WORDS)

	const spoken = useHighlightSpoken(speech, order)

	// A press on a word moves the media to the word, and a press on the lit word
	// resets the read-along. A second press on the same word inside the window
	// of a double tap also plays the media, so a double click or a double tap
	// plays the media from the word. One listener on the root serves each word.
	// A single press that ends a selection of text moves nothing, so the reader
	// can still select and copy the text. The browser selects the word of a
	// double click, and that selection would cover the lit fill while the media
	// plays. Thus the press that plays the word clears the selection. A drag, a
	// double click that drags, and a triple click still select.
	useEffect(() => {
		const node = root.current

		if (!node) return

		let last: Press | null = null

		const handleClick = (event: MouseEvent) => {
			const target = pressTarget(speech, media, { start, stop }, layout.starts)

			const word = pressedWord(event.target)

			if (!(target && word)) return

			const press = { word, at: event.timeStamp }

			const double = isDoublePress(last, press)

			last = double ? null : press

			const selection = window.getSelection()

			if (double) selection?.removeAllRanges()
			else if (selection?.isCollapsed === false) return

			pressWord(target, word, pressedIndex(layout, word), double)
		}

		node.addEventListener('click', handleClick)

		return () => node.removeEventListener('click', handleClick)
	}, [layout, media, speech, start, stop])

	const range = spoken ?? layout.ranges[active]

	const lit = useMemo(() => litLeaves(layout.offsets, range), [layout, range])

	const reducedMotion = usePrefersReducedMotionReader()

	// While the source plays, a lit word that is not fully in view scrolls in by
	// the shortest distance. Thus the reader keeps the place in a long text. A
	// word in view moves nothing. A paused source scrolls nothing, so the reader
	// can scroll away from a pause or a press.
	useEffect(() => {
		const word = firstLitWord(lit)

		if (!(word && isPlaying(speech, media))) return

		const observer = new IntersectionObserver(([entry]) => {
			observer.disconnect()

			if (!entry || entry.intersectionRatio >= 1 || !isPlaying(speech, media)) return

			word.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' })
		})

		observer.observe(word)

		return () => observer.disconnect()
	}, [lit, media, speech, reducedMotion])

	const store = useKeyedStore(lit, readLit)

	const value = useMemo<HighlightContextValue>(
		() => ({
			register: (leaf) => {
				setLeaves((list) => [...list, leaf])

				return () => setLeaves((list) => list.filter((item) => item !== leaf))
			},
			store,
			root,
			variant,
			color,
		}),
		[store, variant, color],
	)

	return (
		<HighlightContext value={value}>
			<div data-slot="highlight" {...props} ref={setRefs}>
				<MarkScope flow>{children}</MarkScope>
			</div>
		</HighlightContext>
	)
}
