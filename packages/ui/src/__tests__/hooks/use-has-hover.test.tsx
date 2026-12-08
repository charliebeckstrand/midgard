import { renderHook } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { useHasHover } from '../../hooks/use-has-hover'
import { NO_HOVER_QUERY } from '../../utilities/media-query'
import { stubMatchMedia } from '../helpers'

/** Records each value that a render reads. */
function Probe({ seen }: { seen: boolean[] }) {
	seen.push(useHasHover())

	return null
}

describe('useHasHover', () => {
	it('returns true when matchMedia reports hover capability', () => {
		stubMatchMedia((query) => query === '(hover: hover)')

		const { result } = renderHook(() => useHasHover())

		expect(result.current).toBe(true)
	})

	it('returns false when matchMedia reports no hover capability', () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY)

		const { result } = renderHook(() => useHasHover())

		expect(result.current).toBe(false)
	})

	it('is true on the server', () => {
		const seen: boolean[] = []

		renderToString(<Probe seen={seen} />)

		expect(seen).toEqual([true])
	})
})
