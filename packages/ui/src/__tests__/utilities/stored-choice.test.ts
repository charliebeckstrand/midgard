import { describe, expect, it, vi } from 'vitest'
import { writeCookie } from '../../core/cookie'
import type { StoredChoice } from '../../utilities/stored-choice'
import {
	parseChoice,
	readChoice,
	restoreChoiceCookie,
	writeChoice,
} from '../../utilities/stored-choice'
import { tick } from '../helpers/frames'

const CHOICE: StoredChoice<'a' | 'b'> = {
	key: 'choice',
	values: ['a', 'b'],
	fallback: 'a',
}

describe('readChoice', () => {
	it('reads the cookies of the page once in one task', () => {
		writeCookie(CHOICE.key, 'b')

		const cookie = vi.spyOn(document, 'cookie', 'get')

		// Each render of each subscriber reads its choice.
		for (let i = 0; i < 10; i++) expect(readChoice(CHOICE)).toBe('b')

		expect(cookie).toHaveBeenCalledOnce()
	})

	// A page reads many choices in each render: one read of the cookies serves each of them.
	it('reads the cookies of the page once in one task for each choice', () => {
		const other: StoredChoice<'x' | 'y'> = { key: 'other', values: ['x', 'y'], fallback: 'x' }

		writeCookie(CHOICE.key, 'b')

		writeCookie(other.key, 'y')

		const cookie = vi.spyOn(document, 'cookie', 'get')

		expect(readChoice(CHOICE)).toBe('b')

		expect(readChoice(other)).toBe('y')

		expect(cookie).toHaveBeenCalledOnce()
	})

	it('reads a cookie that changes from outside in a later task', async () => {
		expect(readChoice(CHOICE)).toBe('a')

		// Another tab writes the cookie of the choice.
		writeCookie(CHOICE.key, 'b')

		await tick()

		expect(readChoice(CHOICE)).toBe('b')
	})

	it('reads the value that writeChoice stores in the same task', () => {
		writeCookie(CHOICE.key, 'a')

		expect(readChoice(CHOICE)).toBe('a')

		writeChoice(CHOICE, 'b')

		expect(readChoice(CHOICE)).toBe('b')
	})

	it('reads the cookie that restoreChoiceCookie gives back in the same task', () => {
		localStorage.setItem(CHOICE.key, 'b')

		restoreChoiceCookie(CHOICE)

		localStorage.removeItem(CHOICE.key)

		expect(readChoice(CHOICE)).toBe('b')
	})

	it('reads a renamed value as its new value', async () => {
		const renamed: StoredChoice<'a' | 'b'> = { ...CHOICE, renamed: { old: 'b' } }

		localStorage.setItem(CHOICE.key, 'old')

		expect(readChoice(renamed)).toBe('b')

		writeCookie(CHOICE.key, 'old')

		await tick()

		expect(readChoice(renamed)).toBe('b')

		// The server reads the cookie.
		expect(parseChoice(renamed, 'old')).toBe('b')

		// Only the old values count, not a key that each object has.
		expect(parseChoice(renamed, 'constructor')).toBe('a')

		expect(parseChoice(CHOICE, 'old')).toBe('a')

		// A value of the choice with the old name wins over the rename.
		expect(parseChoice({ ...renamed, renamed: { b: 'a' } }, 'b')).toBe('b')
	})
})
