import { expect, it, onTestFinished, vi } from 'vitest'
import { tooltipBody } from '../../../components/tooltip/tooltip-body-loader'
import { holdTooltipLoad } from '../../mocks/tooltip-body-loader'

it('keeps the current tooltip load on hold when an earlier case releases its load', async ({
	signal,
}) => {
	const releaseFirst = holdTooltipLoad()
	const first = tooltipBody.load()

	const releaseSecond = holdTooltipLoad()
	const second = tooltipBody.load()

	const listener = vi.fn()
	onTestFinished(tooltipBody.subscribe(listener))

	// A case that timed out can resume after the next case starts.
	releaseFirst()

	const winner = await Promise.race([first.then(() => 'first'), second.then(() => 'second')])

	expect(winner).toBe('first')

	expect(listener).not.toHaveBeenCalled()

	expect(tooltipBody.read()).toBeNull()

	signal.throwIfAborted()
	releaseSecond()

	const module = await second

	expect(tooltipBody.read()).toBe(module)

	expect(listener).toHaveBeenCalledTimes(1)
})
