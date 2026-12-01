import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../../components/collapse'
import { getSlot, renderUI, screen, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

/**
 * A Collapse panel under `mount="active"` animates in place, as a held panel
 * does. The close keeps the panel present until it lands, and the panel then
 * unmounts. Only the panel that is open on the first render skips its entrance.
 * A panel that left the tree plays its entrance when it opens again.
 *
 * Real Motion is necessary: the instant mock removes the motion.
 */
const panel = () => document.querySelector<HTMLElement>('[data-slot="collapse-panel"]')

/** The height of the panel on each frame for 300 ms, `-1` while it is not in the tree. */
async function heightsAfter(during: () => unknown): Promise<number[]> {
	const heights: number[] = []

	const end = performance.now() + budget(300)

	const sampled = new Promise<void>((resolve) => {
		const step = () => {
			const element = panel()

			heights.push(element ? Math.round(element.getBoundingClientRect().height) : -1)

			if (performance.now() < end) requestAnimationFrame(step)
			else resolve()
		}

		requestAnimationFrame(step)
	})

	await during()

	await sampled

	return heights
}

/** Whether the heights pass through a value strictly between the two ends. */
const moves = (heights: number[]) => heights.some((height) => height > 0 && height < 120)

function Disclosure({
	defaultOpen,
	onCloseComplete,
}: {
	defaultOpen: boolean
	onCloseComplete?: () => void
}) {
	const [open, setOpen] = useState(defaultOpen)

	return (
		<Collapse mount="active" open={open} onOpenChange={setOpen} onCloseComplete={onCloseComplete}>
			<CollapseTrigger>Toggle</CollapseTrigger>
			<CollapsePanel>
				<div style={{ height: 120 }} />
			</CollapsePanel>
		</Collapse>
	)
}

const toggle = () => userEvent.click(screen.getByRole('button', { name: 'Toggle' }))

describe('a Collapse panel under mount="active" (real Motion)', () => {
	it('skips the entrance of a panel that is open on the first render', async () => {
		const heights = await heightsAfter(() => renderUI(<Disclosure defaultOpen />))

		expect(heights.filter((height) => height !== 120)).toEqual([])
	})

	it('plays the close, unmounts when it lands, and reports the close once', async () => {
		const onCloseComplete = vi.fn()

		renderUI(<Disclosure defaultOpen onCloseComplete={onCloseComplete} />)

		const heights = await heightsAfter(toggle)

		expect(moves(heights)).toBe(true)

		await waitFor(() => expect(panel()).toBeNull())

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('plays the entrance of a panel that left the tree and opens again', async () => {
		renderUI(<Disclosure defaultOpen />)

		await toggle()

		await waitFor(() => expect(panel()).toBeNull())

		const heights = await heightsAfter(toggle)

		expect(moves(heights)).toBe(true)

		await waitFor(() =>
			expect(Math.round(getSlot(document, 'collapse-panel').getBoundingClientRect().height)).toBe(
				120,
			),
		)
	})

	it('plays the entrance of a panel that mounted closed', async () => {
		renderUI(<Disclosure defaultOpen={false} />)

		expect(panel()).toBeNull()

		const heights = await heightsAfter(toggle)

		expect(moves(heights)).toBe(true)
	})

	it('keeps the same panel when it opens again during its close', async () => {
		renderUI(<Disclosure defaultOpen />)

		const first = panel()

		await toggle()

		await waitFor(() => expect(panel()?.getBoundingClientRect().height).toBeLessThan(120))

		await toggle()

		await waitFor(() => expect(Math.round(panel()?.getBoundingClientRect().height ?? 0)).toBe(120))

		expect(panel()).toBe(first)

		expect(panel()?.inert).toBe(false)
	})
})
