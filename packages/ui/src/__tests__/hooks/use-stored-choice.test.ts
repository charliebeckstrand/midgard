import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { readCookie } from '../../core/cookie'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import type { StoredChoice } from '../../utilities/stored-choice'
import { readChoice } from '../../utilities/stored-choice'

const FIRST: StoredChoice<'a' | 'b'> = { key: 'first', values: ['a', 'b'], fallback: 'a' }

const SECOND: StoredChoice<'a' | 'b'> = { key: 'second', values: ['a', 'b'], fallback: 'a' }

describe('useStoredChoice', () => {
	it('writes to the choice of the last render', () => {
		const { result, rerender } = renderHook(({ choice }) => useStoredChoice(choice), {
			initialProps: { choice: FIRST },
		})

		rerender({ choice: SECOND })

		act(() => result.current[1]('b'))

		expect(readChoice(SECOND)).toBe('b')

		expect(readChoice(FIRST)).toBe('a')
	})

	it('gives back the cookie of a new choice that is only in localStorage', () => {
		localStorage.setItem(SECOND.key, 'b')

		const { rerender } = renderHook(({ choice }) => useStoredChoice(choice), {
			initialProps: { choice: FIRST },
		})

		rerender({ choice: SECOND })

		expect(readCookie(SECOND.key)).toBe('b')
	})
})
