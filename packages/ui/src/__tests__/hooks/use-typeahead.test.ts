import { renderHook } from '@testing-library/react'
import { describe, expect } from 'vitest'
import type { TypeaheadState } from '../../hooks/a11y/use-typeahead'
import { isTypeaheadKey, matchTypeahead, useTypeahead } from '../../hooks/a11y/use-typeahead'
import { it } from '../helpers/fake-clock'

describe('matchTypeahead', () => {
	// The idle reset never fires in these tests, so the timer does nothing.
	function makeState(): TypeaheadState {
		return { query: '', reset: { set: () => {}, clear: () => {}, pending: () => false } }
	}

	function makeItems(labels: string[]) {
		return labels.map((label) => {
			const item = document.createElement('div')

			item.textContent = label

			return item
		})
	}

	it('matches the first item whose label starts with the typed character', () => {
		const items = makeItems(['Apple', 'Banana', 'Cherry'])

		expect(matchTypeahead(makeState(), items, 'b', -1)).toBe(1)
	})

	it('builds a prefix from distinct characters across calls', () => {
		const items = makeItems(['Cat', 'Car', 'Dog'])

		const state = makeState()

		expect(matchTypeahead(state, items, 'c', -1)).toBe(0)

		expect(matchTypeahead(state, items, 'a', 0)).toBe(0)

		expect(matchTypeahead(state, items, 'r', 0)).toBe(1)
	})

	it('cycles through items when the same character repeats', () => {
		const items = makeItems(['Ant', 'Bee', 'Ape', 'Bat'])

		const state = makeState()

		expect(matchTypeahead(state, items, 'a', -1)).toBe(0)

		expect(matchTypeahead(state, items, 'a', 0)).toBe(2)

		// Wraps back to the first "a" item past the end.
		expect(matchTypeahead(state, items, 'a', 2)).toBe(0)
	})

	it('ignores the case and the accents of the label and of the key', () => {
		const items = makeItems(['Apple', 'École', 'Zoë'])

		expect(matchTypeahead(makeState(), items, 'e', -1)).toBe(1)

		expect(matchTypeahead(makeState(), items, 'É', -1)).toBe(1)

		const state = makeState()

		expect(matchTypeahead(state, items, 'z', -1)).toBe(2)

		expect(matchTypeahead(state, items, 'o', 2)).toBe(2)

		expect(matchTypeahead(state, items, 'e', 2)).toBe(2)
	})

	it('ignores a key that folds to no text, such as a lone combining mark', () => {
		const items = makeItems(['कम', 'कि', 'कल'])

		const state = makeState()

		expect(matchTypeahead(state, items, 'क', -1)).toBe(0)

		expect(matchTypeahead(state, items, '\u093F', 0)).toBeNull()

		expect(state.query).toBe('क')

		expect(matchTypeahead(makeState(), items, '\u0301', -1)).toBeNull()
	})

	it('cycles on a repeated key whose fold holds more than one code point', () => {
		const items = makeItems(['한국', '한글', '일본'])

		const state = makeState()

		expect(matchTypeahead(state, items, '한', 0)).toBe(1)

		expect(matchTypeahead(state, items, '한', 1)).toBe(0)
	})

	it('restarts the idle window on a key that folds to no text', () => {
		let sets = 0

		const state: TypeaheadState = {
			query: '',
			reset: { set: () => void sets++, clear: () => {}, pending: () => false },
		}

		matchTypeahead(state, makeItems(['कि']), '\u093F', -1)

		expect(sets).toBe(1)
	})

	it('takes a Space only when a label goes on with it', () => {
		const items = makeItems(['Alpha', 'Newest', 'New folder'])

		const state = makeState()

		// A Space alone starts no prefix.
		expect(matchTypeahead(state, items, ' ', 0)).toBeNull()

		for (const key of 'new') matchTypeahead(state, items, key, 0)

		expect(matchTypeahead(state, items, ' ', 1)).toBe(2)

		// No label has a second Space, so the prefix stays "new ".
		expect(matchTypeahead(state, items, ' ', 2)).toBeNull()

		expect(matchTypeahead(state, items, 'f', 2)).toBe(2)
	})

	it('reads aria-label in preference to text content', () => {
		const items = makeItems(['ignored'])

		items[0]?.setAttribute('aria-label', 'Zebra')

		expect(matchTypeahead(makeState(), items, 'z', -1)).toBe(0)

		expect(matchTypeahead(makeState(), items, 'i', -1)).toBeNull()
	})

	it('returns null when nothing matches', () => {
		const items = makeItems(['Apple', 'Banana'])

		expect(matchTypeahead(makeState(), items, 'z', -1)).toBeNull()
	})
})

describe('useTypeahead', () => {
	const labels = ['Apple', 'Banana', 'Blueberry']

	const labelAt = (index: number) => labels[index] ?? ''

	it('skips a disabled index of an indexed list', () => {
		const { result } = renderHook(() => useTypeahead())

		expect(result.current.matchIndexed(3, labelAt, (index) => index === 1, 'b', -1)).toBe(2)
	})

	it('starts a new prefix after a pause of the reader', async ({ clock }) => {
		const { result } = renderHook(() => useTypeahead())

		expect(result.current.matchIndexed(3, labelAt, undefined, 'b', -1)).toBe(1)

		await clock.advance(600)

		expect(result.current.matchIndexed(3, labelAt, undefined, 'a', 1)).toBe(0)
	})
})

describe('isTypeaheadKey', () => {
	// Space belongs to the widget, which selects or presses with it.
	it('takes a printable key and not Space', () => {
		expect(isTypeaheadKey({ key: 'a', ctrlKey: false, metaKey: false, altKey: false })).toBe(true)

		expect(isTypeaheadKey({ key: ' ', ctrlKey: false, metaKey: false, altKey: false })).toBe(false)
	})
})
