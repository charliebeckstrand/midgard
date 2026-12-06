import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../../components/collapse'
import { act, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { sampleTravel, sampleWindow } from '../helpers/sample'

/**
 * A Collapse panel under `mount="active"` animates in place, as a held panel
 * does. The close keeps the panel present until it lands, and the panel then
 * unmounts. Only the panel that is open on the first render skips its entrance.
 * A panel that left the tree plays its entrance when it opens again.
 *
 * Real Motion is necessary: the instant mock removes the motion.
 */
const panel = () => document.querySelector<HTMLElement>('[data-slot="collapse-panel"]')

/** The height of the panel, `-1` while it is not in the tree. */
const panelHeight = () => {
	const element = panel()

	return element ? Math.round(element.getBoundingClientRect().height) : -1
}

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

const trigger = () => screen.getByRole('button', { name: 'Toggle' })

const toggle = () => userEvent.click(trigger())

/**
 * Toggles the panel in one task, and commits the change before it returns.
 * Thus a sampler that starts next reads the first frame of the tween, and no
 * round trip of a user event can use the travel.
 */
const toggleNow = () => act(() => trigger().click())

describe('a Collapse panel under mount="active" (real Motion)', () => {
	it('skips the entrance of a panel that is open on the first render', async () => {
		const heights = await sampleWindow(panelHeight, () => renderUI(<Disclosure defaultOpen />))

		expect(heights.filter((height) => height !== 120)).toEqual([])
	})

	it('plays the close, unmounts when it lands, and reports the close once', async () => {
		const onCloseComplete = vi.fn()

		renderUI(<Disclosure defaultOpen onCloseComplete={onCloseComplete} />)

		const element = getSlot(document, 'collapse-panel')

		toggleNow()

		// A box that leaves the tree reads a height of 0.
		await sampleTravel(element, 120, 0)

		await waitFor(() => expect(panel()).toBeNull())

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('plays the entrance of a panel that left the tree and opens again', async () => {
		renderUI(<Disclosure defaultOpen />)

		await toggle()

		await waitFor(() => expect(panel()).toBeNull())

		toggleNow()

		await sampleTravel(getSlot(document, 'collapse-panel'), 0, 120)
	})

	it('plays the entrance of a panel that mounted closed', async () => {
		renderUI(<Disclosure defaultOpen={false} />)

		expect(panel()).toBeNull()

		toggleNow()

		await sampleTravel(getSlot(document, 'collapse-panel'), 0, 120)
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
