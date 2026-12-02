// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readHydrationChoice, type StoredChoice } from '../../utilities/stored-choice'

// On the server, no cookie of the reader reaches the render, so the server
// render of a stored choice takes its fallback.

const CHOICE: StoredChoice<'a' | 'b'> = { key: 'choice', values: ['a', 'b'], fallback: 'a' }

describe('readHydrationChoice on the server', () => {
	it('gives the fallback', () => {
		expect(readHydrationChoice(CHOICE)).toBe('a')
	})
})
