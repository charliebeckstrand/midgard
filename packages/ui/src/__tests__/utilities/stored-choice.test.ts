import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { writeCookie } from '../../core/cookie'
import {
	readChoice,
	restoreChoiceCookie,
	type StoredChoice,
	subscribeChoices,
	writeChoice,
} from '../../utilities/stored-choice'

const CHOICE: StoredChoice<'a' | 'b'> = {
	key: 'choice',
	values: ['a', 'b'],
	fallback: 'a',
}

// Subscribes a listener for the rest of the case.
function subscribe() {
	const listener = vi.fn()

	onTestFinished(subscribeChoices(listener))

	return listener
}

describe('readChoice', () => {
	it('reads the cookies of the page once while a subscriber exists', () => {
		writeCookie(CHOICE.key, 'b')

		subscribe()

		const cookie = vi.spyOn(document, 'cookie', 'get')

		// Each render of each subscriber reads its choice.
		for (let i = 0; i < 10; i++) expect(readChoice(CHOICE)).toBe('b')

		expect(cookie).toHaveBeenCalledTimes(1)
	})

	it('reads the value that writeChoice stores', () => {
		subscribe()

		expect(readChoice(CHOICE)).toBe('a')

		writeChoice(CHOICE, 'b')

		expect(readChoice(CHOICE)).toBe('b')
	})

	it('reads the cookie that restoreChoiceCookie gives back', () => {
		subscribe()

		expect(readChoice(CHOICE)).toBe('a')

		localStorage.setItem(CHOICE.key, 'b')

		// The cookie holds no value, so the read gets the value in localStorage.
		expect(readChoice(CHOICE)).toBe('b')

		restoreChoiceCookie(CHOICE)

		localStorage.removeItem(CHOICE.key)

		expect(readChoice(CHOICE)).toBe('b')
	})

	it.each([
		['the choice', CHOICE.key],
		['all of storage', null],
	])('reads the cookie that another tab writes when a storage event clears %s', (_, key) => {
		const listener = subscribe()

		expect(readChoice(CHOICE)).toBe('a')

		// Another tab writes the key and the cookie of the choice.
		writeCookie(CHOICE.key, 'b')

		window.dispatchEvent(new StorageEvent('storage', { key }))

		expect(listener).toHaveBeenCalledOnce()

		expect(readChoice(CHOICE)).toBe('b')
	})

	it('reads the cookie again in each read when no subscriber exists', () => {
		subscribeChoices(vi.fn())()

		expect(readChoice(CHOICE)).toBe('a')

		// With no subscriber, no storage event tells of a write in another tab.
		writeCookie(CHOICE.key, 'b')

		expect(readChoice(CHOICE)).toBe('b')
	})
})
