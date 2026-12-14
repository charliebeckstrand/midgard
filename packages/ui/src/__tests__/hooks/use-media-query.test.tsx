import { renderHook } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from '../../hooks/use-media-query'
import { attach, stubMatchMedia } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

const QUERY = '(min-width: 640px)'

/** Records each value that a render reads. */
function Probe({ seen }: { seen?: boolean[] }) {
	const matches = useMediaQuery(QUERY)

	seen?.push(matches)

	return null
}

describe('useMediaQuery', () => {
	it('returns false when the query does not match', () => {
		stubMatchMedia(() => false)

		const { result } = renderHook(() => useMediaQuery(QUERY))

		expect(result.current).toBe(false)
	})

	it('returns true when the query matches', () => {
		stubMatchMedia((query) => query === QUERY)

		const { result } = renderHook(() => useMediaQuery(QUERY))

		expect(result.current).toBe(true)
	})

	it('subscribes to the matchMedia change event', () => {
		const addEventListener = vi.fn()

		const removeEventListener = vi.fn()

		stubMatchMedia(() => false, { addEventListener, removeEventListener })

		const { unmount } = renderHook(() => useMediaQuery('(min-width: 1024px)'))

		expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function))

		unmount()

		expect(removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
	})

	it('follows a new query', () => {
		const addEventListener = vi.fn()

		stubMatchMedia((query) => query === '(min-width: 1024px)', { addEventListener })

		const { result, rerender } = renderHook(({ query }) => useMediaQuery(query), {
			initialProps: { query: QUERY },
		})

		rerender({ query: '(min-width: 1024px)' })

		expect(result.current).toBe(true)

		expect(addEventListener).toHaveBeenCalledTimes(2)
	})

	it('is false on the server', () => {
		const seen: boolean[] = []

		renderToString(<Probe seen={seen} />)

		expect(seen).toEqual([false])
	})

	it('does not render again after the hydration when the query does not match', () => {
		stubMatchMedia(() => false)

		const container = attach(serverMarkup(<Probe />))

		const seen: boolean[] = []

		const { onRecoverableError } = hydrate(container, <Probe seen={seen} />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(seen).toEqual([false])
	})

	it('is false in the hydration render, and true after it, when the query matches', () => {
		stubMatchMedia((query) => query === QUERY)

		const container = attach(serverMarkup(<Probe />))

		const seen: boolean[] = []

		const { onRecoverableError } = hydrate(container, <Probe seen={seen} />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(seen).toEqual([false, true])
	})
})
