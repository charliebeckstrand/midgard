import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'

describe('useKeyedStore', () => {
	it('reads the snapshot of the first render in that render', () => {
		const seen: boolean[] = []

		function Probe() {
			const store = useKeyedStore('a', keyMatcher<string>)

			seen.push(store.get('a'))

			return null
		}

		render(<Probe />)

		expect(seen[0]).toBe(true)
	})
})
