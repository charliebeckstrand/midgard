import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { writeCookie } from '../../core/cookie'
import type { StoredChoice } from '../../utilities/stored-choice'
import {
	parseChoice,
	readChoice,
	restoreChoiceCookie,
	subscribeChoices,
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

// The `storage` event of a write in another tab can come before this tab can
// read the cookie of that write.
describe('a write in another tab', () => {
	/** Puts `value` in storage as another tab does, and gives this tab the event before the cookie. */
	function writeCopyInOtherTab(value: string | null) {
		if (value === null) localStorage.removeItem(CHOICE.key)
		else localStorage.setItem(CHOICE.key, value)

		window.dispatchEvent(new StorageEvent('storage', { key: CHOICE.key, newValue: value }))
	}

	/** Subscribes to the choices for the case, and returns the values that the subscriber read. */
	function readOnChange() {
		const values: string[] = []

		onTestFinished(subscribeChoices(() => values.push(readChoice(CHOICE))))

		return values
	}

	/** Writes the cookie of the choice alone, in a task of its own. */
	async function writeCookieAlone(value: string) {
		writeCookie(CHOICE.key, value)

		await tick()
	}

	it('gives a subscriber the new value before the new cookie, and then reads the cookie again', async () => {
		await writeCookieAlone('a')

		const values = readOnChange()

		writeCopyInOtherTab('b')

		expect(values).toEqual(['b'])

		// A later render reads the choice again while the cookie is still old.
		expect(readChoice(CHOICE)).toBe('b')

		await writeCookieAlone('b')

		expect(readChoice(CHOICE)).toBe('b')

		// The cookie held the value of the copy, so the cookie wins again.
		await writeCookieAlone('a')

		expect(readChoice(CHOICE)).toBe('a')
	})

	it('reads a later write of this tab', async () => {
		await writeCookieAlone('a')

		readOnChange()

		writeCopyInOtherTab('b')

		writeChoice(CHOICE, 'a')

		expect(readChoice(CHOICE)).toBe('a')
	})

	it('reads the cookie when the copy is not one of the values', async () => {
		await writeCookieAlone('b')

		const values = readOnChange()

		writeCopyInOtherTab('c')

		expect(values).toEqual(['b'])

		// A copy that equals the cookie ends the wait for the cookie.
		writeCopyInOtherTab('b')

		expect(values).toEqual(['b', 'b'])
	})

	it('reads the cookie when the other tab removes the copy', async () => {
		await writeCookieAlone('b')

		const values = readOnChange()

		writeCopyInOtherTab(null)

		expect(values).toEqual(['b'])
	})

	// The other tab removes the copy when its storage refuses a later write.
	it('reads the cookie when the other tab removes a copy that this tab still prefers', async () => {
		await writeCookieAlone('a')

		const values = readOnChange()

		writeCopyInOtherTab('b')

		// The cookie changes two times, and this tab does not read it.
		await writeCookieAlone('b')

		await writeCookieAlone('a')

		writeCopyInOtherTab(null)

		expect(values).toEqual(['b', 'a'])

		// A copy that equals the cookie ends the wait for the cookie.
		writeCopyInOtherTab('a')

		expect(values).toEqual(['b', 'a', 'a'])
	})
})

// With cookies off, the cookie never holds the choice, and a read falls back to storage.
describe('a write that storage refuses', () => {
	/** Refuses each storage write until the returned call, and forgets the choices in memory at the end. */
	function refuseWrites() {
		const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new Error('quota')
		})

		const unsubscribe = subscribeChoices(() => {})

		onTestFinished(() => {
			window.dispatchEvent(new StorageEvent('storage', { key: null }))

			unsubscribe()
		})

		return () => setItem.mockRestore()
	}

	/** Takes the cookie of the choice away, as a browser with cookies off does, in a new task. */
	async function dropCookie() {
		writeCookie(CHOICE.key, '')

		await tick()
	}

	it('keeps the choice in memory for the page', async () => {
		refuseWrites()

		writeChoice(CHOICE, 'b')

		await dropCookie()

		expect(readChoice(CHOICE)).toBe('b')
	})

	// Another tab can prefer the copy to the cookie, so an old copy would hide the new value there.
	it('removes the old copy', () => {
		writeChoice(CHOICE, 'a')

		refuseWrites()

		writeChoice(CHOICE, 'b')

		expect(localStorage.getItem(CHOICE.key)).toBeNull()
	})

	it('reads storage again after a later write that storage takes', async () => {
		const accept = refuseWrites()

		writeChoice(CHOICE, 'b')

		accept()

		writeChoice(CHOICE, 'a')

		await dropCookie()

		expect(readChoice(CHOICE)).toBe('a')
	})

	it('keeps the choice in memory when another tab writes another key', async () => {
		refuseWrites()

		writeChoice(CHOICE, 'b')

		window.dispatchEvent(new StorageEvent('storage', { key: 'other' }))

		await dropCookie()

		expect(readChoice(CHOICE)).toBe('b')
	})
})
