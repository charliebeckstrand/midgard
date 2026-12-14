import { render } from '@testing-library/react'
import type { RefObject } from 'react'
import { describe, expect, it } from 'vitest'
import { useMountedRef } from '../../hooks/use-mounted-ref'

describe('useMountedRef', () => {
	it('reads false in the first render, true after the mount, and false after the unmount', () => {
		const seen: boolean[] = []

		const probe: { mounted?: RefObject<boolean> } = {}

		function Probe() {
			const mounted = useMountedRef()

			probe.mounted = mounted

			seen.push(mounted.current)

			return null
		}

		const { unmount } = render(<Probe />)

		expect(seen).toEqual([false])

		expect(probe.mounted?.current).toBe(true)

		unmount()

		expect(probe.mounted?.current).toBe(false)
	})
})
