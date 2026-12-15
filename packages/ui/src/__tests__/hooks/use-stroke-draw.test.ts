import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useStrokeDraw } from '../../hooks/use-stroke-draw'
import { frame } from '../helpers/frames'

describe('useStrokeDraw', () => {
	// A stroke of zero length paints a dot where its cap is.
	it('hides the stroke at zero length, and shows it whole once it draws', async () => {
		const { result } = renderHook(() => useStrokeDraw(false))

		const { pathLength, opacity } = result.current

		expect(opacity.get()).toBe(0)

		await act(async () => {
			pathLength.set(0.4)

			await frame()
		})

		expect(opacity.get()).toBe(1)
	})
})
