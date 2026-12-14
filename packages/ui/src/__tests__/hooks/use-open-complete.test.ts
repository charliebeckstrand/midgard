import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useOpenComplete } from '../../hooks/use-open-complete'

describe('useOpenComplete', () => {
	// After a close, `AnimatePresence` holds a portal panel for its exit. Thus
	// Motion can call the handler of the last open render when the enter ends late.
	it('does not report an enter that lands after the close, and reports the next open', () => {
		const onOpenComplete = vi.fn()

		const arrival = { opacity: 1 }

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) => useOpenComplete(open, arrival, onOpenComplete),
			{ initialProps: { open: true } },
		)

		// The handler that the panel of the open render keeps.
		const land = result.current.onAnimationComplete

		rerender({ open: false })

		land(arrival)

		expect(onOpenComplete).not.toHaveBeenCalled()

		rerender({ open: true })

		result.current.onAnimationComplete(arrival)

		expect(onOpenComplete).toHaveBeenCalledOnce()
	})

	it('reports one time for each open', () => {
		const onOpenComplete = vi.fn()

		const { result, rerender } = renderHook(
			({ open }: { open: boolean }) => useOpenComplete(open, 'open', onOpenComplete),
			{ initialProps: { open: true } },
		)

		result.current.report()

		result.current.report()

		expect(onOpenComplete).toHaveBeenCalledOnce()

		rerender({ open: false })

		rerender({ open: true })

		result.current.report()

		expect(onOpenComplete).toHaveBeenCalledTimes(2)
	})

	// A Collapse with no animation reports as it renders, with no landing.
	it('reports through report while the panel is closed', () => {
		const onOpenComplete = vi.fn()

		const { result } = renderHook(() => useOpenComplete(false, 'open', onOpenComplete))

		result.current.report()

		expect(onOpenComplete).toHaveBeenCalledOnce()
	})
})
