import { foldText } from '../../core/fold-text'
import type { HighlightWord } from './types'

/**
 * One part of a text that {@link splitWords} gives: a word, or the text between
 * two words.
 *
 * @internal
 */
export type HighlightPart = {
	/** The text of the part, as the source writes it. */
	text: string
	/** The word, or `null` for the text between two words. */
	word: {
		/** The fold of the word, which {@link alignWords} compares. */
		key: string
		/** The place of the word among the words of the text, from 0. */
		index: number
	} | null
}

/** The lit range of a cue: the index of its first word and of its last word. @internal */
export type HighlightRange = readonly [first: number, last: number]

// A word is a run of letters, marks, and digits. An apostrophe or a hyphen
// between two such runs stays in the word, as in "don't" and "co-op".
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu

// The joiners that a word can hold. The key drops them, so "co-op" from the
// text and "coop" from a transcript give the same key.
const JOINER = /['’-]/g

/**
 * Splits `text` into its words and the text between them. Each character of
 * `text` is in one part, in order, so the parts joined give `text` again.
 *
 * @remarks The split is a pure function of the text, so the server and the
 * client give the same parts, and the hydration matches. Punctuation and
 * spaces are outside each word.
 * @internal
 */
export function splitWords(text: string): HighlightPart[] {
	const parts: HighlightPart[] = []

	let last = 0

	let words = 0

	for (const match of text.matchAll(WORD)) {
		if (match.index > last) parts.push({ text: text.slice(last, match.index), word: null })

		parts.push({
			text: match[0],
			word: { key: foldText(match[0]).replace(JOINER, ''), index: words++ },
		})

		last = match.index + match[0].length
	}

	if (last < text.length) parts.push({ text: text.slice(last), word: null })

	return parts
}

/**
 * The key of each word of `parts`, in order.
 *
 * @internal
 */
export function wordKeys(parts: readonly HighlightPart[]): string[] {
	return parts.flatMap((part) => (part.word ? [part.word.key] : []))
}

/**
 * The start and the end of each word of `parts` in their text, in order.
 *
 * @internal
 */
export function wordSpans(parts: readonly HighlightPart[]): HighlightRange[] {
	const spans: HighlightRange[] = []

	let at = 0

	for (const part of parts) {
		if (part.word) spans.push([at, at + part.text.length])

		at += part.text.length
	}

	return spans
}

/**
 * The words of the text that each cue speaks.
 *
 * @param keys - The key of each word of the text, in reading order.
 * @param cues - The cues of the audio, in time order.
 * @returns The range of words of each cue, at the index of the cue, or `null`
 * for a cue that matches no word.
 * @remarks The words of the cues pair with the words of the text in order, by
 * runs of words that the two share ({@link matchWords}). A word of the audio
 * that is not in the text pairs with nothing, and text that the audio does not
 * speak, such as a caption, stays unpaired. A cue of more than one word takes
 * the range from its first paired word to its last.
 * @internal
 */
export function alignWords(
	keys: readonly string[],
	cues: readonly HighlightWord[],
): (HighlightRange | null)[] {
	const words = cues.map((cue) => wordKeys(splitWords(cue.text)))

	const matched = matchWords(keys, words.flat())

	let at = 0

	return words.map((list) => {
		const places = matched.slice(at, at + list.length).filter((place) => place !== -1)

		at += list.length

		return places.length === 0 ? null : [Math.min(...places), Math.max(...places)]
	})
}

/** The bounds of a search: the start and the end in the text, then in the cues. */
type Span = readonly [textLow: number, textHigh: number, cueLow: number, cueHigh: number]

/** A run of equal words: its start in the text, its start in the cues, and its length. */
type Run = readonly [text: number, cue: number, size: number]

/**
 * The longest run of equal words of `text` and `cue` inside `span`. Of two
 * runs of one length, the run that starts first in the text wins.
 *
 * @param places - The places of each word in `cue`, in order.
 */
function longestRun(
	text: readonly string[],
	places: ReadonlyMap<string, readonly number[]>,
	[textLow, textHigh, cueLow, cueHigh]: Span,
): Run {
	let best: Run = [textLow, cueLow, 0]

	// The length of the run that ends at each place of the cue, at the word of
	// the text before this one.
	let runs = new Map<number, number>()

	for (let at = textLow; at < textHigh; at++) {
		const next = new Map<number, number>()

		for (const place of places.get(text[at] as string) ?? []) {
			if (place < cueLow) continue

			if (place >= cueHigh) break

			const size = (runs.get(place - 1) ?? 0) + 1

			next.set(place, size)

			if (size > best[2]) best = [at - size + 1, place - size + 1, size]
		}

		runs = next
	}

	return best
}

/**
 * The place in `text` of each word of `cue`, or -1 for a word with no pair.
 *
 * @remarks It pairs the longest run of words that the two share, and then
 * does the same on each side of that run, as `difflib` of Python does. Thus a
 * pair sits in a run of pairs where the two agree, and a common word, such as
 * "the", does not pair with a copy far from its neighbors.
 */
function matchWords(text: readonly string[], cue: readonly string[]): number[] {
	const places = new Map<string, number[]>()

	cue.forEach((word, place) => {
		const list = places.get(word)

		if (list) list.push(place)
		else places.set(word, [place])
	})

	const matched = cue.map(() => -1)

	const spans: Span[] = [[0, text.length, 0, cue.length]]

	for (let span = spans.pop(); span; span = spans.pop()) {
		const [textAt, cueAt, size] = longestRun(text, places, span)

		if (size === 0) continue

		for (let step = 0; step < size; step++) matched[cueAt + step] = textAt + step

		const [textLow, textHigh, cueLow, cueHigh] = span

		spans.push([textLow, textAt, cueLow, cueAt], [textAt + size, textHigh, cueAt + size, cueHigh])
	}

	return matched
}

/**
 * The time to which a press on each word of the text moves the media.
 *
 * @param count - The count of the words of the text.
 * @param ranges - The range of each cue ({@link alignWords}).
 * @param cues - The cues, in time order.
 * @returns The time of each word, at the index of the word. A word in a cue
 * takes the start of its first cue. A word in no cue takes the time of the
 * word before it, or of the first word after it at the start of the text. The
 * time is `undefined` when no cue has a word.
 * @internal
 */
export function wordStarts(
	count: number,
	ranges: readonly (HighlightRange | null)[],
	cues: readonly HighlightWord[],
): (number | undefined)[] {
	const starts: (number | undefined)[] = Array.from({ length: count })

	ranges.forEach((range, index) => {
		if (!range) return

		for (let word = range[0]; word <= range[1]; word++) {
			starts[word] ??= (cues[index] as HighlightWord).start
		}
	})

	// A word in no cue takes the time of the word before it.
	for (let word = 1; word < count; word++) starts[word] ??= starts[word - 1]

	// The words before the first word in a cue take its time.
	for (let word = count - 2; word >= 0; word--) starts[word] ??= starts[word + 1]

	return starts
}

/**
 * The index of the cue that the media speaks at `time`.
 *
 * @param cues - The cues, in time order.
 * @returns The index, or -1 before the first cue and after the end of the last.
 * In a pause between two cues, it gives the cue before the pause.
 * @remarks A transcript ends each word before the next word starts, so the
 * time is often in a pause, such as at a comma. The word before the pause
 * stays lit, so the lit word moves from word to word with no blink.
 * @internal
 */
export function activeCue(cues: readonly HighlightWord[], time: number): number {
	let low = 0

	let high = cues.length - 1

	let found = -1

	// The last cue that starts at or before `time`.
	while (low <= high) {
		const middle = (low + high) >> 1

		if ((cues[middle] as HighlightWord).start <= time) {
			found = middle

			low = middle + 1
		} else {
			high = middle - 1
		}
	}

	const last = cues.at(-1)

	return last && time >= last.end ? -1 : found
}
