// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	activeCue,
	alignWords,
	splitWords,
	wordKeys,
	wordStarts,
} from '../../components/highlight/highlight-words'
import type { HighlightWord } from '../../components/highlight/types'

/** A cue for each word, one second each, from 0. */
function cues(...words: string[]): HighlightWord[] {
	return words.map((text, index) => ({ text, start: index, end: index + 1 }))
}

const toKeys = (text: string) => wordKeys(splitWords(text))

describe('splitWords', () => {
	it('keeps each character, in order', () => {
		const text = '  "Hello," she said — don\'t go!  '

		expect(
			splitWords(text)
				.map((part) => part.text)
				.join(''),
		).toBe(text)
	})

	it('keeps the punctuation and the spaces outside each word', () => {
		expect(splitWords('Hi, you.').map((part) => [part.text, part.word?.index ?? null])).toEqual([
			['Hi', 0],
			[', ', null],
			['you', 1],
			['.', null],
		])
	})

	it('keeps an apostrophe or a hyphen between letters in the word', () => {
		expect(toKeys("Don't co-op, l’été, mother-in-law")).toEqual([
			'dont',
			'coop',
			'lete',
			'motherinlaw',
		])
	})
})

describe('alignWords', () => {
	it('maps each cue to its word, with the case, accents, and punctuation ignored', () => {
		expect(alignWords(toKeys('The café was open.'), cues(' the', 'Cafe,', 'was', 'OPEN'))).toEqual([
			[0, 0],
			[1, 1],
			[2, 2],
			[3, 3],
		])
	})

	it('maps a cue that is not in the text to null, and goes on after it', () => {
		expect(alignWords(toKeys('going to the store'), cues('gonna', 'the', 'store'))).toEqual([
			null,
			[2, 2],
			[3, 3],
		])
	})

	it('does not take a copy of a common word far ahead', () => {
		const text = 'it is going to rain, so take a coat and the hat and the scarf'

		const ranges = alignWords(toKeys(text), cues('it', 'is', 'gonna', 'the', 'rain'))

		// "the" is not near enough, so it lights nothing, and "rain" still lights.
		expect(ranges).toEqual([[0, 0], [1, 1], null, null, [4, 4]])
	})

	it('gets past text that the audio does not speak', () => {
		const text = 'Chapter one. Photo by a friend of the author, used with thanks. The hare ran.'

		expect(alignWords(toKeys(text), cues('chapter', 'one', 'the', 'hare', 'ran')).slice(2)).toEqual(
			[
				[12, 12],
				[13, 13],
				[14, 14],
			],
		)
	})

	it('maps a cue of two words to the range of both', () => {
		expect(alignWords(toKeys('in New York today'), cues('in', 'New York', 'today'))).toEqual([
			[0, 0],
			[1, 2],
			[3, 3],
		])
	})

	it('maps a cue with no letters to null', () => {
		expect(alignWords(toKeys('a b'), cues('a', '...', 'b'))).toEqual([[0, 0], null, [1, 1]])
	})
})

describe('activeCue', () => {
	const timed: HighlightWord[] = [
		{ text: 'a', start: 1, end: 2 },
		{ text: 'b', start: 2, end: 2.5 },
		{ text: 'c', start: 3, end: 4 },
	]

	it('gives the cue that the time is in', () => {
		expect([1, 1.9, 2, 3.5].map((time) => activeCue(timed, time))).toEqual([0, 0, 1, 2])
	})

	it('gives the cue before a pause between two cues', () => {
		expect([2.5, 2.7, 2.99].map((time) => activeCue(timed, time))).toEqual([1, 1, 1])
	})

	it('gives -1 before the first cue and after the end of the last', () => {
		expect([0, 0.99, 4, 9].map((time) => activeCue(timed, time))).toEqual([-1, -1, -1, -1])
	})

	it('gives -1 for no cues', () => {
		expect(activeCue([], 1)).toBe(-1)
	})
})

describe('wordStarts', () => {
	it('gives each word the start of its first cue', () => {
		const timed = cues('the', 'hare', 'ran')

		expect(wordStarts(3, alignWords(toKeys('the hare ran'), timed), timed)).toEqual([0, 1, 2])
	})

	it('gives a word in no cue the time of the word before it', () => {
		const timed = cues('run', 'race')

		expect(wordStarts(3, alignWords(toKeys('run a race'), timed), timed)).toEqual([0, 0, 1])
	})

	it('gives the words before the first cue the time of the first word in a cue', () => {
		const timed = cues('hare')

		expect(wordStarts(3, alignWords(toKeys('photo: hare ran'), timed), timed)).toEqual([0, 0, 0])
	})

	it('gives a cue of two words to each of its words', () => {
		const timed: HighlightWord[] = [
			{ text: 'gonna', start: 0, end: 1 },
			{ text: 'go going', start: 4, end: 5 },
		]

		expect(wordStarts(2, alignWords(toKeys('go going'), timed), timed)).toEqual([4, 4])
	})

	it('gives no time when no cue has a word', () => {
		expect(wordStarts(2, [null], cues('x'))).toEqual([undefined, undefined])
	})
})
