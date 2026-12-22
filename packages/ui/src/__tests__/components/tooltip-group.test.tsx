// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTooltipGroup } from '../../components/tooltip/tooltip-group'

// The store reads only the timers. The setups install the real clock again
// after each test.
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

describe('createTooltipGroup', () => {
	it('is warm while a tooltip is open and for the grace period after the close', () => {
		const group = createTooltipGroup(() => 300)

		const onChange = vi.fn()

		group.subscribe(onChange)

		expect(group.warm()).toBe(false)

		const close = group.open(vi.fn())

		expect(group.warm()).toBe(true)

		close()

		vi.advanceTimersByTime(299)

		expect(group.warm()).toBe(true)

		vi.advanceTimersByTime(1)

		expect(group.warm()).toBe(false)

		// One call for each change of `warm`.
		expect(onChange).toHaveBeenCalledTimes(2)
	})

	it('hands over from the open tooltip to the next, and the old close starts no grace period', () => {
		const group = createTooltipGroup(() => 300)

		const first = vi.fn()

		const closeFirst = group.open(first)

		const closeSecond = group.open(vi.fn())

		expect(first).toHaveBeenCalledOnce()

		// The close of the first tooltip comes after the handover.
		closeFirst()

		vi.advanceTimersByTime(1000)

		expect(group.warm()).toBe(true)

		closeSecond()

		vi.advanceTimersByTime(300)

		expect(group.warm()).toBe(false)
	})

	it('stays warm when a tooltip opens in the grace period', () => {
		const group = createTooltipGroup(() => 300)

		group.open(vi.fn())()

		vi.advanceTimersByTime(200)

		group.open(vi.fn())

		vi.advanceTimersByTime(1000)

		expect(group.warm()).toBe(true)
	})

	it('stays warm while a held tooltip stays open through the handover', () => {
		const group = createTooltipGroup(() => 300)

		const closeHeld = group.open(vi.fn())

		group.open(vi.fn())()

		vi.advanceTimersByTime(1000)

		expect(group.warm()).toBe(true)

		closeHeld()

		vi.advanceTimersByTime(300)

		expect(group.warm()).toBe(false)
	})

	it('hands over from each open tooltip', () => {
		const group = createTooltipGroup(() => 300)

		const held = vi.fn()

		const second = vi.fn()

		group.open(held)

		group.open(second)

		group.open(vi.fn())

		// One call from each tooltip that opened after it.
		expect(held).toHaveBeenCalledTimes(2)

		expect(second).toHaveBeenCalledOnce()
	})

	it('stays warm when the open tooltip closes in its handover', () => {
		const group = createTooltipGroup(() => 300)

		const close = group.open(() => close())

		group.open(vi.fn())

		vi.advanceTimersByTime(1000)

		expect(group.warm()).toBe(true)
	})

	it('turns cold at once on dispose, in the grace period or with a tooltip open', () => {
		const group = createTooltipGroup(() => 300)

		group.open(vi.fn())()

		group.dispose()

		expect(group.warm()).toBe(false)

		const handover = vi.fn()

		group.open(handover)

		group.dispose()

		expect(group.warm()).toBe(false)

		// The next open after a dispose hands over from no tooltip.
		group.open(vi.fn())

		expect(handover).not.toHaveBeenCalled()
	})
})
